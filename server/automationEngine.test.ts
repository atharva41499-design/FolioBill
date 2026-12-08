import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  createAutomationJobStore,
  decodeAndValidatePdfBase64,
  dispatchAutomationWebhook,
  getAutomationCapabilities,
  sendEmailPdfViaResend,
  sendWhatsAppPdfViaCloudApi,
  validateWebhookTargetUrl,
  verifyWhatsAppCloudConnection,
  type FetchLike,
} from './automationEngine.ts';

const VALID_PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
const VALID_PDF_BASE64 = VALID_PDF_BYTES.toString('base64');

test('decodeAndValidatePdfBase64 accepts valid PDF and rejects non-PDF payloads', () => {
  const ok = decodeAndValidatePdfBase64(
    `data:application/pdf;base64,${VALID_PDF_BASE64}`
  );
  assert.equal(ok.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

  assert.throws(
    () => decodeAndValidatePdfBase64(Buffer.from('<html>not a pdf</html>').toString('base64')),
    /valid PDF/i
  );
  assert.throws(() => decodeAndValidatePdfBase64(''), /missing/i);
});

test('getAutomationCapabilities reports presence of WhatsApp, Resend, and Webhook secrets without leaking raw keys', () => {
  const emptyCaps = getAutomationCapabilities({});
  assert.deepEqual(emptyCaps, {
    whatsappCloudConfigured: false,
    emailApiConfigured: false,
    webhookConfigured: false,
    schedulerActive: true,
  });

  const configuredCaps = getAutomationCapabilities({
    WHATSAPP_ACCESS_TOKEN: 'secret-wa-token',
    WHATSAPP_PHONE_NUMBER_ID: '123456789',
    WHATSAPP_API_VERSION: 'v21.0',
    RESEND_API_KEY: 're_123',
    RESEND_FROM_EMAIL: 'Billing <billing@studio.example>',
    AUTOMATION_WEBHOOK_URL: 'https://hooks.zapier.com/hooks/catch/123/abc/',
  });
  assert.deepEqual(configuredCaps, {
    whatsappCloudConfigured: true,
    whatsappPhoneIdMasked: '...6789',
    whatsappApiVersion: 'v21.0',
    emailApiConfigured: true,
    emailFromMasked: 'b***@studio.example',
    webhookConfigured: true,
    schedulerActive: true,
  });
});

test('verifyWhatsAppCloudConnection queries Graph API metadata and masks phone ID', async () => {
  const res = await verifyWhatsAppCloudConnection({
    env: {
      WHATSAPP_ACCESS_TOKEN: 'wa_secret',
      WHATSAPP_PHONE_NUMBER_ID: '9988776655',
      WHATSAPP_API_VERSION: 'v21.0',
    },
    fetchImpl: async (url) => {
      assert.match(
        String(url),
        /^https:\/\/graph\.facebook\.com\/v21\.0\/9988776655\?fields=/
      );
      return new Response(
        JSON.stringify({
          verified_name: 'Settled Studio',
          display_phone_number: '+1 310-555-0198',
          quality_rating: 'GREEN',
        }),
        { status: 200 }
      );
    },
  });

  assert.equal(res.verifiedName, 'Settled Studio');
  assert.equal(res.displayPhoneNumber, '+1 310-555-0198');
  assert.equal(res.qualityRating, 'GREEN');
  assert.equal(res.phoneIdMasked, '...6655');
});

test('validateWebhookTargetUrl rejects insecure protocols, localhost, metadata IPs, and private DNS targets', async () => {
  await assert.rejects(
    () => validateWebhookTargetUrl('http://hooks.example.com/webhook'),
    /https/i
  );
  await assert.rejects(
    () => validateWebhookTargetUrl('https://localhost:8080/hook'),
    /localhost|internal/i
  );
  await assert.rejects(
    () => validateWebhookTargetUrl('https://127.0.0.1/hook'),
    /private|reserved/i
  );
  await assert.rejects(
    () => validateWebhookTargetUrl('https://169.254.169.254/latest/meta-data'),
    /private|reserved/i
  );
  await assert.rejects(
    () =>
      validateWebhookTargetUrl('https://rebind.example.com/hook', async () => [
        { address: '10.0.0.5', family: 4 },
      ]),
    /private|reserved/i
  );
});

test('dispatchAutomationWebhook sends HTTPS POST with X-Settled-Signature HMAC header', async () => {
  let capturedHeaders: Record<string, string> = {};
  let capturedBody = '';
  let capturedRedirect: string | undefined;

  const result = await dispatchAutomationWebhook(
    {
      event: 'invoice.sent',
      invoiceId: 'inv_1',
      invoiceNumber: 'INV-001',
      clientLabel: 'Acme',
      channel: 'whatsapp-api',
      recipient: '+13105550198',
      status: 'sent',
    },
    {
      env: {
        AUTOMATION_WEBHOOK_URL: 'https://hooks.zapier.com/hooks/catch/1/2',
        AUTOMATION_WEBHOOK_SECRET: 'whsec_test_123',
      },
      dnsLookup: async () => [{ address: '54.210.10.20', family: 4 }],
      fetchImpl: async (_url, init) => {
        capturedHeaders = (init?.headers || {}) as Record<string, string>;
        capturedBody = String(init?.body || '');
        capturedRedirect = init?.redirect;
        return new Response(JSON.stringify({ ok: true }), { status: 202 });
      },
    }
  );

  assert.equal(result.delivered, true);
  assert.equal(result.statusCode, 202);
  assert.equal(result.targetHost, 'hooks.zapier.com');
  assert.equal(capturedRedirect, 'error');
  assert.equal(capturedHeaders['X-Settled-Event'], 'invoice.sent');

  const expectedSig =
    'sha256=' +
    crypto
      .createHmac('sha256', 'whsec_test_123')
      .update(capturedBody)
      .digest('hex');
  assert.equal(capturedHeaders['X-Settled-Signature'], expectedSig);
});

test('sendWhatsAppPdfViaCloudApi uploads PDF media and dispatches document message directly', async () => {
  const calls: Array<{ url: string; method?: string; body?: unknown }> = [];
  const fakeFetch: FetchLike = async (input, init) => {
    const url = String(input);
    calls.push({ url, method: init?.method, body: init?.body });
    if (url.endsWith('/media')) {
      return new Response(JSON.stringify({ id: 'media_999' }), { status: 200 });
    }
    return new Response(
      JSON.stringify({ messages: [{ id: 'wamid.HBgLMQ==' }] }),
      { status: 200 }
    );
  };

  const res = await sendWhatsAppPdfViaCloudApi(
    {
      toDigits: '+1 (310) 555-0198',
      caption: 'Invoice INV-001 attached',
      pdfFilename: 'Settled_INV-001.pdf',
      pdfBuffer: VALID_PDF_BYTES,
    },
    {
      env: {
        WHATSAPP_ACCESS_TOKEN: 'wa_token_test',
        WHATSAPP_PHONE_NUMBER_ID: '987654321',
        WHATSAPP_API_VERSION: 'v21.0',
      },
      fetchImpl: fakeFetch,
    }
  );

  assert.equal(res.mediaId, 'media_999');
  assert.equal(res.messageId, 'wamid.HBgLMQ==');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://graph.facebook.com/v21.0/987654321/media');
  assert.equal(calls[1].url, 'https://graph.facebook.com/v21.0/987654321/messages');
  const payload = JSON.parse(String(calls[1].body));
  assert.equal(payload.to, '13105550198');
  assert.equal(payload.type, 'document');
  assert.equal(payload.document.id, 'media_999');
  assert.equal(payload.document.filename, 'Settled_INV-001.pdf');
});

test('sendEmailPdfViaResend dispatches email with PDF attachment via Resend REST API', async () => {
  let capturedBody = '';
  const fakeFetch: FetchLike = async (_input, init) => {
    capturedBody = String(init?.body || '');
    return new Response(JSON.stringify({ id: 'email_abc123' }), { status: 200 });
  };

  const res = await sendEmailPdfViaResend(
    {
      to: 'client@brand.com',
      subject: 'Invoice INV-007',
      body: 'Attached invoice PDF.',
      pdfFilename: 'Settled_INV-007.pdf',
      pdfBuffer: VALID_PDF_BYTES,
    },
    {
      env: {
        RESEND_API_KEY: 're_test_key',
        RESEND_FROM_EMAIL: 'Billing <billing@studio.example>',
      },
      fetchImpl: fakeFetch,
    }
  );

  assert.equal(res.messageId, 'email_abc123');
  const parsed = JSON.parse(capturedBody);
  assert.deepEqual(parsed.to, ['client@brand.com']);
  assert.equal(parsed.attachments[0].filename, 'Settled_INV-007.pdf');
  assert.equal(parsed.attachments[0].content, VALID_PDF_BASE64);
});

test('createAutomationJobStore isolates owners, processes due jobs once, and cancels on invoice paid', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'settled-auto-'));
  const storePath = path.join(tmpDir, 'jobs.json');
  const store = createAutomationJobStore(storePath);

  const now = Date.now();
  const dueIso = new Date(now - 60_000).toISOString();
  const futureIso = new Date(now + 86_400_000).toISOString();

  store.upsertScheduledJobsForOwner('user_A', [
    {
      invoiceId: 'inv_due_1',
      invoiceNumber: 'INV-010',
      clientLabel: 'Acme',
      channel: 'email-api',
      recipient: 'ap@acme.com',
      subject: 'Reminder INV-010',
      body: 'Please remit payment.',
      pdfFilename: 'Settled_INV-010.pdf',
      pdfBase64: VALID_PDF_BASE64,
      triggerKey: 'on-due',
      sendAtIso: dueIso,
    },
    {
      invoiceId: 'inv_future_2',
      invoiceNumber: 'INV-011',
      clientLabel: 'Beta',
      channel: 'whatsapp-api',
      recipient: '13105550100',
      subject: 'Reminder INV-011',
      body: 'Upcoming invoice.',
      pdfFilename: 'Settled_INV-011.pdf',
      pdfBase64: VALID_PDF_BASE64,
      triggerKey: '3d-overdue',
      sendAtIso: futureIso,
    },
  ]);

  // Owner isolation check: user_B sees zero jobs and cannot cancel user_A's job
  assert.equal(store.listForOwner('user_B').length, 0);
  const jobsA = store.listForOwner('user_A');
  assert.equal(jobsA.length, 2);
  assert.equal(store.cancelJobForOwner('user_B', jobsA[0].id), null);

  // Process due jobs (only inv_due_1 should fire; inv_future_2 stays scheduled)
  const run = await store.processDueJobs({
    env: {
      RESEND_API_KEY: 're_test',
      RESEND_FROM_EMAIL: 'billing@studio.example',
      WHATSAPP_ACCESS_TOKEN: 'wa_test',
      WHATSAPP_PHONE_NUMBER_ID: '12345',
    },
    fetchImpl: async () =>
      new Response(JSON.stringify({ id: 'sent_id_1' }), { status: 200 }),
  });

  assert.equal(run.processed, 1);
  assert.equal(run.sent, 1);

  const afterJobs = store.listForOwner('user_A');
  const sentJob = afterJobs.find((j) => j.invoiceId === 'inv_due_1');
  const pendingJob = afterJobs.find((j) => j.invoiceId === 'inv_future_2');
  assert.equal(sentJob?.status, 'sent');
  assert.equal(pendingJob?.status, 'scheduled');

  // Re-upserting an already-sent job must NOT reset it to scheduled
  store.upsertScheduledJobsForOwner('user_A', [
    {
      invoiceId: 'inv_due_1',
      invoiceNumber: 'INV-010',
      clientLabel: 'Acme',
      channel: 'email-api',
      recipient: 'ap@acme.com',
      subject: 'Reminder INV-010',
      body: 'Please remit payment.',
      pdfFilename: 'Settled_INV-010.pdf',
      pdfBase64: VALID_PDF_BASE64,
      triggerKey: 'on-due',
      sendAtIso: dueIso,
    },
  ]);
  assert.equal(
    store.listForOwner('user_A').find((j) => j.invoiceId === 'inv_due_1')?.status,
    'sent'
  );

  // Marking inv_future_2 as paid cancels its pending scheduled job
  const cancelled = store.cancelJobsForInvoice('user_A', 'inv_future_2');
  assert.equal(cancelled, 1);
  assert.equal(
    store.listForOwner('user_A').find((j) => j.invoiceId === 'inv_future_2')?.status,
    'cancelled'
  );

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
