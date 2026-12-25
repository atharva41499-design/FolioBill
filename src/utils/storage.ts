import { EMPTY_BANK_DETAILS, EMPTY_SENDER_PROFILE } from '../data/presets';
import type {
  AutomationConfig,
  BankDetails,
  DispatchLogEntry,
  InvoiceData,
  SavedPayoutProfile,
  SenderProfile,
  ThemeMode,
} from '../types/invoice';
import { DEFAULT_AUTOMATION_CONFIG } from './automation';
import { hasAnyBankDetails } from './invoiceMath';
import { sanitizePaymentLinkUrl } from './payments';

export type StorageScope = { kind: 'guest' } | { kind: 'user'; uid: string };

const LEGACY_KEYS = [
  'foliobill.bankDetails.v1',
  'foliobill.senderProfile.v1',
  'foliobill.currentDraft.v1',
  'foliobill.savedInvoices.v1',
  'foliobill.defaultCountryCode.v1',
  'foliobill.themeMode.v1',
];

const GUEST_KEYS = {
  bank: 'settled.guest.bank.v1',
  sender: 'settled.guest.sender.v1',
  draft: 'settled.guest.draft.v1',
  savedInvoices: 'settled.guest.savedInvoices.v1',
  countryCode: 'settled.guest.countryCode.v1',
  theme: 'settled.guest.theme.v1',
  automation: 'settled.guest.automation.v1',
  dispatches: 'settled.guest.dispatches.v1',
  payoutProfiles: 'settled.guest.payoutProfiles.v1',
};

function userDraftKey(uid: string): string {
  return `settled.user.${uid}.draft.v1`;
}

function safeReadJson<T>(
  storage: Storage | undefined,
  key: string,
  fallback: T
): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(
  storage: Storage | undefined,
  key: string,
  value: T
): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota / private mode storage errors gracefully
  }
}

function safeRemoveKey(storage: Storage | undefined, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // ignore
  }
}

function getLocalStorage(): Storage | undefined {
  return typeof window !== 'undefined' ? window.localStorage : undefined;
}

function getSessionStorage(): Storage | undefined {
  return typeof window !== 'undefined' ? window.sessionStorage : undefined;
}

/**
 * Clears unscoped legacy global keys and any previously persisted user drafts
 * from persistent localStorage so sensitive bank info or stale drafts never remain.
 */
export function purgeLegacyGlobalStorage(): void {
  const ls = getLocalStorage();
  const ss = getSessionStorage();
  for (const key of LEGACY_KEYS) {
    safeRemoveKey(ls, key);
    safeRemoveKey(ss, key);
  }
  if (ls) {
    try {
      const keysToDelete: string[] = [];
      for (let i = 0; i < ls.length; i += 1) {
        const key = ls.key(i);
        if (key && key.startsWith('settled.user.')) {
          keysToDelete.push(key);
        }
      }
      keysToDelete.forEach((key) => safeRemoveKey(ls, key));
    } catch {
      // ignore
    }
  }
}

export function purgeAllUserDraftStorage(): void {
  const ls = getLocalStorage();
  const ss = getSessionStorage();
  for (const storage of [ls, ss]) {
    if (!storage) continue;
    try {
      const keysToDelete: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith('settled.user.')) {
          keysToDelete.push(key);
        }
      }
      keysToDelete.forEach((key) => safeRemoveKey(storage, key));
    } catch {
      // ignore
    }
  }
}

export function isSampleInvoiceId(id: string | undefined | null): boolean {
  return typeof id === 'string' && id.startsWith('inv_sample_');
}

