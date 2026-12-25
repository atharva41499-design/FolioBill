import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Response } from 'express';
import {
  requireVerifiedFirebaseUser,
  type AuthenticatedRequest,
} from './server/authMiddleware.ts';
import {
  clampText,
  createAutomationJobStore,
  decodeAndValidatePdfBase64,
  dispatchAutomationWebhook,
  getAutomationCapabilities,
  sanitizePdfFilename,
  sendEmailPdfViaResend,
  sendWhatsAppPdfViaCloudApi,
  validateEmailAddress,
  validatePhoneDigits,
  verifyWhatsAppCloudConnection,
  type ServerDispatchChannel,
} from './server/automationEngine.ts';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
const jobStore = createAutomationJobStore();

app.disable('x-powered-by');
app.use((_, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use('/api', express.json({ limit: '12mb' }));

// Public non-secret channel availability booleans
app.get('/api/automation/capabilities', (_req, res: Response) => {
  res.json(getAutomationCapabilities());
});

// Immediate zero-touch WhatsApp PDF dispatch via Meta WhatsApp Business Cloud API
app.post(
  '/api/automation/send-whatsapp',
  requireVerifiedFirebaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { toDigits, caption, pdfFilename, pdfBase64 } = req.body as {
        toDigits?: unknown;
        caption?: unknown;
        pdfFilename?: unknown;
        pdfBase64?: unknown;
      };
      const cleanDigits = validatePhoneDigits(toDigits);
      const safeFilename = sanitizePdfFilename(pdfFilename);
      const { buffer } = decodeAndValidatePdfBase64(pdfBase64);
      const result = await sendWhatsAppPdfViaCloudApi({
        toDigits: cleanDigits,
        caption: clampText(caption, 1024),
        pdfFilename: safeFilename,
        pdfBuffer: buffer,
      });
      if (getAutomationCapabilities().webhookConfigured) {
        void dispatchAutomationWebhook({
          event: 'invoice.sent',
          channel: 'whatsapp-api',
          recipient: `+${cleanDigits}`,
          status: 'sent',
          messageId: result.messageId,
        }).catch(() => undefined);
      }
      res.json({
        ok: true,
        channel: 'whatsapp-api',
        recipient: cleanDigits,
        messageId: result.messageId,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to send WhatsApp message.';
      const status = msg.includes('not configured') ? 503 : 400;
      res.status(status).json({ error: msg });
    }
  }
);

// Immediate zero-touch Email PDF dispatch via Resend API
app.post(
  '/api/automation/send-email',
  requireVerifiedFirebaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { to, subject, body, pdfFilename, pdfBase64, replyTo } = req.body as {
        to?: unknown;
        subject?: unknown;
        body?: unknown;
        pdfFilename?: unknown;
        pdfBase64?: unknown;
        replyTo?: unknown;
      };
      const cleanTo = validateEmailAddress(to);
      const safeFilename = sanitizePdfFilename(pdfFilename);
      const { buffer } = decodeAndValidatePdfBase64(pdfBase64);
      const result = await sendEmailPdfViaResend({
        to: cleanTo,
        subject: clampText(subject, 240),
        body: clampText(body, 10000),
        pdfFilename: safeFilename,
        pdfBuffer: buffer,
        replyTo: typeof replyTo === 'string' ? replyTo : req.authEmail,
      });
      if (getAutomationCapabilities().webhookConfigured) {
        void dispatchAutomationWebhook({
          event: 'invoice.sent',
          channel: 'email-api',
          recipient: cleanTo,
          status: 'sent',
          messageId: result.messageId,
        }).catch(() => undefined);
      }
      res.json({
        ok: true,
        channel: 'email-api',
        recipient: cleanTo,
        messageId: result.messageId,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to send automated email.';
      const status = msg.includes('not configured') ? 503 : 400;
      res.status(status).json({ error: msg });
    }
  }
);

// Verify Meta WhatsApp Business Cloud API credentials
app.post(
  '/api/automation/test-whatsapp',
  requireVerifiedFirebaseUser,
  async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const info = await verifyWhatsAppCloudConnection();
      res.json({ ok: true, ...info });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not verify WhatsApp Business Cloud API.';
      const status = msg.includes('not configured') ? 503 : 400;
      res.status(status).json({ error: msg });
    }
  }
);

// Send test PDF email strictly to the verified signed-in user's email address
app.post(
  '/api/automation/test-email',
  requireVerifiedFirebaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const ownEmail = validateEmailAddress(req.authEmail);
      const samplePdf = Buffer.from(
        '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n',
        'ascii'
      );
      const result = await sendEmailPdfViaResend({
        to: ownEmail,
        subject: 'Settled — Unattended Email API Test',
        body: 'Your Settled Unattended Email API connection is verified and ready to dispatch scheduled invoice PDFs.',
        pdfFilename: 'Settled_Connection_Test.pdf',
        pdfBuffer: samplePdf,
        replyTo: ownEmail,
      });
      res.json({
        ok: true,
        recipient: ownEmail,
        messageId: result.messageId,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not send test email via Server Email API.';
      const status = msg.includes('not configured') ? 503 : 400;
      res.status(status).json({ error: msg });
    }
  }
);

