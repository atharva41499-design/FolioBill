import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { EMPTY_BANK_DETAILS, EMPTY_SENDER_PROFILE } from '../data/presets';
import type {
  BankDetails,
  InvoiceData,
  InvoiceStatus,
  LineItem,
  SenderProfile,
  ThemeMode,
} from '../types/invoice';
import { normalizeHexColor } from '../utils/colorPalette';
import { calculateInvoiceTotals } from '../utils/invoiceMath';
import { OperationType, db, handleFirestoreError } from './firebase';

function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function clamp(value: unknown, maxLength: number): string {
  return String(value ?? '').slice(0, maxLength);
}

function clampNumber(value: unknown, min = 0, max = 1_000_000_000): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

function sanitizeBank(bank: BankDetails) {
  const rawQr = String(bank.qrCodeDataUrl ?? '');
  return {
    accountHolder: clamp(bank.accountHolder, 160),
    bankName: clamp(bank.bankName, 160),
    accountNumber: clamp(bank.accountNumber, 80),
    routingCode: clamp(bank.routingCode, 64),
    accountType: clamp(bank.accountType, 64),
    upiOrHandle: clamp(bank.upiOrHandle, 160),
    bankBranchOrAddress: clamp(bank.bankBranchOrAddress, 240),
    qrMode:
      bank.qrMode === 'upload' || bank.qrMode === 'none' ? bank.qrMode : 'auto',
    qrCodeDataUrl: rawQr.length <= 160_000 ? rawQr : '',
  };
}

function sanitizeSender(sender: SenderProfile) {
  const rawLogo = String(sender.logoDataUrl ?? '');
  return {
    businessName: clamp(sender.businessName, 160),
    tagline: clamp(sender.tagline, 200),
    email: clamp(sender.email, 200),
    phone: clamp(sender.phone, 64),
    address: clamp(sender.address, 300),
    taxId: clamp(sender.taxId, 80),
    websiteOrSocial: clamp(sender.websiteOrSocial, 160),
    logoDataUrl: rawLogo.length <= 160_000 ? rawLogo : '',
  };
}

function sanitizeClient(client: InvoiceData['client']) {
  return {
    name: clamp(client.name, 160),
    company: clamp(client.company, 160),
    email: clamp(client.email, 200),
    phone: clamp(client.phone, 64),
    address: clamp(client.address, 300),
  };
}

export interface UserSettingsPayload {
  defaultCountryCode: string;
  themePreference: ThemeMode;
  bank: BankDetails;
  sender: SenderProfile;
}