export function hasMeaningfulDraftContent(invoice: InvoiceData): boolean {
  if (isSampleInvoiceId(invoice.id)) return false;
  const hasSender = Boolean(
    invoice.sender.businessName.trim() ||
      invoice.sender.tagline.trim() ||
      invoice.sender.email.trim() ||
      invoice.sender.phone.trim() ||
      invoice.sender.address.trim() ||
      invoice.sender.taxId.trim() ||
      invoice.sender.websiteOrSocial.trim() ||
      invoice.sender.logoDataUrl
  );
  const hasClient = Boolean(
    invoice.client.name.trim() ||
      invoice.client.company.trim() ||
      invoice.client.email.trim() ||
      invoice.client.phone.trim() ||
      invoice.client.address.trim()
  );
  const hasItems = invoice.items.some((item) =>
    Boolean(item.description.trim() || item.details.trim() || item.rate > 0)
  );
  return Boolean(
    hasAnyBankDetails(invoice.bank) ||
      hasSender ||
      hasClient ||
      hasItems ||
      invoice.projectTitle.trim() ||
      invoice.notes.trim() ||
      invoice.paymentTerms.trim() ||
      invoice.discountValue > 0 ||
      invoice.taxRate > 0 ||
      invoice.tdsEnabled
  );
}

export function buildCanonicalDraftSnapshot(invoice: InvoiceData): string {
  const { updatedAt: _updatedAt, exportedAt: _exportedAt, ...rest } = invoice;
  void _updatedAt;
  void _exportedAt;
  return JSON.stringify(rest);
}

export function areInvoicesDraftEquivalent(
  a: InvoiceData,
  b: InvoiceData
): boolean {
  return buildCanonicalDraftSnapshot(a) === buildCanonicalDraftSnapshot(b);
}

export function isInvoiceDirtyComparedToSaved(
  invoice: InvoiceData,
  savedInvoices: InvoiceData[],
  baseline?: InvoiceData | null
): boolean {
  if (isSampleInvoiceId(invoice.id)) {
    return baseline ? !areInvoicesDraftEquivalent(invoice, baseline) : false;
  }
  const savedMatch = savedInvoices.find((item) => item.id === invoice.id);
  if (savedMatch) {
    if (baseline && areInvoicesDraftEquivalent(invoice, baseline)) {
      return false;
    }
    return !areInvoicesDraftEquivalent(invoice, savedMatch);
  }
  if (baseline && areInvoicesDraftEquivalent(invoice, baseline)) {
    return false;
  }
  return hasMeaningfulDraftContent(invoice);
}

const VALID_CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'SGD'] as const;
const VALID_TEMPLATES = [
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
] as const;
const VALID_ACCENT_COLORS = [
  'slate',
  'cobalt',
  'emerald',
  'clay',
  'plum',
  'rose',
  'amber',
  'custom',
] as const;
const VALID_STATUSES = ['draft', 'sent', 'paid'] as const;

