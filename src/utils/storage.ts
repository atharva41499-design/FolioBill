import type { BankDetails, InvoiceData, SenderProfile, ThemeMode } from '../types/invoice';
import { EMPTY_BANK_DETAILS, EMPTY_SENDER_PROFILE } from '../data/presets';

const STORAGE_KEYS = {
  bank: 'foliobill.bankDetails.v1',
  sender: 'foliobill.senderProfile.v1',
  draft: 'foliobill.currentDraft.v1',
  savedInvoices: 'foliobill.savedInvoices.v1',
  countryCode: 'foliobill.defaultCountryCode.v1',
  theme: 'foliobill.themeMode.v1',
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota / private mode storage errors gracefully
  }
}

export function normalizeLoadedInvoice(raw: Partial<InvoiceData>): InvoiceData {
  return {
    id: raw.id || `inv_${Date.now()}`,
    invoiceNumber: raw.invoiceNumber ?? 'INV-001',
    issueDate: raw.issueDate ?? '',
    dueDate: raw.dueDate ?? '',
    currency: raw.currency ?? 'USD',
    projectTitle: raw.projectTitle ?? '',
    sender: { ...EMPTY_SENDER_PROFILE, ...(raw.sender || {}) },
    client: {
      name: raw.client?.name ?? '',
      company: raw.client?.company ?? '',
      email: raw.client?.email ?? '',
      phone: raw.client?.phone ?? '',
      address: raw.client?.address ?? '',
    },
    bank: { ...EMPTY_BANK_DETAILS, ...(raw.bank || {}) },
    items: Array.isArray(raw.items) && raw.items.length > 0
      ? raw.items
      : [{ id: 'item_1', description: '', details: '', quantity: 1, rate: 0 }],
    discountType: raw.discountType ?? 'percent',
    discountValue: typeof raw.discountValue === 'number' ? raw.discountValue : 0,
    taxRate: typeof raw.taxRate === 'number' ? raw.taxRate : 0,
    taxMode: raw.taxMode === 'gst' ? 'gst' : 'simple',
    gstRegime: raw.gstRegime === 'igst' ? 'igst' : 'cgst_sgst',
    tdsEnabled: Boolean(raw.tdsEnabled),
    tdsRate: typeof raw.tdsRate === 'number' ? raw.tdsRate : 10,
    notes: raw.notes ?? '',
    paymentTerms: raw.paymentTerms ?? '',
    templateId: raw.templateId ?? 'editorial',
    accentColor: raw.accentColor ?? 'cobalt',
    customAccentHex: raw.customAccentHex ?? '#1D4ED8',
    surfaceTone: raw.surfaceTone ?? 'light',
    status: raw.status ?? 'draft',
    exportedAt: raw.exportedAt ?? '',
    paidAt: raw.paidAt ?? '',
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
  };
}

export function loadSavedBankDetails(): BankDetails {
  const data = safeReadJson<Partial<BankDetails>>(STORAGE_KEYS.bank, {});
  return { ...EMPTY_BANK_DETAILS, ...data };
}

export function saveBankDetails(bank: BankDetails): void {
  safeWriteJson(STORAGE_KEYS.bank, bank);
}

export function loadSavedSenderProfile(): SenderProfile {
  const data = safeReadJson<Partial<SenderProfile>>(STORAGE_KEYS.sender, {});
  return { ...EMPTY_SENDER_PROFILE, ...data };
}

export function saveSenderProfile(sender: SenderProfile): void {
  safeWriteJson(STORAGE_KEYS.sender, sender);
}

export function loadDraftInvoice(): InvoiceData | null {
  const raw = safeReadJson<Partial<InvoiceData> | null>(STORAGE_KEYS.draft, null);
  return raw ? normalizeLoadedInvoice(raw) : null;
}

export function saveDraftInvoice(invoice: InvoiceData): void {
  safeWriteJson(STORAGE_KEYS.draft, invoice);
}

export function loadSavedInvoices(): InvoiceData[] {
  const list = safeReadJson<Partial<InvoiceData>[]>(STORAGE_KEYS.savedInvoices, []);
  return Array.isArray(list) ? list.map(normalizeLoadedInvoice) : [];
}

export function saveInvoicesList(invoices: InvoiceData[]): void {
  safeWriteJson(STORAGE_KEYS.savedInvoices, invoices);
}

export function loadDefaultCountryCode(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.countryCode) || '1';
  } catch {
    return '1';
  }
}

export function saveDefaultCountryCode(code: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.countryCode, code);
  } catch {
    // ignore
  }
}

export function loadThemeMode(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEYS.theme);
    if (stored === 'dark' || stored === 'light') return stored;
    return 'light';
  } catch {
    return 'light';
  }
}

export function saveThemeMode(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch {
    // ignore
  }
}
