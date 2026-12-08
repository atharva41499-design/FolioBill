import type {
  AutomationConfig,
  DispatchLogEntry,
  InvoiceData,
} from '../types/invoice';
import { buildOpenInvoiceReminderPayloads } from './contactExtractor';

export const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  autoSendOnFinalize: false,
  enableScheduledReminders: true,
  remindOnDueDate: true,
  remind3DaysOverdue: true,
  remind7DaysOverdue: true,
  preferredEmailEngine: 'gmail',
  preferredWhatsAppEngine: 'whatsapp-api',
  autoIncludePdf: true,
  customFollowUpNote: '',
};

export type ReminderTriggerKey = 'on-due' | '3d-overdue' | '7d-overdue';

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

/**
 * Computes open invoices whose due-date rules have triggered as of `todayYmd`
 * and have not yet been successfully dispatched for that trigger stage.
 */
export function computeDueReminderCandidates(
  invoices: InvoiceData[],
  config: AutomationConfig,
  dispatchLogs: DispatchLogEntry[],
  defaultCountryCode = '1',
  todayYmd: string = getLocalTodayYmd()
): DueReminderCandidate[] {
  if (!config.enableScheduledReminders) return [];
  const todayMs = parseYmdToUtcMidnightMs(todayYmd);
  if (todayMs === null) return [];

  const candidates: DueReminderCandidate[] = [];

  for (const inv of invoices) {
    if (inv.status === 'paid' || inv.id.startsWith('inv_sample_')) continue;
    const dueMs = parseYmdToUtcMidnightMs(inv.dueDate || '');
    if (dueMs === null) continue;

    const daysOverdue = Math.round((todayMs - dueMs) / 86_400_000);
    if (daysOverdue < 0) continue;

    let triggerKey: ReminderTriggerKey | null = null;
    let triggerLabel = '';

    if (daysOverdue >= 7 && config.remind7DaysOverdue) {
      triggerKey = '7d-overdue';
      triggerLabel = `${daysOverdue} days overdue (7d+ rule)`;
    } else if (daysOverdue >= 3 && config.remind3DaysOverdue) {
      triggerKey = '3d-overdue';
      triggerLabel = `${daysOverdue} days overdue (3d+ rule)`;
    } else if (daysOverdue >= 0 && config.remindOnDueDate) {
      triggerKey = 'on-due';
      triggerLabel = daysOverdue === 0 ? 'Due today' : `${daysOverdue}d past due`;
    }

    if (!triggerKey) continue;
    if (hasSuccessfulDispatchForTrigger(dispatchLogs, inv.id, triggerKey)) {
      continue;
    }

    const payloads = buildOpenInvoiceReminderPayloads(
      inv,
      defaultCountryCode,
      config.customFollowUpNote
    );
    if (!payloads.recipientEmail && !payloads.recipientPhone) {
      continue;
    }

    const waCaption = payloads.reminderText;
    candidates.push({
      invoice: inv,
      triggerKey,
      triggerLabel,
      daysOverdue,
      recipientEmail: payloads.recipientEmail,
      recipientPhoneDigits: payloads.recipientPhone?.e164Digits || null,
      recipientPhoneFormatted: payloads.recipientPhone?.formatted || null,
      subject: payloads.subject,
      emailBody: payloads.reminderText,
      whatsappBody: waCaption,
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
  now: Date = new Date()
): ScheduledReminderPlan[] {
  if (!config.enableScheduledReminders) return [];
  const plans: ScheduledReminderPlan[] = [];
  const nowMs = now.getTime();

  const rules: Array<{ enabled: boolean; offsetDays: number; key: ReminderTriggerKey; label: string }> = [
    { enabled: config.remindOnDueDate, offsetDays: 0, key: 'on-due', label: 'On due date' },
    { enabled: config.remind3DaysOverdue, offsetDays: 3, key: '3d-overdue', label: '3 days overdue' },
    { enabled: config.remind7DaysOverdue, offsetDays: 7, key: '7d-overdue', label: '7 days overdue' },
  ];

  for (const inv of invoices) {
    if (inv.status === 'paid' || inv.id.startsWith('inv_sample_')) continue;
    const dueMs = parseYmdToUtcMidnightMs(inv.dueDate || '');
    if (dueMs === null) continue;

    const payloads = buildOpenInvoiceReminderPayloads(
      inv,
      defaultCountryCode,
      config.customFollowUpNote
    );
    if (!payloads.recipientEmail && !payloads.recipientPhone) continue;

    for (const rule of rules) {
      if (!rule.enabled) continue;
      if (hasSuccessfulDispatchForTrigger(dispatchLogs, inv.id, rule.key)) continue;

      // Schedule at 09:00 UTC on target day (or current timestamp if already past)
      const targetMs = dueMs + rule.offsetDays * 86_400_000 + 9 * 3_600_000;
      const sendAtIso = new Date(Math.max(targetMs, nowMs)).toISOString();

      plans.push({
        invoice: inv,
        triggerKey: rule.key,
        triggerLabel: rule.label,
        sendAtIso,
        recipientEmail: payloads.recipientEmail,
        recipientPhoneDigits: payloads.recipientPhone?.e164Digits || null,
        subject: payloads.subject,
        emailBody: payloads.reminderText,
        whatsappBody: payloads.reminderText,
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