// Send test event to configured HTTPS automation webhook
app.post(
  '/api/automation/test-webhook',
  requireVerifiedFirebaseUser,
  async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await dispatchAutomationWebhook({
        event: 'invoice.webhook_verified',
        invoiceId: 'test_connection',
        invoiceNumber: 'INV-TEST',
        clientLabel: 'Settled Connection Check',
        channel: 'webhook',
        status: 'verified',
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not deliver test webhook.';
      const status = msg.includes('not configured') ? 503 : 400;
      res.status(status).json({ error: msg });
    }
  }
);

// Emit client-initiated lifecycle event (Gmail send or Paid status) to configured webhook
app.post(
  '/api/automation/webhook-event',
  requireVerifiedFirebaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!getAutomationCapabilities().webhookConfigured) {
        res.json({ ok: false, skipped: true });
        return;
      }
      const {
        event,
        invoiceId,
        invoiceNumber,
        clientLabel,
        channel,
        recipient,
        totalDisplay,
        currency,
        status,
        messageId,
      } = req.body as Record<string, unknown>;
      const allowedEvent =
        event === 'invoice.paid' ? 'invoice.paid' : 'invoice.sent';
      const result = await dispatchAutomationWebhook({
        event: allowedEvent,
        invoiceId: clampText(invoiceId, 128),
        invoiceNumber: clampText(invoiceNumber, 64),
        clientLabel: clampText(clientLabel, 120),
        channel: clampText(channel, 48),
        recipient: clampText(recipient, 200),
        totalDisplay: clampText(totalDisplay, 48),
        currency: clampText(currency, 12),
        status: clampText(status, 32),
        messageId: clampText(messageId, 200),
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Webhook dispatch failed.',
      });
    }
  }
);

// List caller's scheduled/sent/failed background jobs
app.get(
  '/api/automation/jobs',
  requireVerifiedFirebaseUser,
  (req: AuthenticatedRequest, res: Response) => {
    const ownerUid = req.authUid;
    if (!ownerUid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ jobs: jobStore.listForOwner(ownerUid) });
  }
);

// Register or update scheduled reminder jobs for the authenticated owner
app.post(
  '/api/automation/jobs/sync',
  requireVerifiedFirebaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    const ownerUid = req.authUid;
    if (!ownerUid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const { jobs } = req.body as {
        jobs?: Array<{
          invoiceId: string;
          invoiceNumber: string;
          clientLabel: string;
          channel: ServerDispatchChannel;
          recipient: string;
          subject: string;
          body: string;
          pdfFilename: string;
          pdfBase64: string;
          triggerKey: string;
          sendAtIso: string;
        }>;
      };
      if (!Array.isArray(jobs) || jobs.length > 50) {
        res.status(400).json({ error: 'Provide between 0 and 50 automation jobs.' });
        return;
      }
      const synced = jobStore.upsertScheduledJobsForOwner(ownerUid, jobs);
      // Immediately run any jobs already due right now if server channels are configured
      const runResult = await jobStore.processDueJobs({ ownerUid });
      res.json({
        ok: true,
        synced,
        runResult,
        jobs: jobStore.listForOwner(ownerUid),
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Could not sync automated schedule.',
      });
    }
  }
);

app.post(
  '/api/automation/jobs/:jobId/cancel',
  requireVerifiedFirebaseUser,
  (req: AuthenticatedRequest, res: Response) => {
    const ownerUid = req.authUid;
    if (!ownerUid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const jobId = clampText(req.params.jobId, 64);
    const updated = jobStore.cancelJobForOwner(ownerUid, jobId);
    if (!updated) {
      res.status(404).json({ error: 'Scheduled job not found.' });
      return;
    }
    res.json({ ok: true, job: updated });
  }
);

app.post(
  '/api/automation/jobs/:jobId/retry',
  requireVerifiedFirebaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    const ownerUid = req.authUid;
    if (!ownerUid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const jobId = clampText(req.params.jobId, 64);
    const updated = jobStore.retryJobForOwner(ownerUid, jobId);
    if (!updated) {
      res.status(404).json({ error: 'Scheduled job not found.' });
      return;
    }
    const runResult = await jobStore.processDueJobs({ ownerUid });
    res.json({
      ok: true,
      job: updated,
      runResult,
      jobs: jobStore.listForOwner(ownerUid),
    });
  }
);

app.post(
  '/api/automation/jobs/clear-invoice/:invoiceId',
  requireVerifiedFirebaseUser,
  (req: AuthenticatedRequest, res: Response) => {
    const ownerUid = req.authUid;
    if (!ownerUid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const invoiceId = clampText(req.params.invoiceId, 128);
    const cancelledCount = jobStore.cancelJobsForInvoice(ownerUid, invoiceId);
    res.json({ ok: true, cancelledCount });
  }
);

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  let schedulerBusy = false;
  const runSchedulerTick = () => {
    if (schedulerBusy) return;
    schedulerBusy = true;
    void jobStore
      .processDueJobs()
      .catch((err) => {
        console.error('Automation scheduler tick failed:', err);
      })
      .finally(() => {
        schedulerBusy = false;
      });
  };

  setInterval(runSchedulerTick, 30_000).unref();

  app.listen(PORT, HOST, () => {
    console.log(`Settled server listening on http://${HOST}:${PORT}`);
  });
}

void startServer();
