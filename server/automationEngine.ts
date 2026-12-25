import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

export interface AutomationCapabilities {
  whatsappCloudConfigured: boolean;
  whatsappPhoneIdMasked?: string;
  whatsappApiVersion?: string;
  emailApiConfigured: boolean;
  emailFromMasked?: string;
  webhookConfigured?: boolean;
  schedulerActive: boolean;
}

export type ServerDispatchChannel = 'email-api' | 'whatsapp-api';
export type ScheduledJobStatus =
  | 'scheduled'
  | 'processing'
  | 'sent'
  | 'failed'
  | 'cancelled';

export interface ScheduledDispatchJob {
  id: string;
  ownerUid: string;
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
  status: ScheduledJobStatus;
  attempts: number;
  lastError?: string;
  messageId?: string;
  sentAtIso?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type ScheduledDispatchJobSummary = Omit<ScheduledDispatchJob, 'pdfBase64'>;

export interface FetchLike {
  (input: string | URL, init?: RequestInit): Promise<Response>;
}

const MAX_PDF_BYTES = 8 * 1024 * 1024;
const DEFAULT_STORE_PATH = path.resolve(
  process.cwd(),
  '.data',
  'automation-jobs.json'
);

function maskTail(value: string, visibleTail = 4): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length <= visibleTail) return `***${trimmed}`;
  return `...${trimmed.slice(-visibleTail)}`;
}

function maskEmailDisplay(value: string): string {
  const trimmed = value.trim();
  const match = trimmed.match(/<([^>]+)>/);
  const email = (match?.[1] || trimmed).trim();
  const atIdx = email.indexOf('@');
  if (atIdx <= 0) return '';
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  return `${local.slice(0, 1)}***@${domain}`;
}

export function getAutomationCapabilities(
  env: NodeJS.ProcessEnv = process.env
): AutomationCapabilities {
  const waToken = env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  const waPhoneId = env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
  const waVersion = env.WHATSAPP_API_VERSION?.trim() || 'v21.0';
  const resendKey = env.RESEND_API_KEY?.trim() || '';
  const resendFrom = env.RESEND_FROM_EMAIL?.trim() || '';
  const webhookUrl = env.AUTOMATION_WEBHOOK_URL?.trim() || '';

  const whatsappCloudConfigured = Boolean(waToken && waPhoneId);
  const emailApiConfigured = Boolean(resendKey && resendFrom);
  let webhookConfigured = false;
  if (webhookUrl) {
    try {
      const parsed = new URL(webhookUrl);
      webhookConfigured = parsed.protocol === 'https:';
    } catch {
      webhookConfigured = false;
    }
  }

  return {
    whatsappCloudConfigured,
    ...(whatsappCloudConfigured
      ? {
          whatsappPhoneIdMasked: maskTail(waPhoneId),
          whatsappApiVersion: waVersion,
        }
      : {}),
    emailApiConfigured,
    ...(emailApiConfigured ? { emailFromMasked: maskEmailDisplay(resendFrom) } : {}),
    webhookConfigured,
    schedulerActive: true,
  };
}

export function clampText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function sanitizeEmailSubject(value: unknown): string {
  return clampText(value, 240)
    .replace(/[\r\n]+/g, ' ')
    .replace(/₹\s*/g, 'Rs. ')
    .replace(/[—–]/g, '-')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function validateEmailAddress(raw: unknown): string {
  const email = clampText(raw, 200);
  if (
    !email ||
    !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)
  ) {
    throw new Error('Recipient email address is missing or invalid.');
  }
  return email;
}

export function validatePhoneDigits(raw: unknown): string {
  const digits =
    typeof raw === 'string' ? raw.replace(/\D/g, '') : '';
  if (digits.length < 7 || digits.length > 15) {
    throw new Error(
      'Recipient WhatsApp number must contain 7 to 15 E.164 digits (including country code).'
    );
  }
  return digits;
}

export function sanitizePdfFilename(raw: unknown): string {
  const base = clampText(raw, 120).replace(/[^a-zA-Z0-9._-]+/g, '_') || 'Invoice.pdf';
  const withExt = base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
  return withExt.slice(0, 120);
}

