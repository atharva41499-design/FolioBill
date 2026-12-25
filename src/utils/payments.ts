import type {
  CurrencyCode,
  InvoiceData,
  PaymentProvider,
  PaymentRecord,
} from '../types/invoice';
import {
  calculateInvoiceTotalsFor,
  formatCurrency,
  roundCurrency,
} from './invoiceMath';

export const PAYMENT_METHOD_LABELS: Record<PaymentProvider, string> = {
  paypal: 'PayPal',
  upi: 'UPI Transfer',
  bank: 'Bank Transfer / ACH / Wire',
  cash: 'Cash / Check',
  other: 'Other',
};

/**
 * Validates and normalizes an external payment link URL.
 * Strictly allows https:// URLs only (blocks javascript:, data:, http:, etc.).
 */
export function sanitizePaymentLinkUrl(raw: string | undefined): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.length > 400) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    if (!parsed.hostname) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function isValidPaymentLinkInput(raw: string | undefined): boolean {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return true;
  return sanitizePaymentLinkUrl(trimmed) !== '';
}

export function getPaymentLinkHostLabel(url: string | undefined): string {
  const safe = sanitizePaymentLinkUrl(url);
  if (!safe) return '';
  try {
    return new URL(safe).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

export function getInvoicePayableTarget(invoice: InvoiceData): number {
  const totals = calculateInvoiceTotalsFor(invoice);
  return invoice.tdsEnabled && totals.tdsAmount > 0
    ? totals.netPayable
    : totals.total;
}

export function getRecordedPaidAmount(
  payments: PaymentRecord[] | undefined
): number {
  if (!Array.isArray(payments) || payments.length === 0) return 0;
  const total = payments.reduce((sum, p) => {
    const amt = typeof p?.amount === 'number' && Number.isFinite(p.amount) ? Math.max(0, p.amount) : 0;
    return sum + amt;
  }, 0);
  return roundCurrency(total);
}

export function getInvoicePaymentSummary(invoice: InvoiceData): {
  payableTotal: number;
  amountPaid: number;
  balanceDue: number;
  isPartiallyPaid: boolean;
  isFullyPaidByRecords: boolean;
} {
  const payableTotal = getInvoicePayableTarget(invoice);
  const recorded = getRecordedPaidAmount(invoice.payments);
  const amountPaid =
    invoice.status === 'paid' && recorded === 0 ? payableTotal : recorded;
  const balanceDue =
    invoice.status === 'paid'
      ? 0
      : roundCurrency(Math.max(0, payableTotal - recorded));
  const isPartiallyPaid =
    invoice.status !== 'paid' && recorded > 0 && balanceDue > 0;
  const isFullyPaidByRecords =
    payableTotal > 0 && recorded >= payableTotal - 0.009;

  return {
    payableTotal,
    amountPaid,
    balanceDue,
    isPartiallyPaid,
    isFullyPaidByRecords,
  };
}

export function formatPaymentReceiptText(
  invoice: InvoiceData,
  payment: PaymentRecord,
  remainingBalance: number
): string {
  const senderName =
    invoice.sender.businessName.trim() ||
    invoice.bank.accountHolder.trim() ||
    'Settled Sender';
  const clientName =
    invoice.client.company.trim() || invoice.client.name.trim() || 'Client';
  const currency: CurrencyCode = payment.currency || invoice.currency;

  const lines = [
    `PAYMENT RECEIPT — ${senderName}`,
    `Invoice: ${invoice.invoiceNumber || 'Invoice'}`,
    `Received From: ${clientName}`,
    `Amount Paid: ${formatCurrency(payment.amount, currency)}`,
    `Payment Date: ${payment.paidAtDate || payment.createdAtIso.slice(0, 10)}`,
    `Method: ${PAYMENT_METHOD_LABELS[payment.method] || payment.method}`,
    ...(payment.reference.trim() ? [`Reference: ${payment.reference.trim()}`] : []),
    `Remaining Balance: ${formatCurrency(Math.max(0, remainingBalance), currency)}`,
    ...(payment.note.trim() ? [`Note: ${payment.note.trim()}`] : []),
  ];
  return lines.join('\n');
}