export async function upsertUserAccount(user: User): Promise<void> {
  const uid = sanitizeId(user.uid, 'user');
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    const email = clamp(user.email || '', 200);
    const displayName = clamp(user.displayName || user.email || 'Creator', 120);

    if (snap.exists()) {
      await updateDoc(ref, {
        email,
        displayName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        email,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserSettings(uid: string): Promise<UserSettingsPayload | null> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}/private/settings`;
  const ref = doc(db, 'users', safeUid, 'private', 'settings');

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      defaultCountryCode: clamp(data.defaultCountryCode || '1', 8) || '1',
      themePreference: data.themePreference === 'dark' ? 'dark' : 'light',
      bank: { ...EMPTY_BANK_DETAILS, ...(data.bank || {}) },
      sender: { ...EMPTY_SENDER_PROFILE, ...(data.sender || {}) },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserSettings(
  uid: string,
  settings: UserSettingsPayload
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}/private/settings`;
  const ref = doc(db, 'users', safeUid, 'private', 'settings');

  const payload = {
    defaultCountryCode: clamp(settings.defaultCountryCode || '1', 8) || '1',
    themePreference: settings.themePreference === 'dark' ? 'dark' : 'light',
    bank: sanitizeBank(settings.bank),
    sender: sanitizeSender(settings.sender),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ownerId: safeUid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function subscribeUserInvoices(
  uid: string,
  onInvoices: (invoices: InvoiceData[]) => void,
  onError: (error: Error) => void
): () => void {
  const safeUid = sanitizeId(uid, 'user');
  const colPath = `users/${safeUid}/invoices`;
  const q = query(collection(db, 'users', safeUid, 'invoices'), where('ownerId', '==', safeUid));

  return onSnapshot(
    q,
    async (snapshot) => {
      try {
        const invoices = await Promise.all(
          snapshot.docs.map(async (invDoc) => {
            const data = invDoc.data();
            const itemsPath = `users/${safeUid}/invoices/${invDoc.id}/items`;
            let items: LineItem[] = [];

            try {
              const itemSnap = await getDocs(
                query(collection(db, itemsPath), where('ownerId', '==', safeUid))
              );
              items = itemSnap.docs
                .map((d) => {
                  const idata = d.data();
                  return {
                    sortOrder: typeof idata.sortOrder === 'number' ? idata.sortOrder : 0,
                    item: {
                      id: d.id,
                      description: String(idata.description || ''),
                      details: String(idata.details || ''),
                      quantity: Number(idata.quantity ?? 1),
                      rate: Number(idata.rate ?? 0),
                    } as LineItem,
                  };
                })
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((entry) => entry.item);
            } catch (itemError) {
              handleFirestoreError(itemError, OperationType.LIST, itemsPath);
            }

            if (items.length === 0) {
              items = [
                {
                  id: 'item_1',
                  description: '',
                  details: '',
                  quantity: 1,
                  rate: 0,
                },
              ];
            }

            const record: InvoiceData = {
              id: invDoc.id,
              invoiceNumber: String(data.invoiceNumber || 'INV-001'),
              issueDate: String(data.issueDate || ''),
              dueDate: String(data.dueDate || ''),
              currency: data.currency || 'USD',
              projectTitle: String(data.projectTitle || ''),
              sender: { ...EMPTY_SENDER_PROFILE, ...(data.sender || {}) },
              client: {
                name: String(data.client?.name || ''),
                company: String(data.client?.company || ''),
                email: String(data.client?.email || ''),
                phone: String(data.client?.phone || ''),
                address: String(data.client?.address || ''),
              },
              bank: { ...EMPTY_BANK_DETAILS, ...(data.bank || {}) },
              items,
              discountType: data.discountType === 'fixed' ? 'fixed' : 'percent',
              discountValue: Number(data.discountValue ?? 0),
              taxRate: Number(data.taxRate ?? 0),
              taxMode: data.taxMode === 'gst' ? 'gst' : 'simple',
              gstRegime: data.gstRegime === 'igst' ? 'igst' : 'cgst_sgst',
              tdsEnabled: Boolean(data.tdsEnabled),
              tdsRate: Number(data.tdsRate ?? 10),
              notes: String(data.notes || ''),
              paymentTerms: String(data.paymentTerms || ''),
              templateId: data.templateId || 'editorial',
              accentColor: data.accentColor || 'cobalt',
              customAccentHex: normalizeHexColor(data.customAccentHex, '#1D4ED8'),
              surfaceTone: data.surfaceTone === 'dark' ? 'dark' : 'light',
              status:
                data.status === 'paid' || data.status === 'sent' ? data.status : 'draft',
              exportedAt: String(data.exportedAt || ''),
              paidAt: String(data.paidAt || ''),
              updatedAt: timestampToIso(data.updatedAt),
            };
            return record;
          })
        );

        invoices.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        onInvoices(invoices);
      } catch (err) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveInvoiceToFirestore(
  uid: string,
  invoice: InvoiceData
): Promise<{ skippedPaidLock?: boolean; normalizedId: string }> {
  const safeUid = sanitizeId(uid, 'user');
  const invoiceId = sanitizeId(invoice.id, 'inv');
  const invoicePath = `users/${safeUid}/invoices/${invoiceId}`;
  const invoiceRef = doc(db, 'users', safeUid, 'invoices', invoiceId);
  const itemsColRef = collection(db, 'users', safeUid, 'invoices', invoiceId, 'items');

  const trimmedItems = invoice.items.slice(0, 200);
  const totals = calculateInvoiceTotals(
    trimmedItems,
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

  const mutableFields = {
    invoiceNumber: clamp(invoice.invoiceNumber, 64),
    issueDate: clamp(invoice.issueDate, 32),
    dueDate: clamp(invoice.dueDate, 32),
    currency: invoice.currency,
    projectTitle: clamp(invoice.projectTitle, 200),
    sender: sanitizeSender(invoice.sender),
    client: sanitizeClient(invoice.client),
    bank: sanitizeBank(invoice.bank),
    discountType: invoice.discountType === 'fixed' ? 'fixed' : 'percent',
    discountValue: clampNumber(invoice.discountValue, 0),
    taxRate: clampNumber(invoice.taxRate, 0, 100),
    taxMode: invoice.taxMode === 'gst' ? 'gst' : 'simple',
    gstRegime: invoice.gstRegime === 'igst' ? 'igst' : 'cgst_sgst',
    tdsEnabled: Boolean(invoice.tdsEnabled),
    tdsRate: clampNumber(invoice.tdsRate, 0, 100),
    cachedSubtotal: clampNumber(totals.subtotal, 0),
    cachedTotal: clampNumber(totals.total, 0),
    cachedNetPayable: clampNumber(totals.netPayable, 0),
    itemCount: trimmedItems.length,
    notes: clamp(invoice.notes, 2000),
    paymentTerms: clamp(invoice.paymentTerms, 400),
    templateId: invoice.templateId,
    accentColor: invoice.accentColor,
    customAccentHex: normalizeHexColor(invoice.customAccentHex, '#1D4ED8'),
    surfaceTone: invoice.surfaceTone === 'dark' ? 'dark' : 'light',
    status: invoice.status,
    exportedAt: clamp(invoice.exportedAt || '', 64),
    paidAt: clamp(invoice.paidAt || '', 64),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(invoiceRef);
    const batch = writeBatch(db);

    if (existingSnap.exists()) {
      if (existingSnap.data().status === 'paid') {
        return { skippedPaidLock: true, normalizedId: invoiceId };
      }

      batch.update(invoiceRef, mutableFields);

      const existingItemsSnap = await getDocs(
        query(itemsColRef, where('ownerId', '==', safeUid))
      );
      const existingIds = new Set(existingItemsSnap.docs.map((d) => d.id));
      const seenItemIds = new Set<string>();

      trimmedItems.forEach((item, index) => {
        const itemId = sanitizeId(item.id, `item_${index + 1}`);
        seenItemIds.add(itemId);
        const itemRef = doc(db, 'users', safeUid, 'invoices', invoiceId, 'items', itemId);

        if (existingIds.has(itemId)) {
          batch.update(itemRef, {
            sortOrder: index,
            description: clamp(item.description, 300),
            details: clamp(item.details, 600),
            quantity: clampNumber(item.quantity, 0),
            rate: clampNumber(item.rate, 0),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(itemRef, {
            id: itemId,
            ownerId: safeUid,
            invoiceId,
            sortOrder: index,
            description: clamp(item.description, 300),
            details: clamp(item.details, 600),
            quantity: clampNumber(item.quantity, 0),
            rate: clampNumber(item.rate, 0),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });

      existingItemsSnap.docs.forEach((oldDoc) => {
        if (!seenItemIds.has(oldDoc.id)) {
          batch.delete(oldDoc.ref);
        }
      });
    } else {
      batch.set(invoiceRef, {
        id: invoiceId,
        ownerId: safeUid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });

      trimmedItems.forEach((item, index) => {
        const itemId = sanitizeId(item.id, `item_${index + 1}`);
        const itemRef = doc(db, 'users', safeUid, 'invoices', invoiceId, 'items', itemId);
        batch.set(itemRef, {
          id: itemId,
          ownerId: safeUid,
          invoiceId,
          sortOrder: index,
          description: clamp(item.description, 300),
          details: clamp(item.details, 600),
          quantity: clampNumber(item.quantity, 0),
          rate: clampNumber(item.rate, 0),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    await batch.commit();
    return { normalizedId: invoiceId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, invoicePath);
  }
}

export async function tagInvoiceStatusInFirestore(
  uid: string,
  invoiceId: string,
  status: InvoiceStatus
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeInvoiceId = sanitizeId(invoiceId, 'inv');
  const path = `users/${safeUid}/invoices/${safeInvoiceId}`;
  const ref = doc(db, 'users', safeUid, 'invoices', safeInvoiceId);

  try {
    await updateDoc(ref, {
      status,
      paidAt: status === 'paid' ? new Date().toISOString() : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInvoiceFromFirestore(
  uid: string,
  invoiceId: string
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeInvoiceId = sanitizeId(invoiceId, 'inv');
  const path = `users/${safeUid}/invoices/${safeInvoiceId}`;
  const invoiceRef = doc(db, 'users', safeUid, 'invoices', safeInvoiceId);
  const itemsColRef = collection(db, 'users', safeUid, 'invoices', safeInvoiceId, 'items');

  try {
    const itemsSnap = await getDocs(
      query(itemsColRef, where('ownerId', '==', safeUid))
    );
    const batch = writeBatch(db);
    itemsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(invoiceRef);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
