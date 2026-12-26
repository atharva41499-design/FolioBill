import type {
  ContactExtractionResult,
  DetectedEmail,
  DetectedPhone,
  InvoiceData,
  InvoiceTotals,
} from '../types/invoice';
import type { AppLanguage } from '../i18n/languages';
import { getLocalizedMessageTemplates } from '../i18n/messages';
import {
  calculateInvoiceTotalsFor,
  formatCurrency,
  formatCurrencyForEmailSubject,
  sanitizeEmailSubject,
} from './invoiceMath';
import { sanitizePaymentLinkUrl } from './payments';

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_REGEX = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{3,5}(?:[\s.-]?\d{1,4})?/g;

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmed);
}

export function normalizePhoneForWhatsApp(
  raw: string,
  defaultCountryCode = '1'
): { e164Digits: string; formatted: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(trimmed)) return null;
  if (/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(trimmed)) return null;
  if (/[$€£₹]/.test(trimmed)) return null;

  const hasPlusPrefix = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/\D/g, '');

  if (digitsOnly.length < 7 || digitsOnly.length > 15) return null;

  let e164Digits = digitsOnly;
  const cleanCountry = defaultCountryCode.replace(/\D/g, '') || '1';

  if (!hasPlusPrefix && digitsOnly.length === 10) {
    e164Digits = `${cleanCountry}${digitsOnly}`;
  } else if (digitsOnly.startsWith('00') && digitsOnly.length > 10) {
    e164Digits = digitsOnly.slice(2);
  }

  return {
    e164Digits,
    formatted: hasPlusPrefix ? trimmed : `+${e164Digits}`,
  };
}

interface TextSource {
  label: string;
  text: string;
  priority: number;
}

export function extractContactsFromInvoice(
  invoice: InvoiceData,
  defaultCountryCode = '1'
): ContactExtractionResult {
  const sources: TextSource[] = [
    { label: 'Client Email field', text: invoice.client.email, priority: 100 },
    { label: 'Client Phone field', text: invoice.client.phone, priority: 100 },
    { label: 'Client Name / Company', text: `${invoice.client.name} ${invoice.client.company}`, priority: 80 },
    { label: 'Billing Address', text: invoice.client.address, priority: 70 },
    { label: 'Project Title', text: invoice.projectTitle, priority: 60 },
    { label: 'Invoice Notes', text: invoice.notes, priority: 50 },
    { label: 'Payment Terms', text: invoice.paymentTerms, priority: 40 },
    {
      label: 'Line Items',
      text: invoice.items.map((item) => `${item.description} ${item.details}`).join(' '),
      priority: 30,
    },
  ];

  const emailMap = new Map<string, DetectedEmail>();
  const phoneMap = new Map<string, DetectedPhone>();

  for (const src of sources) {
    if (!src.text || !src.text.trim()) continue;

    const emailMatches = src.text.match(EMAIL_REGEX) || [];
    for (const match of emailMatches) {
      const normalized = match.toLowerCase();
      if (!isValidEmail(normalized)) continue;
      const existing = emailMap.get(normalized);
      if (!existing || src.priority > existing.priority) {
        emailMap.set(normalized, {
          email: match.trim(),
          source: src.label,
          priority: src.priority,
        });
      }
    }

    const textWithoutEmails = src.text.replace(EMAIL_REGEX, ' ');
    const phoneMatches = textWithoutEmails.match(PHONE_REGEX) || [];
    for (const match of phoneMatches) {
      const candidate = match.trim();
      const isDedicatedPhoneField = src.label === 'Client Phone field';
      if (
        !isDedicatedPhoneField &&
        !/[+\s().-]/.test(candidate) &&
        candidate.replace(/\D/g, '').length < 10
      ) {
        continue;
      }
      if (!isDedicatedPhoneField && /^\d{4,9}$/.test(candidate)) {
        continue;
      }
      const normalized = normalizePhoneForWhatsApp(candidate, defaultCountryCode);
      if (!normalized) continue;
      const existing = phoneMap.get(normalized.e164Digits);
      if (!existing || src.priority > existing.priority) {
        phoneMap.set(normalized.e164Digits, {
          raw: candidate,
          e164Digits: normalized.e164Digits,
          formatted: normalized.formatted,
          source: src.label,
          priority: src.priority,
        });
      }
    }
  }

  const emails = Array.from(emailMap.values()).sort((a, b) => b.priority - a.priority);
  const phones = Array.from(phoneMap.values()).sort((a, b) => b.priority - a.priority);

  return {
    emails,
    phones,
    primaryEmail: emails[0]?.email ?? null,
    primaryPhone: phones[0] ?? null,
  };
}

