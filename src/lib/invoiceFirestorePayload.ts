import { EMPTY_BANK_DETAILS, EMPTY_SENDER_PROFILE } from '../data/presets';
import type {
  AccentColorId,
  BankDetails,
  CornerStyle,
  CurrencyCode,
  InvoiceData,
  InvoiceFontStyle,
  InvoiceStatus,
  SenderProfile,
  SheetDensity,
  TemplateId,
} from '../types/invoice';
import { normalizeHexColor } from '../utils/colorPalette';
import { calculateInvoiceTotals } from '../utils/invoiceMath';
import { sanitizePaymentLinkUrl } from '../utils/payments';

export const VALID_CURRENCIES: readonly CurrencyCode[] = [
  'USD',
  'EUR',
  'GBP',
  'INR',
  'CAD',
  'AUD',
  'SGD',
];

export const VALID_TEMPLATES: readonly TemplateId[] = [
  'editorial',
  'minimal',
  'creator',
  'classic',
  'nocturne',
  'swiss',
  'pastel',
  'sidebar',
  'executive',
  'split-header',
  'ledger-pro',
  'atelier',
  'architect',
  'bold-poster',
  'receipt',
  'heritage',
  'cyber-neon',
  'brutalist',
  'y2k-chrome',
  'acid-zine',
  'candy-gradient',
  'retro-arcade',
  'hype-drop',
  'bubble-studio',
];

export const ALLOWED_INVOICE_DOC_KEYS = new Set<string>([
  'id',
  'ownerId',
  'invoiceNumber',
  'issueDate',
  'dueDate',
  'currency',
  'projectTitle',
  'sender',
  'client',
  'bank',
  'discountType',
  'discountValue',
  'taxRate',
  'taxMode',
  'gstRegime',
  'tdsEnabled',
  'tdsRate',
  'cachedSubtotal',
  'cachedTotal',
  'cachedNetPayable',
  'itemCount',
  'notes',
  'paymentTerms',
  'paymentLink',
  'templateId',
  'accentColor',
  'customAccentHex',
  'surfaceTone',
  'fontStyle',
  'sheetDensity',
  'cornerStyle',
  'showAccentBar',
  'status',
  'exportedAt',
  'paidAt',
  'createdAt',
  'updatedAt',
]);

export const REQUIRED_INVOICE_DOC_KEYS: readonly string[] = [
  'id',
  'ownerId',
  'invoiceNumber',
  'issueDate',
  'dueDate',
  'currency',
  'projectTitle',
  'sender',
  'client',
  'bank',
  'discountType',
  'discountValue',
  'taxRate',
  'taxMode',
  'gstRegime',
  'tdsEnabled',
  'tdsRate',
  'cachedSubtotal',
  'cachedTotal',
  'cachedNetPayable',
  'itemCount',
  'notes',
  'paymentTerms',
  'templateId',
  'accentColor',
  'customAccentHex',
  'surfaceTone',
  'status',
  'exportedAt',
  'paidAt',
  'createdAt',
  'updatedAt',
];

export const VALID_ACCENT_COLORS: readonly AccentColorId[] = [
  'slate',
  'cobalt',
  'emerald',
  'clay',
  'plum',
  'rose',
  'amber',
  'custom',
];

export const VALID_STATUSES: readonly InvoiceStatus[] = ['draft', 'sent', 'paid'];

export const VALID_FONT_STYLES: readonly InvoiceFontStyle[] = ['serif', 'sans', 'mono'];

export const VALID_SHEET_DENSITIES: readonly SheetDensity[] = [
  'airy',
  'balanced',
  'compact',
];

export const VALID_CORNER_STYLES: readonly CornerStyle[] = ['sharp', 'rounded'];

// Firestore caps document access lookups (exists/get/existsAfter/getAfter) at 20 per writeBatch.
// With up to 3 parent lookups per line item on create/update, 5 items per batch stays safely <= 15 lookups.
export const MAX_ITEM_OPS_PER_BATCH = 5;

export function sanitizeEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

export function clamp(value: unknown, maxBytes: number): string {
  const str = String(value ?? '');
  if (!utf8Encoder) return str.slice(0, maxBytes);
  if (str.length * 3 <= maxBytes) return str;
  if (utf8Encoder.encode(str).length <= maxBytes) return str;

  // Binary search / trim safely at code-point boundary so UTF-8 bytes <= maxBytes
  const chars = Array.from(str);
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = chars.slice(0, mid).join('');
    if (utf8Encoder.encode(candidate).length <= maxBytes) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return chars.slice(0, low).join('');
}

function utf8ByteLength(value: string): number {
  if (!utf8Encoder) return value.length;
  return utf8Encoder.encode(value).length;
}

export function clampNumber(value: unknown, min = 0, max = 1_000_000_000): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeBank(bank: Partial<BankDetails> | undefined) {
  const safe = { ...EMPTY_BANK_DETAILS, ...(bank || {}) };
  const rawQr = String(safe.qrCodeDataUrl ?? '');
  return {
    accountHolder: clamp(safe.accountHolder, 160),
    bankName: clamp(safe.bankName, 160),
    accountNumber: clamp(safe.accountNumber, 80),
    routingCode: clamp(safe.routingCode, 64),
    accountType: clamp(safe.accountType, 64),
    upiOrHandle: clamp(safe.upiOrHandle, 160),
    bankBranchOrAddress: clamp(safe.bankBranchOrAddress, 240),
    qrMode:
      safe.qrMode === 'upload' ||
      safe.qrMode === 'none' ||
      safe.qrMode === 'payment-link'
        ? safe.qrMode
        : ('auto' as const),
    qrCodeDataUrl:
      rawQr.length <= 160_000 && utf8ByteLength(rawQr) <= 160_000 ? rawQr : '',
  };
}