function pickValid<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function normalizeLoadedInvoice(raw: Partial<InvoiceData>): InvoiceData {
  const bankMerged = { ...EMPTY_BANK_DETAILS, ...(raw.bank || {}) };
  const normalizedBank: BankDetails = {
    ...bankMerged,
    qrMode:
      bankMerged.qrMode === 'upload' ||
      bankMerged.qrMode === 'none' ||
      bankMerged.qrMode === 'payment-link'
        ? bankMerged.qrMode
        : 'auto',
    qrCodeDataUrl: typeof bankMerged.qrCodeDataUrl === 'string' ? bankMerged.qrCodeDataUrl : '',
  };

  return {
    id: raw.id || `inv_${Date.now()}`,
    invoiceNumber: raw.invoiceNumber ?? 'INV-001',
    issueDate: raw.issueDate ?? '',
    dueDate: raw.dueDate ?? '',
    currency: pickValid(raw.currency, VALID_CURRENCIES, 'USD'),
    projectTitle: raw.projectTitle ?? '',
    sender: { ...EMPTY_SENDER_PROFILE, ...(raw.sender || {}) },
    client: {
      name: raw.client?.name ?? '',
      company: raw.client?.company ?? '',
      email: raw.client?.email ?? '',
      phone: raw.client?.phone ?? '',
      address: raw.client?.address ?? '',
    },
    bank: normalizedBank,
    items:
      Array.isArray(raw.items) && raw.items.length > 0
        ? raw.items
        : [{ id: 'item_1', description: '', details: '', quantity: 1, rate: 0 }],
    discountType: raw.discountType === 'fixed' ? 'fixed' : 'percent',
    discountValue: typeof raw.discountValue === 'number' && Number.isFinite(raw.discountValue) ? raw.discountValue : 0,
    taxRate: typeof raw.taxRate === 'number' && Number.isFinite(raw.taxRate) ? raw.taxRate : 0,
    taxMode: raw.taxMode === 'gst' ? 'gst' : 'simple',
    gstRegime: raw.gstRegime === 'igst' ? 'igst' : 'cgst_sgst',
    tdsEnabled: Boolean(raw.tdsEnabled),
    tdsRate: typeof raw.tdsRate === 'number' && Number.isFinite(raw.tdsRate) ? raw.tdsRate : 10,
    notes: raw.notes ?? '',
    paymentTerms: raw.paymentTerms ?? '',
    paymentLink: sanitizePaymentLinkUrl(raw.paymentLink),
    payments: Array.isArray(raw.payments) ? raw.payments : [],
    templateId: pickValid(raw.templateId, VALID_TEMPLATES, 'editorial'),
    accentColor: pickValid(raw.accentColor, VALID_ACCENT_COLORS, 'cobalt'),
    customAccentHex:
      typeof raw.customAccentHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.customAccentHex.trim())
        ? raw.customAccentHex.trim().toUpperCase()
        : '#1D4ED8',
    surfaceTone: raw.surfaceTone === 'dark' ? 'dark' : 'light',
    fontStyle: pickValid(raw.fontStyle, ['serif', 'sans', 'mono'] as const, 'sans'),
    sheetDensity: pickValid(raw.sheetDensity, ['airy', 'balanced', 'compact'] as const, 'balanced'),
    cornerStyle: pickValid(raw.cornerStyle, ['sharp', 'rounded'] as const, 'rounded'),
    showAccentBar: raw.showAccentBar !== false,
    status: pickValid(raw.status, VALID_STATUSES, 'draft'),
    exportedAt: raw.exportedAt ?? '',
    paidAt: raw.paidAt ?? '',
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
  };
}

export function loadGuestBankDetails(): BankDetails {
  const data = safeReadJson<Partial<BankDetails>>(
    getLocalStorage(),
    GUEST_KEYS.bank,
    {}
  );
  return { ...EMPTY_BANK_DETAILS, ...data };
}

export function saveGuestBankDetails(bank: BankDetails): void {
  safeWriteJson(getLocalStorage(), GUEST_KEYS.bank, bank);
}

export function loadGuestSenderProfile(): SenderProfile {
  const data = safeReadJson<Partial<SenderProfile>>(
    getLocalStorage(),
    GUEST_KEYS.sender,
    {}
  );
  return { ...EMPTY_SENDER_PROFILE, ...data };
}

export function saveGuestSenderProfile(sender: SenderProfile): void {
  safeWriteJson(getLocalStorage(), GUEST_KEYS.sender, sender);
}

export function loadGuestPayoutProfiles(): SavedPayoutProfile[] {
  const raw = safeReadJson<Partial<SavedPayoutProfile>[]>(
    getLocalStorage(),
    GUEST_KEYS.payoutProfiles,
    []
  );
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object' && typeof item.id === 'string')
    .map((item) => ({
      id: String(item.id),
      label: typeof item.label === 'string' && item.label.trim() ? item.label.trim().slice(0, 80) : 'Saved Account',
      isDefault: Boolean(item.isDefault),
      bank: { ...EMPTY_BANK_DETAILS, ...(item.bank || {}) },
      sender: { ...EMPTY_SENDER_PROFILE, ...(item.sender || {}) },
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
    }));
}

export function saveGuestPayoutProfiles(profiles: SavedPayoutProfile[]): void {
  safeWriteJson(getLocalStorage(), GUEST_KEYS.payoutProfiles, profiles);
}

export function loadGuestSavedInvoices(): InvoiceData[] {
  const list = safeReadJson<Partial<InvoiceData>[]>(
    getLocalStorage(),
    GUEST_KEYS.savedInvoices,
    []
  );
  if (!Array.isArray(list)) return [];
  return list
    .map(normalizeLoadedInvoice)
    .filter((inv) => !isSampleInvoiceId(inv.id));
}

