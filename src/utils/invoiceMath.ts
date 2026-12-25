import type {
  BankDetails,
  CurrencyCode,
  GstRegime,
  InvoiceData,
  InvoiceTotals,
  LineItem,
  TaxMode,
} from '../types/invoice';

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; locale: string; label: string }
> = {
  USD: { symbol: '$', locale: 'en-US', label: 'USD ($)' },
  EUR: { symbol: '€', locale: 'en-IE', label: 'EUR (€)' },
  GBP: { symbol: '£', locale: 'en-GB', label: 'GBP (£)' },
  INR: { symbol: '₹', locale: 'en-IN', label: 'INR (₹)' },
  CAD: { symbol: 'CA$', locale: 'en-CA', label: 'CAD (CA$)' },
  AUD: { symbol: 'A$', locale: 'en-AU', label: 'AUD (A$)' },
  SGD: { symbol: 'S$', locale: 'en-SG', label: 'SGD (S$)' },
};

export interface TaxTdsOptions {
  taxMode?: TaxMode;
  gstRegime?: GstRegime;
  tdsEnabled?: boolean;
  tdsRate?: number;
}

export function calculateLineAmount(item: Pick<LineItem, 'quantity' | 'rate'>): number {
  const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
  const rate = Number.isFinite(item.rate) ? Math.max(0, item.rate) : 0;
  return roundCurrency(qty * rate);
}

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateInvoiceTotals(
  items: LineItem[],
  discountType: 'percent' | 'fixed',
  discountValue: number,
  taxRate: number,
  options?: TaxTdsOptions
): InvoiceTotals {
  const subtotal = roundCurrency(
    items.reduce((sum, item) => sum + calculateLineAmount(item), 0)
  );

  const safeDiscount = Number.isFinite(discountValue) ? Math.max(0, discountValue) : 0;
  const rawDiscount =
    discountType === 'percent'
      ? (subtotal * Math.min(100, safeDiscount)) / 100
      : safeDiscount;
  const discountAmount = roundCurrency(Math.min(subtotal, rawDiscount));

  const taxableAmount = roundCurrency(Math.max(0, subtotal - discountAmount));
  const safeTaxRate = Number.isFinite(taxRate) ? Math.max(0, Math.min(100, taxRate)) : 0;
  const taxAmount = roundCurrency((taxableAmount * safeTaxRate) / 100);

  const taxMode: TaxMode = options?.taxMode || 'simple';
  const gstRegime: GstRegime = options?.gstRegime || 'cgst_sgst';

  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  if (taxMode === 'gst' && taxAmount > 0) {
    if (gstRegime === 'cgst_sgst') {
      cgstAmount = roundCurrency(taxAmount / 2);
      sgstAmount = roundCurrency(taxAmount - cgstAmount);
    } else {
      igstAmount = taxAmount;
    }
  }

  const total = roundCurrency(taxableAmount + taxAmount);

  // Under Indian TDS rules (Sec 194J / 194C), TDS is deducted ONLY on the base taxable value (excluding GST).
  const tdsEnabled = Boolean(options?.tdsEnabled);
  const safeTdsRate =
    tdsEnabled && Number.isFinite(options?.tdsRate)
      ? Math.max(0, Math.min(100, options!.tdsRate!))
      : 0;
  const tdsAmount = tdsEnabled
    ? roundCurrency((taxableAmount * safeTdsRate) / 100)
    : 0;
  const netPayable = roundCurrency(Math.max(0, total - tdsAmount));

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    total,
    tdsAmount,
    netPayable,
  };
}

export function calculateInvoiceTotalsFor(invoice: InvoiceData): InvoiceTotals {
  return calculateInvoiceTotals(
    invoice.items,
    invoice.discountType,
    invoice.discountValue,
    invoice.taxRate,
    {
      taxMode: invoice.taxMode,
      gstRegime: invoice.gstRegime,
      tdsEnabled: invoice.tdsEnabled,
      tdsRate: invoice.tdsRate,
    }
  );
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.USD;
  try {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${meta.symbol}${roundCurrency(amount).toFixed(2)}`;
  }
}

/**
 * Replaces the Rupee symbol with ASCII "Rs." and em/en dashes with ASCII "-"
 * so email subjects render reliably across mobile & desktop mail notifications.
 */
export function sanitizeEmailSubject(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/₹\s*/g, 'Rs. ')
    .replace(/[—–]/g, '-')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatCurrencyForEmailSubject(
  amount: number,
  currency: CurrencyCode
): string {
  return sanitizeEmailSubject(formatCurrency(amount, currency));
}

export function incrementInvoiceNumber(current: string): string {
  const trimmed = current.trim();
  if (!trimmed) return 'INV-001';
  const match = trimmed.match(/^(.*?)(\d+)$/);
  if (!match) return `${trimmed}-2`;
  const [, prefix, digits] = match;
  const next = String(parseInt(digits, 10) + 1).padStart(digits.length, '0');
  return `${prefix}${next}`;
}

export function hasAnyBankDetails(bank: BankDetails): boolean {
  return Boolean(
    bank.bankName.trim() ||
      bank.accountNumber.trim() ||
      bank.accountHolder.trim() ||
      bank.upiOrHandle.trim() ||
      bank.qrCodeDataUrl.trim()
  );
}

export interface ValidationIssue {
  field: string;
  message: string;
}

export function validateInvoiceForDispatch(invoice: InvoiceData): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!invoice.invoiceNumber.trim()) {
    issues.push({ field: 'invoiceNumber', message: 'Add an invoice number before sending.' });
  }
  if (!invoice.sender.businessName.trim() && !invoice.bank.accountHolder.trim()) {
    issues.push({
      field: 'sender',
      message: 'Add your business/creator name or account holder name.',
    });
  }
  if (!invoice.client.name.trim() && !invoice.client.company.trim()) {
    issues.push({ field: 'client', message: 'Add a client or brand name.' });
  }
  if (!hasAnyBankDetails(invoice.bank) && !invoice.paymentLink?.trim()) {
    issues.push({
      field: 'bank',
      message: 'Add bank/payout details or an online payment link so your client knows how to pay.',
    });
  }
  const hasValidLine = invoice.items.some(
    (item) => item.description.trim().length > 0 && calculateLineAmount(item) > 0
  );
  if (!hasValidLine) {
    issues.push({
      field: 'items',
      message: 'Add at least one billable item with a description and amount.',
    });
  }
  return issues;
}

export function buildPdfFilename(invoiceNumber: string): string {
  const clean = invoiceNumber
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${clean || 'Invoice'}.pdf`;
}
