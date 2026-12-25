import type {
  AutomationCapabilities,
  ScheduledServerJobSummary,
} from '../types/invoice';

async function parseApiJson<T>(res: Response, fallbackMsg: string): Promise<T> {
  const json = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(json.error || fallbackMsg);
  }
  return json;
}

export async function fetchAutomationCapabilities(): Promise<AutomationCapabilities> {
  try {
    const res = await fetch('/api/automation/capabilities');
    if (!res.ok) {
      return {
        whatsappCloudConfigured: false,
        emailApiConfigured: false,
        webhookConfigured: false,
        schedulerActive: false,
      };
    }
    return (await res.json()) as AutomationCapabilities;
  } catch {
    return {
      whatsappCloudConfigured: false,
      emailApiConfigured: false,
      webhookConfigured: false,
      schedulerActive: false,
    };
  }
}

export async function sendAutomatedWhatsAppPdf(
  idToken: string,
  payload: {
    toDigits: string;
    caption: string;
    pdfFilename: string;
    pdfBase64: string;
  }
): Promise<{ ok: boolean; messageId: string; recipient: string }> {
  const res = await fetch('/api/automation/send-whatsapp', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  return parseApiJson(res, 'Could not send WhatsApp PDF automatically.');
}

export async function sendAutomatedEmailPdf(
  idToken: string,
  payload: {
    to: string;
    subject: string;
    body: string;
    pdfFilename: string;
    pdfBase64: string;
    replyTo?: string;
  }
): Promise<{ ok: boolean; messageId: string; recipient: string }> {
  const res = await fetch('/api/automation/send-email', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  return parseApiJson(res, 'Could not send automated email with PDF.');
}

export async function fetchScheduledAutomationJobs(
  idToken: string
): Promise<ScheduledServerJobSummary[]> {
  const res = await fetch('/api/automation/jobs', {
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  const data = await parseApiJson<{ jobs: ScheduledServerJobSummary[] }>(
    res,
    'Could not load scheduled automation jobs.'
  );
  return data.jobs || [];
}

export async function syncScheduledAutomationJobs(
  idToken: string,
  jobs: Array<{
    invoiceId: string;
    invoiceNumber: string;
    clientLabel: string;
    channel: 'email-api' | 'whatsapp-api';
    recipient: string;
    subject: string;
    body: string;
    pdfFilename: string;
    pdfBase64: string;
    triggerKey: string;
    sendAtIso: string;
  }>
): Promise<{
  synced: ScheduledServerJobSummary[];
  jobs: ScheduledServerJobSummary[];
  runResult: { processed: number; sent: number; failed: number };
}> {
  const res = await fetch('/api/automation/jobs/sync', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ jobs }),
  });
  return parseApiJson(res, 'Could not sync background reminder schedule.');
}

export async function cancelScheduledAutomationJob(
  idToken: string,
  jobId: string
): Promise<ScheduledServerJobSummary> {
  const res = await fetch(
    `/api/automation/jobs/${encodeURIComponent(jobId)}/cancel`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    }
  );
  const data = await parseApiJson<{ job: ScheduledServerJobSummary }>(
    res,
    'Could not cancel scheduled job.'
  );
  return data.job;
}

export async function retryScheduledAutomationJob(
  idToken: string,
  jobId: string
): Promise<{
  job: ScheduledServerJobSummary;
  jobs: ScheduledServerJobSummary[];
  runResult: { processed: number; sent: number; failed: number };
}> {
  const res = await fetch(
    `/api/automation/jobs/${encodeURIComponent(jobId)}/retry`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    }
  );
  return parseApiJson(res, 'Could not retry scheduled job.');
}

export async function clearScheduledJobsForInvoice(
  idToken: string,
  invoiceId: string
): Promise<void> {
  try {
    await fetch(
      `/api/automation/jobs/clear-invoice/${encodeURIComponent(invoiceId)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      }
    );
  } catch {
    // Non-fatal cleanup
  }
}

export async function verifyWhatsAppConnection(idToken: string): Promise<{
  ok: boolean;
  verifiedName: string;
  displayPhoneNumber: string;
  qualityRating: string;
  phoneIdMasked: string;
}> {
  const res = await fetch('/api/automation/test-whatsapp', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  return parseApiJson(res, 'Could not verify WhatsApp Business Cloud API connection.');
}

export async function sendTestEmailViaApi(idToken: string): Promise<{
  ok: boolean;
  messageId: string;
  recipient: string;
}> {
  const res = await fetch('/api/automation/test-email', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  return parseApiJson(res, 'Could not send test email via server Email API.');
}

export async function sendTestWebhook(idToken: string): Promise<{
  ok: boolean;
  statusCode: number;
  targetHost: string;
}> {
  const res = await fetch('/api/automation/test-webhook', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  return parseApiJson(res, 'Could not send test event to automation webhook.');
}

export async function emitAutomationWebhookEvent(
  idToken: string,
  payload: {
    event: 'invoice.sent' | 'invoice.paid';
    invoiceId: string;
    invoiceNumber: string;
    clientLabel: string;
    channel?: string;
    recipient?: string;
    totalDisplay?: string;
    currency?: string;
    status?: string;
    messageId?: string;
  }
): Promise<void> {
  try {
    await fetch('/api/automation/webhook-event', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Best-effort non-blocking notification
  }
}