export function sanitizeSender(sender: Partial<SenderProfile> | undefined) {
  const safe = { ...EMPTY_SENDER_PROFILE, ...(sender || {}) };
  const rawLogo = String(safe.logoDataUrl ?? '');
  return {
    businessName: clamp(safe.businessName, 160),
    tagline: clamp(safe.tagline, 200),
    email: clamp(safe.email, 200),
    phone: clamp(safe.phone, 64),
    address: clamp(safe.address, 300),
    taxId: clamp(safe.taxId, 80),
    websiteOrSocial: clamp(safe.websiteOrSocial, 160),
    logoDataUrl:
      rawLogo.length <= 160_000 && utf8ByteLength(rawLogo) <= 160_000 ? rawLogo : '',
  };
}

export function sanitizeClient(client: Partial<InvoiceData['client']> | undefined) {
  const safe = client || {};
  return {
    name: clamp(safe.name, 160),
    company: clamp(safe.company, 160),
    email: clamp(safe.email, 200),
    phone: clamp(safe.phone, 64),
    address: clamp(safe.address, 300),
  };
}

export function buildSanitizedInvoicePayload(invoice: InvoiceData) {
  const rawItems = Array.isArray(invoice.items) ? invoice.items.slice(0, 200) : [];
  const discountType: 'percent' | 'fixed' =
    invoice.discountType === 'fixed' ? 'fixed' : 'percent';
  const discountValue = clampNumber(invoice.discountValue, 0);
  const taxRate = clampNumber(invoice.taxRate, 0, 100);
  const taxMode: 'simple' | 'gst' = invoice.taxMode === 'gst' ? 'gst' : 'simple';
  const gstRegime: 'cgst_sgst' | 'igst' =
    invoice.gstRegime === 'igst' ? 'igst' : 'cgst_sgst';
  const tdsEnabled = Boolean(invoice.tdsEnabled);
  const tdsRate = clampNumber(invoice.tdsRate, 0, 100);

  const usedItemIds = new Set<string>();
  const sanitizedItems = rawItems.map((item, index) => {
    const baseId = sanitizeId(item?.id || `item_${index + 1}`, `item_${index + 1}`);
    let itemId = baseId;
    if (usedItemIds.has(itemId)) {
      let suffix = 2;
      while (usedItemIds.has(`${baseId.slice(0, 118)}_${suffix}`)) {
        suffix += 1;
      }
      itemId = `${baseId.slice(0, 118)}_${suffix}`;
    }
    usedItemIds.add(itemId);

    return {
      itemId,
      sortOrder: index,
      description: clamp(item?.description, 300),
      details: clamp(item?.details, 600),
      quantity: clampNumber(item?.quantity, 0),
      rate: clampNumber(item?.rate, 0),
    };
  });

  const totals = calculateInvoiceTotals(
    sanitizedItems.map((it) => ({
      id: it.itemId,
      description: it.description,
      details: it.details,
      quantity: it.quantity,
      rate: it.rate,
    })),
    discountType,
    discountValue,
    taxRate,
    {
      taxMode,
      gstRegime,
      tdsEnabled,
      tdsRate,
    }
  );

  const mutableFieldsWithoutTimestamp = {
    invoiceNumber: clamp(invoice.invoiceNumber, 64),
    issueDate: clamp(invoice.issueDate, 32),
    dueDate: clamp(invoice.dueDate, 32),
    currency: sanitizeEnum(invoice.currency, VALID_CURRENCIES, 'USD'),
    projectTitle: clamp(invoice.projectTitle, 200),
    sender: sanitizeSender(invoice.sender),
    client: sanitizeClient(invoice.client),
    bank: sanitizeBank(invoice.bank),
    discountType,
    discountValue,
    taxRate,
    taxMode,
    gstRegime,
    tdsEnabled,
    tdsRate,
    cachedSubtotal: clampNumber(totals.subtotal, 0),
    cachedTotal: clampNumber(totals.total, 0),
    cachedNetPayable: clampNumber(totals.netPayable, 0),
    itemCount: sanitizedItems.length,
    notes: clamp(invoice.notes, 2000),
    paymentTerms: clamp(invoice.paymentTerms, 400),
    paymentLink: sanitizePaymentLinkUrl(invoice.paymentLink),
    templateId: sanitizeEnum(invoice.templateId, VALID_TEMPLATES, 'editorial'),
    accentColor: sanitizeEnum(invoice.accentColor, VALID_ACCENT_COLORS, 'cobalt'),
    customAccentHex: normalizeHexColor(invoice.customAccentHex, '#1D4ED8'),
    surfaceTone: (invoice.surfaceTone === 'dark' ? 'dark' : 'light') as 'light' | 'dark',
    fontStyle: sanitizeEnum(invoice.fontStyle, VALID_FONT_STYLES, 'sans'),
    sheetDensity: sanitizeEnum(invoice.sheetDensity, VALID_SHEET_DENSITIES, 'balanced'),
    cornerStyle: sanitizeEnum(invoice.cornerStyle, VALID_CORNER_STYLES, 'rounded'),
    showAccentBar: invoice.showAccentBar !== false,
    status: sanitizeEnum(invoice.status, VALID_STATUSES, 'draft'),
    exportedAt: clamp(invoice.exportedAt || '', 64),
    paidAt: clamp(invoice.paidAt || '', 64),
  };

  return {
    mutableFieldsWithoutTimestamp,
    sanitizedItems,
  };
}