export function decodeAndValidatePdfBase64(raw: unknown): {
  buffer: Buffer;
  cleanBase64: string;
} {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('Invoice PDF payload is missing.');
  }
  const stripped = raw
    .trim()
    .replace(/^data:application\/pdf(?:;[^,]*)?;base64,/i, '')
    .replace(/\s+/g, '');
  if (!stripped || !/^[A-Za-z0-9+/=]+$/.test(stripped)) {
    throw new Error('Invoice PDF payload is not valid base64.');
  }
  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.length < 16) {
    throw new Error('Invoice PDF payload is empty or corrupted.');
  }
  if (buffer.length > MAX_PDF_BYTES) {
    throw new Error('Invoice PDF exceeds the 8 MB automation limit.');
  }
  if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new Error('Attachment must be a valid PDF document.');
  }
  return {
    buffer,
    cleanBase64: stripped,
  };
}

export async function sendWhatsAppPdfViaCloudApi(
  params: {
    toDigits: string;
    caption: string;
    pdfFilename: string;
    pdfBuffer: Buffer;
  },
  options?: {
    env?: NodeJS.ProcessEnv;
    fetchImpl?: FetchLike;
  }
): Promise<{ messageId: string; mediaId: string }> {
  const env = options?.env ?? process.env;
  const fetchFn = options?.fetchImpl ?? fetch;

  const accessToken = env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const apiVersion = env.WHATSAPP_API_VERSION?.trim() || 'v21.0';

  if (!accessToken || !phoneNumberId) {
    throw new Error(
      'WhatsApp Business Cloud API is not configured. Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Secrets to enable zero-touch WhatsApp PDF delivery.'
    );
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(phoneNumberId) || !/^v\d+\.\d+$/.test(apiVersion)) {
    throw new Error('WhatsApp Business Cloud API configuration format is invalid.');
  }

  const cleanDigits = validatePhoneDigits(params.toDigits);
  const safeFilename = sanitizePdfFilename(params.pdfFilename);
  const safeCaption = clampText(params.caption, 1024);

  // Step 1: Upload real PDF binary to Meta WhatsApp Media endpoint
  const formData = new FormData();
  formData.append('messaging_product', 'whatsapp');
  formData.append('type', 'application/pdf');
  const pdfBlob = new Blob([new Uint8Array(params.pdfBuffer)], {
    type: 'application/pdf',
  });
  formData.append('file', pdfBlob, safeFilename);

  const mediaRes = await fetchFn(
    `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/media`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: formData,
    }
  );

  const mediaJson = (await mediaRes.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string };
  };
  if (!mediaRes.ok || !mediaJson.id) {
    throw new Error(
      mediaJson.error?.message ||
        `WhatsApp media upload failed (${mediaRes.status}).`
    );
  }

  // Step 2: Immediately send WhatsApp document message with PDF attached
  const msgRes = await fetchFn(
    `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanDigits,
        type: 'document',
        document: {
          id: mediaJson.id,
          filename: safeFilename,
          ...(safeCaption ? { caption: safeCaption } : {}),
        },
      }),
    }
  );

  const msgJson = (await msgRes.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string };
  };
  if (!msgRes.ok) {
    throw new Error(
      msgJson.error?.message ||
        `WhatsApp message dispatch failed (${msgRes.status}).`
    );
  }

  const messageId = msgJson.messages?.[0]?.id || mediaJson.id;
  return { messageId, mediaId: mediaJson.id };
}

export async function sendEmailPdfViaResend(
  params: {
    to: string;
    subject: string;
    body: string;
    pdfFilename: string;
    pdfBuffer: Buffer;
    replyTo?: string;
  },
  options?: {
    env?: NodeJS.ProcessEnv;
    fetchImpl?: FetchLike;
  }
): Promise<{ messageId: string }> {
  const env = options?.env ?? process.env;
  const fetchFn = options?.fetchImpl ?? fetch;

  const apiKey = env.RESEND_API_KEY?.trim();
  const fromEmail = env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !fromEmail) {
    throw new Error(
      'Server Email API is not configured. Add RESEND_API_KEY and RESEND_FROM_EMAIL in Secrets for unattended scheduled email delivery.'
    );
  }

  const safeTo = validateEmailAddress(params.to);
  const safeSubject = sanitizeEmailSubject(params.subject) || 'Invoice';
  const safeBody = clampText(params.body, 10000) || 'Please find attached your invoice PDF.';
  const safeFilename = sanitizePdfFilename(params.pdfFilename);
  const safeReplyTo = params.replyTo
    ? (() => {
        try {
          return validateEmailAddress(params.replyTo);
        } catch {
          return undefined;
        }
      })()
    : undefined;

  const res = await fetchFn('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [safeTo],
      subject: safeSubject,
      text: safeBody,
      ...(safeReplyTo ? { reply_to: safeReplyTo } : {}),
      attachments: [
        {
          filename: safeFilename,
          content: params.pdfBuffer.toString('base64'),
        },
      ],
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    id?: string;
    message?: string;
    error?: { message?: string };
  };
  if (!res.ok || !json.id) {
    throw new Error(
      json.error?.message ||
        json.message ||
        `Email API delivery failed (${res.status}).`
    );
  }

  return { messageId: json.id };
}

export async function verifyWhatsAppCloudConnection(options?: {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: FetchLike;
}): Promise<{
  verifiedName: string;
  displayPhoneNumber: string;
  qualityRating: string;
  phoneIdMasked: string;
}> {
  const env = options?.env ?? process.env;
  const fetchFn = options?.fetchImpl ?? fetch;

  const accessToken = env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const apiVersion = env.WHATSAPP_API_VERSION?.trim() || 'v21.0';

  if (!accessToken || !phoneNumberId) {
    throw new Error(
      'WhatsApp Business Cloud API is not configured. Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Settings -> Secrets.'
    );
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(phoneNumberId) || !/^v\d+\.\d+$/.test(apiVersion)) {
    throw new Error('WhatsApp Business Cloud API configuration format is invalid.');
  }

  const res = await fetchFn(
    `https://graph.facebook.com/${apiVersion}/${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      signal: AbortSignal.timeout(8000),
    }
  );

  const json = (await res.json().catch(() => ({}))) as {
    verified_name?: string;
    display_phone_number?: string;
    quality_rating?: string;
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(
      json.error?.message ||
        `Meta Cloud API verification failed (${res.status}).`
    );
  }

  return {
    verifiedName: clampText(json.verified_name || 'Connected WhatsApp Business Number', 120),
    displayPhoneNumber: clampText(json.display_phone_number || '', 40),
    qualityRating: clampText(json.quality_rating || 'UNKNOWN', 32),
    phoneIdMasked: maskTail(phoneNumberId),
  };
}

