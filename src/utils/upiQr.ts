import QRCode from 'qrcode';
import type { CurrencyCode, InvoiceData } from '../types/invoice';

const qrDataUrlCache = new Map<string, string>();

/**
 * Extracts an NPCI UPI VPA (e.g., maya@okaxis, 9876543210@ybl) from text.
 * Rejects standard email addresses whose host part contains a dot (e.g., @gmail.com).
 */
export function extractUpiId(rawInput: string | undefined): string | null {
  if (!rawInput || !rawInput.trim()) return null;
  const tokens = rawInput.trim().split(/[\s,;()]+/);
  for (const token of tokens) {
    const clean = token.replace(/^upi:/i, '').trim();
    if (/^[a-zA-Z0-9._-]{2,80}@[a-zA-Z0-9]{2,32}$/.test(clean)) {
      return clean.toLowerCase();
    }
  }
  return null;
}

export interface UpiPaymentParams {
  upiId: string;
  payeeName: string;
  amount: number;
  currency: CurrencyCode;
  invoiceNumber: string;
}

export function buildUpiPaymentUri({
  upiId,
  payeeName,
  amount,
  currency,
  invoiceNumber,
}: UpiPaymentParams): string {
  const params = new URLSearchParams();
  params.set('pa', upiId);
  params.set('pn', (payeeName || 'Merchant').trim().slice(0, 60));
  if (currency === 'INR' && Number.isFinite(amount) && amount > 0) {
    params.set('am', amount.toFixed(2));
  }
  params.set('cu', 'INR');
  const note = invoiceNumber.trim()
    ? `Invoice ${invoiceNumber.trim()}`.slice(0, 50)
    : 'Invoice Payment';
  params.set('tn', note);

  return `upi://pay?${params.toString()}`;
}

export function resolveAutoUpiUri(
  invoice: Pick<InvoiceData, 'bank' | 'sender' | 'currency' | 'invoiceNumber'>,
  netPayable: number
): { upiId: string; uri: string } | null {
  if (invoice.bank.qrMode !== 'auto') return null;
  const upiId = extractUpiId(invoice.bank.upiOrHandle);
  if (!upiId) return null;
  const payeeName =
    invoice.bank.accountHolder.trim() ||
    invoice.sender.businessName.trim() ||
    'Merchant';
  const uri = buildUpiPaymentUri({
    upiId,
    payeeName,
    amount: netPayable,
    currency: invoice.currency,
    invoiceNumber: invoice.invoiceNumber,
  });
  return { upiId, uri };
}

export function getCachedQrDataUrl(upiUri: string): string | null {
  return qrDataUrlCache.get(upiUri) ?? null;
}

export async function generateUpiQrDataUrl(upiUri: string): Promise<string> {
  const cached = qrDataUrlCache.get(upiUri);
  if (cached) return cached;
  const dataUrl = await QRCode.toDataURL(upiUri, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
  qrDataUrlCache.set(upiUri, dataUrl);
  return dataUrl;
}

