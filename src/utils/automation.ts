import type {
  AutomationConfig,
  DispatchLogEntry,
  InvoiceData,
} from '../types/invoice';
import type { AppLanguage } from '../i18n/languages';
import { getLocalizedMessageTemplates } from '../i18n/messages';
import {
  buildOpenInvoiceReminderPayloads,
  buildSmsHref,
  extractContactsFromInvoice,
} from './contactExtractor';
import {
  calculateInvoiceTotalsFor,
  formatCurrency,
  sanitizeEmailSubject,
} from './invoiceMath';
import { sanitizePaymentLinkUrl } from './payments';

export function getLocalizedDefaultTemplates(language: AppLanguage = 'en') {
  return getLocalizedMessageTemplates(language);
}

export const DEFAULT_EMAIL_SUBJECT_TEMPLATE =
  'Friendly Reminder: Invoice {{invoiceNumber}} - {{amount}}';

export const DEFAULT_EMAIL_BODY_TEMPLATE = [
  'Hi {{client}},',
  '',
  'Following up on open Invoice {{invoiceNumber}} from {{businessName}} for {{amount}} (due {{dueDate}}).',
  '{{note}}',
  'Please let us know if you need the PDF re-sent or have any questions.',
  '',
  'Thank you,',
  '{{businessName}}',
].join('\n');

export const DEFAULT_WHATSAPP_BODY_TEMPLATE =
  'Hi {{client}}, quick follow-up on Invoice {{invoiceNumber}} from {{businessName}} for {{amount}} (due {{dueDate}}).{{noteInline}} Thank you!';

export const DEFAULT_SMS_BODY_TEMPLATE =
  'Hi {{client}}, quick reminder on Invoice {{invoiceNumber}} ({{amount}}, due {{dueDate}}) from {{businessName}}.{{noteInline}}';

export const TEMPLATE_TOKENS: Array<{ token: string; description: string }> = [
  { token: '{{client}}', description: 'Client contact name' },
  { token: '{{company}}', description: 'Client company / brand' },
  { token: '{{invoiceNumber}}', description: 'Invoice number' },
  { token: '{{amount}}', description: 'Formatted net amount due' },
  { token: '{{dueDate}}', description: 'Due date (YYYY-MM-DD)' },
  { token: '{{businessName}}', description: 'Your business / creator name' },
  { token: '{{project}}', description: 'Project or campaign title' },
  { token: '{{upiId}}', description: 'Your UPI / payout handle' },
  { token: '{{paymentLink}}', description: 'Online payment URL (Stripe, Razorpay, PayPal)' },
];

export const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  autoSendOnFinalize: false,
  enableScheduledReminders: true,
  remindBeforeDueDays: 0,
  remindOnDueDate: true,
  remind3DaysOverdue: true,
  remind7DaysOverdue: true,
  remind14DaysOverdue: false,
  preferredEmailEngine: 'gmail',
  preferredWhatsAppEngine: 'whatsapp-api',
  autoIncludePdf: true,
  customFollowUpNote: '',
  emailSubjectTemplate: '',
  emailBodyTemplate: '',
  whatsappBodyTemplate: '',
};

export type ReminderTriggerKey =
  | 'before-due'
  | 'on-due'
  | '3d-overdue'
  | '7d-overdue'
  | '14d-overdue';

export interface DueReminderCandidate {
  invoice: InvoiceData;
  triggerKey: ReminderTriggerKey;
  triggerLabel: string;
  daysOverdue: number;
  recipientEmail: string | null;
  recipientPhoneDigits: string | null;
  recipientPhoneFormatted: string | null;
  subject: string;
  emailBody: string;
  whatsappBody: string;
  smsBody: string;
  smsHref: string;
}

export interface ScheduledReminderPlan {
  invoice: InvoiceData;
  triggerKey: ReminderTriggerKey;
  triggerLabel: string;
  sendAtIso: string;
  recipientEmail: string | null;
  recipientPhoneDigits: string | null;
  subject: string;
  emailBody: string;
  whatsappBody: string;
}

const YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseYmdToUtcMidnightMs(ymd: string): number | null {
  const match = YMD_REGEX.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

export function formatDateToUtcYmd(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalTodayYmd(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getInvoiceDaysDelta(
  dueDate: string | undefined,
  todayYmd: string = getLocalTodayYmd()
): number | null {
  const todayMs = parseYmdToUtcMidnightMs(todayYmd);
  const dueMs = parseYmdToUtcMidnightMs(dueDate || '');
  if (todayMs === null || dueMs === null) return null;
  return Math.round((todayMs - dueMs) / 86_400_000);
}

export function hasSuccessfulDispatchForTrigger(
  logs: DispatchLogEntry[],
  invoiceId: string,
  triggerKey: string
): boolean {
  return logs.some(
    (entry) =>
      entry.invoiceId === invoiceId &&
      entry.triggerKey === triggerKey &&
      entry.status === 'sent'
  );
}

export function renderFollowUpTemplate(
  template: string,
  invoice: InvoiceData,
  customNote = ''
): string {
  const totals = calculateInvoiceTotalsFor(invoice);
  const hasTds = invoice.tdsEnabled && totals.tdsAmount > 0;
  const formattedTotal = formatCurrency(
    hasTds ? totals.netPayable : totals.total,
    invoice.currency
  );
  const senderLabel =
    invoice.sender.businessName.trim() ||
    invoice.bank.accountHolder.trim() ||
    'Our Studio';
  const clientLabel =
    invoice.client.name.trim() || invoice.client.company.trim() || 'there';
  const companyLabel =
    invoice.client.company.trim() || invoice.client.name.trim() || 'Client';
  const cleanNote = customNote.trim();

  const replacements: Record<string, string> = {
    '{{client}}': clientLabel,
    '{{company}}': companyLabel,
    '{{invoiceNumber}}': invoice.invoiceNumber.trim() || 'Invoice',
    '{{amount}}': formattedTotal,
    '{{dueDate}}': invoice.dueDate || 'on receipt',
    '{{businessName}}': senderLabel,
    '{{project}}': invoice.projectTitle.trim() || 'recent work',
    '{{upiId}}': invoice.bank.upiOrHandle.trim() || '',
    '{{paymentLink}}': sanitizePaymentLinkUrl(invoice.paymentLink),
    '{{note}}': cleanNote ? `\n${cleanNote}\n` : '',
    '{{noteInline}}': cleanNote ? ` ${cleanNote}` : '',
  };

  let output = template;
  for (const [token, val] of Object.entries(replacements)) {
    output = output.split(token).join(val);
  }
  return output.replace(/\n{3,}/g, '\n\n').trim();
}

export function resolveFollowUpMessages(
  invoice: InvoiceData,
  config: AutomationConfig,
  defaultCountryCode = '1',
  language: AppLanguage = 'en'
) {
  const fallback = buildOpenInvoiceReminderPayloads(
    invoice,
    defaultCountryCode,
    config.customFollowUpNote,
    language
  );
  const contacts = extractContactsFromInvoice(invoice, defaultCountryCode);

  const rawSubject = config.emailSubjectTemplate?.trim()
    ? renderFollowUpTemplate(
        config.emailSubjectTemplate,
        invoice,
        config.customFollowUpNote
      )
    : fallback.subject;
  const subject = sanitizeEmailSubject(rawSubject);

  const emailBody = config.emailBodyTemplate?.trim()
    ? renderFollowUpTemplate(
        config.emailBodyTemplate,
        invoice,
        config.customFollowUpNote
      )
    : fallback.reminderText;

  const whatsappBody = config.whatsappBodyTemplate?.trim()
    ? renderFollowUpTemplate(
        config.whatsappBodyTemplate,
        invoice,
        config.customFollowUpNote
      )
    : fallback.reminderText;

  const waDigits = contacts.primaryPhone?.e164Digits || '';
  const whatsappHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(whatsappBody)}`
    : `https://wa.me/?text=${encodeURIComponent(whatsappBody)}`;
  const smsBody = fallback.smsMessage;
  const smsHref = buildSmsHref(waDigits, smsBody);

  return {
    subject,
    emailBody,
    whatsappBody,
    whatsappHref,
    smsBody,
    smsHref,
    recipientEmail: contacts.primaryEmail,
    recipientPhone: contacts.primaryPhone,
  };
}

/**
 * Computes open invoices whose due-date rules have triggered as of `todayYmd`
 * and have not yet been successfully dispatched for that trigger stage.
 */
export function computeDueReminderCandidates(
  invoices: InvoiceData[],
  config: AutomationConfig,
  dispatchLogs: DispatchLogEntry[],
  defaultCountryCode = '1',
  todayYmd: string = getLocalTodayYmd(),
  language: AppLanguage = 'en'
): DueReminderCandidate[] {
  if (!config.enableScheduledReminders) return [];
  const todayMs = parseYmdToUtcMidnightMs(todayYmd);
  if (todayMs === null) return [];

  const beforeDays = Math.max(0, Math.min(14, config.remindBeforeDueDays ?? 0));
  const candidates: DueReminderCandidate[] = [];

  for (const inv of invoices) {
    if (inv.status === 'paid' || inv.id.startsWith('inv_sample_')) continue;
    const dueMs = parseYmdToUtcMidnightMs(inv.dueDate || '');
    if (dueMs === null) continue;

    const daysOverdue = Math.round((todayMs - dueMs) / 86_400_000);

    let triggerKey: ReminderTriggerKey | null = null;
    let triggerLabel = '';

    if (daysOverdue >= 14 && config.remind14DaysOverdue) {
      triggerKey = '14d-overdue';
      triggerLabel = `${daysOverdue}d overdue (14d+ escalation)`;
    } else if (daysOverdue >= 7 && config.remind7DaysOverdue) {
      triggerKey = '7d-overdue';
      triggerLabel = `${daysOverdue} days overdue (7d+ rule)`;
    } else if (daysOverdue >= 3 && config.remind3DaysOverdue) {
      triggerKey = '3d-overdue';
      triggerLabel = `${daysOverdue} days overdue (3d+ rule)`;
    } else if (daysOverdue >= 0 && config.remindOnDueDate) {
      triggerKey = 'on-due';
      triggerLabel = daysOverdue === 0 ? 'Due today' : `${daysOverdue}d past due`;
    } else if (
      beforeDays > 0 &&
      daysOverdue < 0 &&
      Math.abs(daysOverdue) <= beforeDays
    ) {
      triggerKey = 'before-due';
      triggerLabel = `Due in ${Math.abs(daysOverdue)} ${
        Math.abs(daysOverdue) === 1 ? 'day' : 'days'
      }`;
    }

    if (!triggerKey) continue;
    if (hasSuccessfulDispatchForTrigger(dispatchLogs, inv.id, triggerKey)) {
      continue;
    }

    const resolved = resolveFollowUpMessages(
      inv,
      config,
      defaultCountryCode,
      language
    );
    if (!resolved.recipientEmail && !resolved.recipientPhone) {
      continue;
    }

    candidates.push({
      invoice: inv,
      triggerKey,
      triggerLabel,
      daysOverdue,
      recipientEmail: resolved.recipientEmail,
      recipientPhoneDigits: resolved.recipientPhone?.e164Digits || null,
      recipientPhoneFormatted: resolved.recipientPhone?.formatted || null,
      subject: resolved.subject,
      emailBody: resolved.emailBody,
      whatsappBody: resolved.whatsappBody,
      smsBody: resolved.smsBody,
      smsHref: resolved.smsHref,
    });
  }

  return candidates.sort((a, b) => b.daysOverdue - a.daysOverdue);
}

/**
 * Generates server-scheduleable reminder plans for open invoices (sent at 09:00 UTC on target date,
 * or immediately if that trigger window has already arrived).
 */
export function buildServerReminderSchedulePlans(
  invoices: InvoiceData[],
  config: AutomationConfig,
  dispatchLogs: DispatchLogEntry[],
  defaultCountryCode = '1',
  now: Date = new Date(),
  language: AppLanguage = 'en'
): ScheduledReminderPlan[] {
  if (!config.enableScheduledReminders) return [];
  const plans: ScheduledReminderPlan[] = [];
  const nowMs = now.getTime();
  const beforeDays = Math.max(0, Math.min(14, config.remindBeforeDueDays ?? 0));

  const rules: Array<{
    enabled: boolean;
    offsetDays: number;
    key: ReminderTriggerKey;
    label: string;
  }> = [
    ...(beforeDays > 0
      ? [
          {
            enabled: true,
            offsetDays: -beforeDays,
            key: 'before-due' as const,
            label: `${beforeDays} days before due`,
          },
        ]
      : []),
    {
      enabled: config.remindOnDueDate,
      offsetDays: 0,
      key: 'on-due',
      label: 'On due date',
    },
    {
      enabled: config.remind3DaysOverdue,
      offsetDays: 3,
      key: '3d-overdue',
      label: '3 days overdue',
    },
    {
      enabled: config.remind7DaysOverdue,
      offsetDays: 7,
      key: '7d-overdue',
      label: '7 days overdue',
    },
    {
      enabled: Boolean(config.remind14DaysOverdue),
      offsetDays: 14,
      key: '14d-overdue',
      label: '14 days overdue',
    },
  ];

  for (const inv of invoices) {
    if (inv.status === 'paid' || inv.id.startsWith('inv_sample_')) continue;
    const dueMs = parseYmdToUtcMidnightMs(inv.dueDate || '');
    if (dueMs === null) continue;

    const resolved = resolveFollowUpMessages(
      inv,
      config,
      defaultCountryCode,
      language
    );
    if (!resolved.recipientEmail && !resolved.recipientPhone) continue;

    for (const rule of rules) {
      if (!rule.enabled) continue;
      if (hasSuccessfulDispatchForTrigger(dispatchLogs, inv.id, rule.key)) continue;

      const targetMs = dueMs + rule.offsetDays * 86_400_000 + 9 * 3_600_000;
      const sendAtIso = new Date(Math.max(targetMs, nowMs)).toISOString();

      plans.push({
        invoice: inv,
        triggerKey: rule.key,
        triggerLabel: rule.label,
        sendAtIso,
        recipientEmail: resolved.recipientEmail,
        recipientPhoneDigits: resolved.recipientPhone?.e164Digits || null,
        subject: resolved.subject,
        emailBody: resolved.emailBody,
        whatsappBody: resolved.whatsappBody,
      });
    }
  }

  return plans;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}