export type DnsLookupAllFn = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const cleaned = ipRaw.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const ipWithoutZone = cleaned.split('%')[0];
  const version = net.isIP(ipWithoutZone);
  if (version === 0) return true;

  if (version === 4) {
    const parts = ipWithoutZone.split('.').map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
    if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && parts[2] === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  // IPv6 checks
  if (ipWithoutZone === '::' || ipWithoutZone === '::1') return true;
  if (ipWithoutZone.startsWith('fc') || ipWithoutZone.startsWith('fd')) return true; // fc00::/7 ULA
  if (/^fe[89ab][0-9a-f]/i.test(ipWithoutZone)) return true; // fe80::/10 link-local
  if (ipWithoutZone.startsWith('ff')) return true; // multicast
  if (ipWithoutZone.startsWith('::ffff:')) {
    const mappedV4 = ipWithoutZone.slice('::ffff:'.length);
    if (net.isIPv4(mappedV4)) {
      return isPrivateOrReservedIp(mappedV4);
    }
    const hexGroups = mappedV4.split(':');
    if (hexGroups.length === 2) {
      const hi = Number.parseInt(hexGroups[0], 16);
      const lo = Number.parseInt(hexGroups[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4FromHex = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateOrReservedIp(ipv4FromHex);
      }
    }
    return true;
  }
  return false;
}

export async function validateWebhookTargetUrl(
  rawUrl: string,
  dnsLookup?: DnsLookupAllFn
): Promise<URL> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error(
      'Automation webhook URL is not configured. Add AUTOMATION_WEBHOOK_URL in Settings -> Secrets.'
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('AUTOMATION_WEBHOOK_URL is not a valid URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('AUTOMATION_WEBHOOK_URL must use https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('AUTOMATION_WEBHOOK_URL cannot contain embedded credentials.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Webhook host cannot point to localhost or an internal domain.');
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Webhook host cannot point to a private or reserved IP address.');
    }
    return parsed;
  }

  const lookupFn: DnsLookupAllFn =
    dnsLookup ??
    ((host) => dns.lookup(host, { all: true }));
  const resolved = await lookupFn(hostname).catch(() => []);
  if (!Array.isArray(resolved) || resolved.length === 0) {
    throw new Error('Could not resolve webhook hostname.');
  }
  for (const record of resolved) {
    if (!record?.address || isPrivateOrReservedIp(record.address)) {
      throw new Error('Webhook hostname resolved to a private or reserved IP address.');
    }
  }

  return parsed;
}