export function saveGuestInvoicesList(invoices: InvoiceData[]): void {
  safeWriteJson(getLocalStorage(), GUEST_KEYS.savedInvoices, invoices);
}

/**
 * Loads the active builder draft for the given scope from sessionStorage.
 * - Guest scope keeps tab drafts in sessionStorage so new runs always start fresh.
 * - User scope uses per-UID sessionStorage with sensitive bank fields stripped
 *   (bank defaults are hydrated strictly from owner-gated Firestore).
 */
export function loadScopedDraft(scope: StorageScope): InvoiceData | null {
  const raw =
    scope.kind === 'guest'
      ? safeReadJson<Partial<InvoiceData> | null>(
          getSessionStorage(),
          GUEST_KEYS.draft,
          null
        )
      : safeReadJson<Partial<InvoiceData> | null>(
          getSessionStorage(),
          userDraftKey(scope.uid),
          null
        );
  if (!raw || isSampleInvoiceId(raw.id)) return null;
  const normalized = normalizeLoadedInvoice(raw);
  if (scope.kind === 'user') {
    normalized.bank = { ...EMPTY_BANK_DETAILS };
  }
  return normalized;
}

export function saveScopedDraft(
  scope: StorageScope,
  invoice: InvoiceData
): void {
  if (!hasMeaningfulDraftContent(invoice)) return;
  if (scope.kind === 'guest') {
    safeWriteJson(getSessionStorage(), GUEST_KEYS.draft, invoice);
  } else {
    // Strip sensitive bank details before writing any authenticated draft to browser storage
    const sanitizedForSession: InvoiceData = {
      ...invoice,
      bank: { ...EMPTY_BANK_DETAILS },
    };
    safeWriteJson(getSessionStorage(), userDraftKey(scope.uid), sanitizedForSession);
  }
}

export function clearScopedDraft(scope: StorageScope): void {
  if (scope.kind === 'guest') {
    safeRemoveKey(getSessionStorage(), GUEST_KEYS.draft);
  } else {
    safeRemoveKey(getSessionStorage(), userDraftKey(scope.uid));
    safeRemoveKey(getLocalStorage(), userDraftKey(scope.uid));
  }
}

export function loadGuestCountryCode(): string {
  const ls = getLocalStorage();
  if (!ls) return '1';
  try {
    return ls.getItem(GUEST_KEYS.countryCode) || '1';
  } catch {
    return '1';
  }
}

export function saveGuestCountryCode(code: string): void {
  const ls = getLocalStorage();
  if (!ls) return;
  try {
    ls.setItem(GUEST_KEYS.countryCode, code);
  } catch {
    // ignore
  }
}