export interface SmartSnippetExtraction {
  email: string | null;
  phone: string | null;
  companyOrName: string | null;
}

export function extractContactSnippet(rawText: string): SmartSnippetExtraction {
  const emailMatch = rawText.match(EMAIL_REGEX);
  const email = emailMatch && isValidEmail(emailMatch[0]) ? emailMatch[0].trim() : null;

  const withoutEmail = rawText.replace(EMAIL_REGEX, ' ');
  const phoneMatches = withoutEmail.match(PHONE_REGEX) || [];
  let phone: string | null = null;
  for (const m of phoneMatches) {
    const norm = normalizePhoneForWhatsApp(m);
    if (norm) {
      phone = m.trim();
      break;
    }
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const nonContactLine = lines.find(
    (line) => !line.includes('@') && !/\d{7,}/.test(line.replace(/\D/g, ''))
  );

  return {
    email,
    phone,
    companyOrName: nonContactLine ? nonContactLine.slice(0, 80) : null,
  };
}

export interface EmailDispatchPayload {
  to: string;
  subject: string;
  body: string;
  mailtoHref: string;
  gmailHref: string;
}

/**
 * Concise, polite cover note designed to accompany the attached PDF invoice
 * (instead of dumping an ugly raw text table into the email).
 */
export function buildEmailDispatchPayload(
  invoice: InvoiceData,
  totals: InvoiceTotals,
  recipientEmail: string,
  language: AppLanguage = 'en'
): EmailDispatchPayload {
  const tpl = getLocalizedMessageTemplates(language);
  const senderLabel =
    invoice.sender.businessName.trim() ||
    invoice.bank.accountHolder.trim() ||
    tpl.defaultStudioLabel;
  const clientLabel =
    invoice.client.name.trim() ||
    invoice.client.company.trim() ||
    tpl.defaultClientLabel;
  const hasTds = invoice.tdsEnabled && totals.tdsAmount > 0;
  const payableAmount = hasTds ? totals.netPayable : totals.total;
  const formattedTotal = formatCurrency(payableAmount, invoice.currency);
  const formattedSubjectTotal = formatCurrencyForEmailSubject(
    payableAmount,
    invoice.currency
  );
  const tdsClause = hasTds
    ? tpl.tdsClause(invoice.tdsRate, formatCurrency(totals.total, invoice.currency))
    : '';
  const invoiceTag = invoice.invoiceNumber.trim() || 'Invoice';
  const projectSuffix = invoice.projectTitle.trim()
    ? tpl.projectFor(invoice.projectTitle.trim())
    : '';
  const duePart = invoice.dueDate ? tpl.dueLabel(invoice.dueDate) : '';
  const safePayLink = sanitizePaymentLinkUrl(invoice.paymentLink);
  const paySection = safePayLink ? `\n${tpl.payOnlineLabel(safePayLink)}\n` : '';

  const fill = (src: string, amountText: string) =>
    src
      .split('{{client}}').join(clientLabel)
      .split('{{invoiceNumber}}').join(invoiceTag)
      .split('{{businessName}}').join(senderLabel)
      .split('{{amount}}').join(amountText)
      .split('{{projectSuffix}}').join(projectSuffix)
      .split('{{tdsClause}}').join(tdsClause)
      .split('{{duePart}}').join(duePart)
      .split('{{paySection}}').join(paySection);

  const subject = sanitizeEmailSubject(
    fill(tpl.dispatchEmailSubject, formattedSubjectTotal)
  );
  const body = fill(tpl.dispatchEmailBody, formattedTotal)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const to = recipientEmail.trim();

  const mailtoHref = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;

  const gmailHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    to
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return {
    to,
    subject,
    body,
    mailtoHref,
    gmailHref,
  };
}

export interface WhatsAppDispatchPayload {
  phoneDigits: string;
  message: string;
  whatsappHref: string;
}

/**
 * Concise WhatsApp cover caption meant to accompany the pasted invoice card
 * or downloaded PDF invoice.
 */
export function buildWhatsAppDispatchPayload(
  invoice: InvoiceData,
  totals: InvoiceTotals,
  phoneDigits: string,
  language: AppLanguage = 'en'
): WhatsAppDispatchPayload {
  const tpl = getLocalizedMessageTemplates(language);
  const senderLabel =
    invoice.sender.businessName.trim() ||
    invoice.bank.accountHolder.trim() ||
    tpl.defaultStudioLabel;
  const clientLabel =
    invoice.client.name.trim() ||
    invoice.client.company.trim() ||
    tpl.defaultClientLabel;
  const hasTds = invoice.tdsEnabled && totals.tdsAmount > 0;
  const payableAmount = hasTds ? totals.netPayable : totals.total;
  const formattedTotal = formatCurrency(payableAmount, invoice.currency);
  const tdsShort = hasTds ? tpl.tdsShortClause(invoice.tdsRate) : '';
  const invoiceTag = invoice.invoiceNumber.trim() || 'Invoice';
  const projectParen = invoice.projectTitle.trim()
    ? ` (${invoice.projectTitle.trim()})`
    : '';
  const dueSentence = invoice.dueDate ? ` ${tpl.dueLabel(invoice.dueDate).trim()}` : '';
  const safePayLink = sanitizePaymentLinkUrl(invoice.paymentLink);
  const payClause = safePayLink ? ` ${tpl.payOnlineLabel(safePayLink)}` : '';

  const message = tpl.dispatchWhatsappBody
    .split('{{client}}').join(clientLabel)
    .split('{{invoiceNumber}}').join(invoiceTag)
    .split('{{projectParen}}').join(projectParen)
    .split('{{businessName}}').join(senderLabel)
    .split('{{amount}}').join(formattedTotal)
    .split('{{tdsShort}}').join(tdsShort)
    .split('{{dueSentence}}').join(language === 'en' ? (invoice.dueDate ? ` Due ${invoice.dueDate}.` : '') : dueSentence)
    .split('{{payClause}}').join(language === 'en' ? (safePayLink ? ` Pay online: ${safePayLink}` : '') : payClause)
    .replace(/\s{2,}/g, ' ')
    .trim();

  const cleanDigits = phoneDigits.replace(/\D/g, '');
  const whatsappHref = cleanDigits
    ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  return {
    phoneDigits: cleanDigits,
    message,
    whatsappHref,
  };
}

export interface SmsDispatchPayload {
  phoneDigits: string;
  message: string;
  smsHref: string;
}

/**
 * Builds an SMS/Messages deep link that works across Android Messages and iOS Messages.
 */
export function buildSmsHref(
  phoneDigits: string,
  message: string,
  platform?: 'ios' | 'standard'
): string {
  const cleanDigits = phoneDigits.replace(/\D/g, '');
  const encoded = encodeURIComponent(message);
  const isIos =
    platform === 'ios' ||
    (platform !== 'standard' &&
      typeof navigator !== 'undefined' &&
      /iPad|iPhone|iPod/i.test(navigator.userAgent));

  if (!cleanDigits) {
    return isIos ? `sms:&body=${encoded}` : `sms:?body=${encoded}`;
  }
  const delimiter = isIos ? '&' : '?';
  return `sms:+${cleanDigits}${delimiter}body=${encoded}`;
}

/**
 * Concise SMS / iMessage text meant for native Messages app dispatch.
 */
export function buildSmsDispatchPayload(
  invoice: InvoiceData,
  totals: InvoiceTotals,
  phoneDigits: string,
  language: AppLanguage = 'en'
): SmsDispatchPayload {
  const tpl = getLocalizedMessageTemplates(language);
  const senderLabel =
    invoice.sender.businessName.trim() ||
    invoice.bank.accountHolder.trim() ||
    tpl.defaultStudioLabel;
  const clientLabel =
    invoice.client.name.trim() ||
    invoice.client.company.trim() ||
    tpl.defaultClientLabel;
  const hasTds = invoice.tdsEnabled && totals.tdsAmount > 0;
  const payableAmount = hasTds ? totals.netPayable : totals.total;
  const formattedTotal = formatCurrencyForEmailSubject(payableAmount, invoice.currency);
  const invoiceTag = invoice.invoiceNumber.trim() || 'Invoice';
  const duePart = invoice.dueDate ? tpl.dueLabel(invoice.dueDate) : '';
  const safePayLink = sanitizePaymentLinkUrl(invoice.paymentLink);
  const payShort = safePayLink ? ` ${language === 'en' ? `Pay: ${safePayLink}` : tpl.payOnlineLabel(safePayLink)}` : '';

  const message = tpl.dispatchSmsBody
    .split('{{client}}').join(clientLabel)
    .split('{{invoiceNumber}}').join(invoiceTag)
    .split('{{businessName}}').join(senderLabel)
    .split('{{amount}}').join(formattedTotal)
    .split('{{duePart}}').join(duePart)
    .split('{{payShort}}').join(payShort)
    .replace(/\s{2,}/g, ' ')
    .trim();

  const cleanDigits = phoneDigits.replace(/\D/g, '');
  const smsHref = buildSmsHref(cleanDigits, message);

  return {
    phoneDigits: cleanDigits,
    message,
    smsHref,
  };
}

export interface OpenInvoiceReminderPayloads {
  emailHref: string;
  gmailHref: string;
  whatsappHref: string;
  smsHref: string;
  subject: string;
  reminderText: string;
  smsMessage: string;
  recipientEmail: string | null;
  recipientPhone: DetectedPhone | null;
}

export function buildOpenInvoiceReminderPayloads(
  invoice: InvoiceData,
  defaultCountryCode = '1',
  customNote = '',
  language: AppLanguage = 'en'
): OpenInvoiceReminderPayloads {
  const tpl = getLocalizedMessageTemplates(language);
  const totals = calculateInvoiceTotalsFor(invoice);
  const contacts = extractContactsFromInvoice(invoice, defaultCountryCode);
  const senderLabel =
    invoice.sender.businessName.trim() ||
    invoice.bank.accountHolder.trim() ||
    tpl.defaultStudioLabel;
  const clientLabel =
    invoice.client.name.trim() ||
    invoice.client.company.trim() ||
    tpl.defaultClientLabel;
  const hasTds = invoice.tdsEnabled && totals.tdsAmount > 0;
  const payableAmount = hasTds ? totals.netPayable : totals.total;
  const formattedTotal = formatCurrency(payableAmount, invoice.currency);
  const formattedSubjectTotal = formatCurrencyForEmailSubject(
    payableAmount,
    invoice.currency
  );
  const invoiceTag = invoice.invoiceNumber.trim() || 'Invoice';
  const dueDateVal = invoice.dueDate || 'on receipt';
  const cleanNote = customNote.trim();
  const safePayLink = sanitizePaymentLinkUrl(invoice.paymentLink);

  const fillReminder = (
    src: string,
    amountText: string,
    includePayBlock: boolean
  ) => {
    const noteBlock = cleanNote ? `\n${cleanNote}\n` : '';
    const noteInline = cleanNote ? ` ${cleanNote}` : '';
    const out = src
      .split('{{client}}').join(clientLabel)
      .split('{{company}}').join(invoice.client.company.trim() || clientLabel)
      .split('{{invoiceNumber}}').join(invoiceTag)
      .split('{{businessName}}').join(senderLabel)
      .split('{{amount}}').join(amountText)
      .split('{{dueDate}}').join(dueDateVal)
      .split('{{note}}').join(noteBlock)
      .split('{{noteInline}}').join(noteInline);
    if (!includePayBlock || !safePayLink) return out;
    return `${out}\n\n${tpl.payOnlineLabel(safePayLink)}`;
  };

  const subject = sanitizeEmailSubject(
    fillReminder(tpl.emailSubject, formattedSubjectTotal, false)
  );
  const emailRaw = fillReminder(tpl.emailBody, formattedTotal, false);
  const reminderText = (
    safePayLink
      ? `${emailRaw}\n\n${tpl.payOnlineLabel(safePayLink)}`
      : emailRaw
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const to = contacts.primaryEmail || '';
  const emailHref = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(reminderText)}`;
  const gmailHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    to
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(reminderText)}`;

  const waBase = fillReminder(tpl.whatsappBody, formattedTotal, false);
  const waMessage = `${waBase}${
    safePayLink ? ` ${language === 'en' ? `Pay online: ${safePayLink}` : tpl.payOnlineLabel(safePayLink)}` : ''
  }`
    .replace(/\s{2,}/g, ' ')
    .trim();
  const digits = contacts.primaryPhone?.e164Digits || '';
  const whatsappHref = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(waMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

  const smsBase = fillReminder(tpl.smsBody, formattedSubjectTotal, false);
  const smsMessage = `${smsBase}${
    safePayLink ? ` ${language === 'en' ? `Pay: ${safePayLink}` : tpl.payOnlineLabel(safePayLink)}` : ''
  }`
    .replace(/\s{2,}/g, ' ')
    .trim();
  const smsHref = buildSmsHref(digits, smsMessage);

  return {
    emailHref,
    gmailHref,
    whatsappHref,
    smsHref,
    subject,
    reminderText,
    smsMessage,
    recipientEmail: contacts.primaryEmail,
    recipientPhone: contacts.primaryPhone,
  };
}