export interface AutomationWebhookEventPayload {
  event: 'invoice.sent' | 'invoice.paid' | 'invoice.scheduled_sent' | 'invoice.webhook_verified';
  invoiceId?: string;
  invoiceNumber?: string;
  clientLabel?: string;
  channel?: string;
  recipient?: string;
  totalDisplay?: string;
  currency?: string;
  status?: string;
  messageId?: string;
}

export async function dispatchAutomationWebhook(
  eventPayload: AutomationWebhookEventPayload,
  options?: {
    env?: NodeJS.ProcessEnv;
    fetchImpl?: FetchLike;
    dnsLookup?: DnsLookupAllFn;
  }
): Promise<{ delivered: boolean; statusCode: number; targetHost: string }> {
  const env = options?.env ?? process.env;
  const fetchFn = options?.fetchImpl ?? fetch;

  const targetUrl = await validateWebhookTargetUrl(
    env.AUTOMATION_WEBHOOK_URL || '',
    options?.dnsLookup
  );

  const safeBody = JSON.stringify({
    event: eventPayload.event,
    occurredAtIso: new Date().toISOString(),
    invoiceId: clampText(eventPayload.invoiceId, 128),
    invoiceNumber: clampText(eventPayload.invoiceNumber, 64),
    clientLabel: clampText(eventPayload.clientLabel, 120),
    channel: clampText(eventPayload.channel, 48),
    recipient: clampText(eventPayload.recipient, 200),
    totalDisplay: clampText(eventPayload.totalDisplay, 48),
    currency: clampText(eventPayload.currency, 12),
    status: clampText(eventPayload.status, 32),
    messageId: clampText(eventPayload.messageId, 200),
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Settled-Event': eventPayload.event,
  };

  const secret = env.AUTOMATION_WEBHOOK_SECRET?.trim();
  if (secret) {
    const hmac = crypto
      .createHmac('sha256', secret)
      .update(safeBody)
      .digest('hex');
    headers['X-Settled-Signature'] = `sha256=${hmac}`;
  }

  const res = await fetchFn(targetUrl.toString(), {
    method: 'POST',
    headers,
    body: safeBody,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Webhook endpoint returned HTTP ${res.status}.`);
  }

  return {
    delivered: true,
    statusCode: res.status,
    targetHost: targetUrl.hostname,
  };
}

export function createAutomationJobStore(storePath = DEFAULT_STORE_PATH) {
  function readAll(): ScheduledDispatchJob[] {
    try {
      if (!fs.existsSync(storePath)) return [];
      const raw = fs.readFileSync(storePath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as ScheduledDispatchJob[]) : [];
    } catch {
      return [];
    }
  }

  function writeAll(jobs: ScheduledDispatchJob[]): void {
    const dir = path.dirname(storePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${storePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(jobs, null, 2), 'utf8');
    fs.renameSync(tmp, storePath);
  }

  function toSummary(job: ScheduledDispatchJob): ScheduledDispatchJobSummary {
    const { pdfBase64: _omitted, ...summary } = job;
    return summary;
  }

  function listForOwner(ownerUid: string): ScheduledDispatchJobSummary[] {
    return readAll()
      .filter((job) => job.ownerUid === ownerUid)
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))
      .map(toSummary);
  }

  function upsertScheduledJobsForOwner(
    ownerUid: string,
    inputs: Array<{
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
    }>
  ): ScheduledDispatchJobSummary[] {
    const nowIso = new Date().toISOString();
    const existing = readAll();

    // Validate all incoming payloads before mutating store
    const validated = inputs.map((item) => {
      const invoiceId = clampText(item.invoiceId, 128);
      if (!invoiceId || !/^[a-zA-Z0-9_-]+$/.test(invoiceId)) {
        throw new Error('Invalid invoice ID in automation schedule.');
      }
      const channel: ServerDispatchChannel =
        item.channel === 'whatsapp-api' ? 'whatsapp-api' : 'email-api';
      const recipient =
        channel === 'whatsapp-api'
          ? validatePhoneDigits(item.recipient)
          : validateEmailAddress(item.recipient);
      const { cleanBase64 } = decodeAndValidatePdfBase64(item.pdfBase64);
      const sendAtMs = Date.parse(item.sendAtIso);
      if (!Number.isFinite(sendAtMs)) {
        throw new Error('Invalid scheduled dispatch timestamp.');
      }
      return {
        invoiceId,
        invoiceNumber: clampText(item.invoiceNumber, 64) || 'INV',
        clientLabel: clampText(item.clientLabel, 120) || 'Client',
        channel,
        recipient,
        subject: sanitizeEmailSubject(item.subject) || 'Invoice Payment Reminder',
        body: clampText(item.body, 10000),
        pdfFilename: sanitizePdfFilename(item.pdfFilename),
        pdfBase64: cleanBase64,
        triggerKey: clampText(item.triggerKey, 64) || 'scheduled',
        sendAtIso: new Date(sendAtMs).toISOString(),
      };
    });

    const next = [...existing];
    const results: ScheduledDispatchJobSummary[] = [];

    for (const v of validated) {
      const matchIdx = next.findIndex(
        (j) =>
          j.ownerUid === ownerUid &&
          j.invoiceId === v.invoiceId &&
          j.channel === v.channel &&
          j.triggerKey === v.triggerKey &&
          (j.status === 'scheduled' || j.status === 'sent')
      );

      if (matchIdx >= 0) {
        const current = next[matchIdx];
        if (current.status === 'sent') {
          // Already sent for this exact invoice + channel + triggerKey — do not double-send!
          results.push(toSummary(current));
          continue;
        }
        const updated: ScheduledDispatchJob = {
          ...current,
          invoiceNumber: v.invoiceNumber,
          clientLabel: v.clientLabel,
          recipient: v.recipient,
          subject: v.subject,
          body: v.body,
          pdfFilename: v.pdfFilename,
          pdfBase64: v.pdfBase64,
          sendAtIso: v.sendAtIso,
          updatedAtIso: nowIso,
        };
        next[matchIdx] = updated;
        results.push(toSummary(updated));
      } else {
        const created: ScheduledDispatchJob = {
          id: `job_${crypto.randomBytes(6).toString('hex')}`,
          ownerUid,
          invoiceId: v.invoiceId,
          invoiceNumber: v.invoiceNumber,
          clientLabel: v.clientLabel,
          channel: v.channel,
          recipient: v.recipient,
          subject: v.subject,
          body: v.body,
          pdfFilename: v.pdfFilename,
          pdfBase64: v.pdfBase64,
          triggerKey: v.triggerKey,
          sendAtIso: v.sendAtIso,
          status: 'scheduled',
          attempts: 0,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };
        next.push(created);
        results.push(toSummary(created));
      }
    }

    writeAll(next);
    return results;
  }

  function cancelJobForOwner(ownerUid: string, jobId: string): ScheduledDispatchJobSummary | null {
    const jobs = readAll();
    const idx = jobs.findIndex((j) => j.id === jobId && j.ownerUid === ownerUid);
    if (idx < 0) return null;
    if (jobs[idx].status === 'sent') {
      return toSummary(jobs[idx]);
    }
    const updated: ScheduledDispatchJob = {
      ...jobs[idx],
      status: 'cancelled',
      updatedAtIso: new Date().toISOString(),
    };
    jobs[idx] = updated;
    writeAll(jobs);
    return toSummary(updated);
  }

  function cancelJobsForInvoice(ownerUid: string, invoiceId: string): number {
    const jobs = readAll();
    const nowIso = new Date().toISOString();
    let count = 0;
    const next = jobs.map((job) => {
      if (
        job.ownerUid === ownerUid &&
        job.invoiceId === invoiceId &&
        job.status === 'scheduled'
      ) {
        count += 1;
        return { ...job, status: 'cancelled' as const, updatedAtIso: nowIso };
      }
      return job;
    });
    if (count > 0) {
      writeAll(next);
    }
    return count;
  }

  async function processDueJobs(options?: {
    ownerUid?: string;
    nowMs?: number;
    env?: NodeJS.ProcessEnv;
    fetchImpl?: FetchLike;
  }): Promise<{ processed: number; sent: number; failed: number }> {
    const nowMs = options?.nowMs ?? Date.now();
    const env = options?.env ?? process.env;
    const caps = getAutomationCapabilities(env);
    const jobs = readAll();

    const dueIds = jobs
      .filter((job) => {
        if (job.status !== 'scheduled') return false;
        if (options?.ownerUid && job.ownerUid !== options.ownerUid) return false;
        if (job.channel === 'whatsapp-api' && !caps.whatsappCloudConfigured) {
          return false;
        }
        if (job.channel === 'email-api' && !caps.emailApiConfigured) {
          return false;
        }
        const dueMs = Date.parse(job.sendAtIso);
        return Number.isFinite(dueMs) && dueMs <= nowMs;
      })
      .map((j) => j.id);

    if (dueIds.length === 0) {
      return { processed: 0, sent: 0, failed: 0 };
    }

    let sent = 0;
    let failed = 0;

    for (const jobId of dueIds) {
      const currentJobs = readAll();
      const idx = currentJobs.findIndex((j) => j.id === jobId);
      if (idx < 0 || currentJobs[idx].status !== 'scheduled') continue;

      const target = currentJobs[idx];
      currentJobs[idx] = {
        ...target,
        status: 'processing',
        attempts: target.attempts + 1,
        updatedAtIso: new Date().toISOString(),
      };
      writeAll(currentJobs);

      try {
        const pdfBuffer = Buffer.from(target.pdfBase64, 'base64');
        let messageId = '';
        if (target.channel === 'whatsapp-api') {
          const waRes = await sendWhatsAppPdfViaCloudApi(
            {
              toDigits: target.recipient,
              caption: target.body,
              pdfFilename: target.pdfFilename,
              pdfBuffer,
            },
            { env, fetchImpl: options?.fetchImpl }
          );
          messageId = waRes.messageId;
        } else {
          const emailRes = await sendEmailPdfViaResend(
            {
              to: target.recipient,
              subject: target.subject,
              body: target.body,
              pdfFilename: target.pdfFilename,
              pdfBuffer,
            },
            { env, fetchImpl: options?.fetchImpl }
          );
          messageId = emailRes.messageId;
        }

        const afterJobs = readAll();
        const afterIdx = afterJobs.findIndex((j) => j.id === jobId);
        if (afterIdx >= 0) {
          const doneIso = new Date().toISOString();
          afterJobs[afterIdx] = {
            ...afterJobs[afterIdx],
            status: 'sent',
            messageId,
            sentAtIso: doneIso,
            lastError: undefined,
            updatedAtIso: doneIso,
          };
          writeAll(afterJobs);
        }
        sent += 1;
        if (caps.webhookConfigured) {
          void dispatchAutomationWebhook(
            {
              event: 'invoice.scheduled_sent',
              invoiceId: target.invoiceId,
              invoiceNumber: target.invoiceNumber,
              clientLabel: target.clientLabel,
              channel: target.channel,
              recipient: target.recipient,
              status: 'sent',
              messageId,
            },
            { env, fetchImpl: options?.fetchImpl }
          ).catch(() => undefined);
        }
      } catch (err) {
        const afterJobs = readAll();
        const afterIdx = afterJobs.findIndex((j) => j.id === jobId);
        if (afterIdx >= 0) {
          const errMsg =
            err instanceof Error ? err.message : 'Automated dispatch failed.';
          const attempts = afterJobs[afterIdx].attempts;
          // Retry up to 3 attempts on transient errors; mark failed afterward
          afterJobs[afterIdx] = {
            ...afterJobs[afterIdx],
            status: attempts < 3 ? 'scheduled' : 'failed',
            lastError: clampText(errMsg, 300),
            updatedAtIso: new Date().toISOString(),
          };
          writeAll(afterJobs);
        }
        failed += 1;
      }
    }

    return {
      processed: dueIds.length,
      sent,
      failed,
    };
  }

  function retryJobForOwner(ownerUid: string, jobId: string): ScheduledDispatchJobSummary | null {
    const jobs = readAll();
    const idx = jobs.findIndex((j) => j.id === jobId && j.ownerUid === ownerUid);
    if (idx < 0) return null;
    const current = jobs[idx];
    if (current.status === 'sent' || current.status === 'processing') {
      return toSummary(current);
    }
    const nowIso = new Date().toISOString();
    const updated: ScheduledDispatchJob = {
      ...current,
      status: 'scheduled',
      attempts: 0,
      lastError: undefined,
      sendAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    jobs[idx] = updated;
    writeAll(jobs);
    return toSummary(updated);
  }

  return {
    listForOwner,
    upsertScheduledJobsForOwner,
    cancelJobForOwner,
    cancelJobsForInvoice,
    retryJobForOwner,
    processDueJobs,
  };
}