export function loadGuestThemeMode(): ThemeMode {
  const ls = getLocalStorage();
  if (!ls) return 'light';
  try {
    const stored = ls.getItem(GUEST_KEYS.theme);
    return stored === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveGuestThemeMode(theme: ThemeMode): void {
  const ls = getLocalStorage();
  if (!ls) return;
  try {
    ls.setItem(GUEST_KEYS.theme, theme);
  } catch {
    // ignore
  }
}

const WELCOME_SEEN_KEY = 'settled.welcomeSeen.v1';

export function hasSeenWelcome(): boolean {
  const ls = getLocalStorage();
  if (!ls) return false;
  try {
    return ls.getItem(WELCOME_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markWelcomeSeen(): void {
  const ls = getLocalStorage();
  if (!ls) return;
  try {
    ls.setItem(WELCOME_SEEN_KEY, '1');
  } catch {
    // ignore
  }
}

export function mergeGuestInvoicesWithRemote(
  localInvoices: InvoiceData[],
  remoteInvoices: InvoiceData[]
): { toUpload: InvoiceData[]; merged: InvoiceData[] } {
  const remoteIds = new Set(remoteInvoices.map((inv) => inv.id));
  const toUpload = localInvoices.filter(
    (inv) => !isSampleInvoiceId(inv.id) && !remoteIds.has(inv.id)
  );
  const merged = [...toUpload, ...remoteInvoices].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  return { toUpload, merged };
}

function deviceInvoicesKey(uid: string): string {
  return `settled.deviceSaved.${uid}.invoices.v1`;
}

function deviceUnsyncedKey(uid: string): string {
  return `settled.deviceSaved.${uid}.unsynced.v1`;
}

export function loadDeviceSavedInvoicesForUser(uid: string): InvoiceData[] {
  const list = safeReadJson<Partial<InvoiceData>[]>(
    getLocalStorage(),
    deviceInvoicesKey(uid),
    []
  );
  if (!Array.isArray(list)) return [];
  return list
    .map(normalizeLoadedInvoice)
    .filter((inv) => !isSampleInvoiceId(inv.id));
}

export function saveDeviceSavedInvoicesForUser(
  uid: string,
  invoices: InvoiceData[]
): void {
  const filtered = invoices.filter((inv) => !isSampleInvoiceId(inv.id));
  safeWriteJson(getLocalStorage(), deviceInvoicesKey(uid), filtered);
}

export function loadUnsyncedInvoiceIds(uid: string): string[] {
  const ids = safeReadJson<string[]>(
    getLocalStorage(),
    deviceUnsyncedKey(uid),
    []
  );
  return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
}

export function saveUnsyncedInvoiceIds(uid: string, ids: string[]): void {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  safeWriteJson(getLocalStorage(), deviceUnsyncedKey(uid), unique);
}

/**
 * Merges remote Firestore invoices with locally cached / unsynced device invoices
 * so local saves are never lost if cloud sync fails or lags.
 */
export function mergeDeviceAndRemoteInvoices(
  deviceInvoices: InvoiceData[],
  remoteInvoices: InvoiceData[],
  unsyncedIds: string[]
): InvoiceData[] {
  const unsyncedSet = new Set(unsyncedIds);
  const byId = new Map<string, InvoiceData>();

  for (const inv of remoteInvoices) {
    byId.set(inv.id, inv);
  }
  for (const localInv of deviceInvoices) {
    if (isSampleInvoiceId(localInv.id)) continue;
    const remoteInv = byId.get(localInv.id);
    if (!remoteInv || unsyncedSet.has(localInv.id) || localInv.updatedAt > remoteInv.updatedAt) {
      byId.set(localInv.id, localInv);
    }
  }

  return Array.from(byId.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

export interface SettledBackupPayload {
  app: 'settled';
  version: 1;
  exportedAt: string;
  bank?: BankDetails;
  sender?: SenderProfile;
  invoices: InvoiceData[];
}

export function serializeInvoicesBackup(params: {
  invoices: InvoiceData[];
  bank?: BankDetails;
  sender?: SenderProfile;
}): string {
  const payload: SettledBackupPayload = {
    app: 'settled',
    version: 1,
    exportedAt: new Date().toISOString(),
    bank: params.bank,
    sender: params.sender,
    invoices: params.invoices.filter((inv) => !isSampleInvoiceId(inv.id)),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseInvoicesBackup(rawText: string): {
  invoices: InvoiceData[];
  bank?: BankDetails;
  sender?: SenderProfile;
} {
  const parsed = JSON.parse(rawText) as Partial<SettledBackupPayload> & {
    invoices?: Partial<InvoiceData>[];
  };
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.invoices)) {
    throw new Error('This file is not a valid Settled invoice backup.');
  }
  const invoices = parsed.invoices
    .map(normalizeLoadedInvoice)
    .filter((inv) => !isSampleInvoiceId(inv.id));

  return {
    invoices,
    bank: parsed.bank ? { ...EMPTY_BANK_DETAILS, ...parsed.bank } : undefined,
    sender: parsed.sender ? { ...EMPTY_SENDER_PROFILE, ...parsed.sender } : undefined,
  };
}

function userAutomationKey(uid: string): string {
  return `settled.deviceSaved.${uid}.automation.v1`;
}

function userDispatchesKey(uid: string): string {
  return `settled.deviceSaved.${uid}.dispatches.v1`;
}

export function normalizeAutomationConfig(
  raw?: Partial<AutomationConfig> | null
): AutomationConfig {
  const rawBeforeDays =
    typeof raw?.remindBeforeDueDays === 'number' && Number.isFinite(raw.remindBeforeDueDays)
      ? Math.max(0, Math.min(14, Math.round(raw.remindBeforeDueDays)))
      : DEFAULT_AUTOMATION_CONFIG.remindBeforeDueDays ?? 0;

  return {
    autoSendOnFinalize: Boolean(raw?.autoSendOnFinalize),
    enableScheduledReminders:
      raw?.enableScheduledReminders !== undefined
        ? Boolean(raw.enableScheduledReminders)
        : DEFAULT_AUTOMATION_CONFIG.enableScheduledReminders,
    remindBeforeDueDays: rawBeforeDays,
    remindOnDueDate:
      raw?.remindOnDueDate !== undefined
        ? Boolean(raw.remindOnDueDate)
        : DEFAULT_AUTOMATION_CONFIG.remindOnDueDate,
    remind3DaysOverdue:
      raw?.remind3DaysOverdue !== undefined
        ? Boolean(raw.remind3DaysOverdue)
        : DEFAULT_AUTOMATION_CONFIG.remind3DaysOverdue,
    remind7DaysOverdue:
      raw?.remind7DaysOverdue !== undefined
        ? Boolean(raw.remind7DaysOverdue)
        : DEFAULT_AUTOMATION_CONFIG.remind7DaysOverdue,
    remind14DaysOverdue:
      raw?.remind14DaysOverdue !== undefined
        ? Boolean(raw.remind14DaysOverdue)
        : Boolean(DEFAULT_AUTOMATION_CONFIG.remind14DaysOverdue),
    preferredEmailEngine:
      raw?.preferredEmailEngine === 'email-api' ? 'email-api' : 'gmail',
    preferredWhatsAppEngine:
      raw?.preferredWhatsAppEngine === 'manual' ? 'manual' : 'whatsapp-api',
    autoIncludePdf:
      raw?.autoIncludePdf !== undefined
        ? Boolean(raw.autoIncludePdf)
        : DEFAULT_AUTOMATION_CONFIG.autoIncludePdf,
    customFollowUpNote:
      typeof raw?.customFollowUpNote === 'string'
        ? raw.customFollowUpNote.slice(0, 500)
        : '',
    emailSubjectTemplate:
      typeof raw?.emailSubjectTemplate === 'string'
        ? raw.emailSubjectTemplate.slice(0, 240)
        : '',
    emailBodyTemplate:
      typeof raw?.emailBodyTemplate === 'string'
        ? raw.emailBodyTemplate.slice(0, 2000)
        : '',
    whatsappBodyTemplate:
      typeof raw?.whatsappBodyTemplate === 'string'
        ? raw.whatsappBodyTemplate.slice(0, 1000)
        : '',
  };
}

export function loadScopedAutomationConfig(scope: StorageScope): AutomationConfig {
  const key =
    scope.kind === 'guest'
      ? GUEST_KEYS.automation
      : userAutomationKey(scope.uid);
  const raw = safeReadJson<Partial<AutomationConfig> | null>(
    getLocalStorage(),
    key,
    null
  );
  return normalizeAutomationConfig(raw);
}

export function saveScopedAutomationConfig(
  scope: StorageScope,
  config: AutomationConfig
): void {
  const key =
    scope.kind === 'guest'
      ? GUEST_KEYS.automation
      : userAutomationKey(scope.uid);
  safeWriteJson(getLocalStorage(), key, normalizeAutomationConfig(config));
}

export function loadScopedDispatchLogs(scope: StorageScope): DispatchLogEntry[] {
  const key =
    scope.kind === 'guest'
      ? GUEST_KEYS.dispatches
      : userDispatchesKey(scope.uid);
  const list = safeReadJson<DispatchLogEntry[]>(getLocalStorage(), key, []);
  return Array.isArray(list) ? list.slice(0, 200) : [];
}

export function saveScopedDispatchLogs(
  scope: StorageScope,
  logs: DispatchLogEntry[]
): void {
  const key =
    scope.kind === 'guest'
      ? GUEST_KEYS.dispatches
      : userDispatchesKey(scope.uid);
  safeWriteJson(getLocalStorage(), key, logs.slice(0, 200));
}


