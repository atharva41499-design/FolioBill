import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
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
  AutomationConfig,
  BankDetails,
  DispatchChannel,
  DispatchLogEntry,
  InvoiceData,
  InvoiceStatus,
  LineItem,
  PaymentProvider,
  PaymentRecord,
  SavedPayoutProfile,
  SenderProfile,
  ThemeMode,
} from '../types/invoice';
import { normalizeAutomationConfig } from '../utils/storage';
import { normalizeHexColor } from '../utils/colorPalette';
import {
  OperationType,
  auth,
  configuredDatabaseId,
  db,
  handleFirestoreError,
} from './firebase';
import {
  ALLOWED_INVOICE_DOC_KEYS,
  MAX_ITEM_OPS_PER_BATCH,
  REQUIRED_INVOICE_DOC_KEYS,
  VALID_ACCENT_COLORS,
  VALID_CORNER_STYLES,
  VALID_CURRENCIES,
  VALID_FONT_STYLES,
  VALID_SHEET_DENSITIES,
  VALID_STATUSES,
  VALID_TEMPLATES,
  buildSanitizedInvoicePayload,
  clamp,
  sanitizeBank,
  sanitizeEnum,
  sanitizeId,
  sanitizeSender,
} from './invoiceFirestorePayload';

export { MAX_ITEM_OPS_PER_BATCH, buildSanitizedInvoicePayload, sanitizeId };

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
  let snapshotSeq = 0;

  return onSnapshot(
    q,
    async (snapshot) => {
      const seq = ++snapshotSeq;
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
              console.warn('Could not load line items for invoice', invDoc.id, itemError);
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

            let payments: PaymentRecord[] = [];
            try {
              const paySnap = await getDocs(
                query(
                  collection(db, `${invoicePathSafe(safeUid, invDoc.id)}/payments`),
                  where('ownerId', '==', safeUid)
                )
              );
              payments = paySnap.docs
                .map((d) => {
                  const pdata = d.data();
                  return {
                    id: d.id,
                    invoiceId: invDoc.id,
                    amount: Number(pdata.amount ?? 0),
                    currency: sanitizeEnum(pdata.currency, VALID_CURRENCIES, 'USD'),
                    method: sanitizeEnum(
                      pdata.method,
                      VALID_PAYMENT_METHODS,
                      'other'
                    ),
                    paidAtDate: String(pdata.paidAtDate || ''),
                    reference: String(pdata.reference || ''),
                    note: String(pdata.note || ''),
                    source: 'manual',
                    createdAtIso: String(pdata.createdAtIso || ''),
                  } satisfies PaymentRecord;
                })
                .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
            } catch {
              payments = [];
            }

            const record: InvoiceData = {
              id: invDoc.id,
              invoiceNumber: String(data.invoiceNumber || 'INV-001'),
              issueDate: String(data.issueDate || ''),
              dueDate: String(data.dueDate || ''),
              currency: sanitizeEnum(data.currency, VALID_CURRENCIES, 'USD'),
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
              paymentLink: String(data.paymentLink || ''),
              payments,
              templateId: sanitizeEnum(data.templateId, VALID_TEMPLATES, 'editorial'),
              accentColor: sanitizeEnum(data.accentColor, VALID_ACCENT_COLORS, 'cobalt'),
              customAccentHex: normalizeHexColor(data.customAccentHex, '#1D4ED8'),
              surfaceTone: data.surfaceTone === 'dark' ? 'dark' : 'light',
              fontStyle: sanitizeEnum(data.fontStyle, VALID_FONT_STYLES, 'sans'),
              sheetDensity: sanitizeEnum(
                data.sheetDensity,
                VALID_SHEET_DENSITIES,
                'balanced'
              ),
              cornerStyle: sanitizeEnum(
                data.cornerStyle,
                VALID_CORNER_STYLES,
                'rounded'
              ),
              showAccentBar: data.showAccentBar !== false,
              status: sanitizeEnum(data.status, VALID_STATUSES, 'draft'),
              exportedAt: String(data.exportedAt || ''),
              paidAt: String(data.paidAt || ''),
              updatedAt: timestampToIso(data.updatedAt),
            };
            return record;
          })
        );

        if (seq !== snapshotSeq) return;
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


const inFlightInvoiceSaves = new Map<string, Promise<unknown>>();

function isBatchCompatibilityError(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  if (
    code === 'permission-denied' ||
    code === 'failed-precondition' ||
    code === 'unimplemented'
  ) {
    return true;
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    msg.includes('permission') ||
    msg.includes('failed-precondition') ||
    msg.includes('unimplemented')
  );
}

export async function saveInvoiceToFirestore(
  uid: string,
  invoice: InvoiceData
): Promise<{ skippedPaidLock?: boolean; normalizedId: string }> {
  const safeUid = sanitizeId(uid, 'user');
  const invoiceId = sanitizeId(invoice.id, 'inv');
  const lockKey = `${safeUid}/${invoiceId}`;

  const previous = inFlightInvoiceSaves.get(lockKey);
  const run = (previous ? previous.catch(() => undefined) : Promise.resolve()).then(
    async () => {
      try {
        return await saveInvoiceToFirestoreCore(safeUid, invoiceId, invoice);
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
        const code = (err as { code?: string })?.code;
        if (
          (code === 'permission-denied' || msg.includes('permission')) &&
          auth.currentUser
        ) {
          // Refresh auth token once in case email_verified or claims went stale
          await auth.currentUser.getIdToken(true).catch(() => undefined);
          return saveInvoiceToFirestoreCore(safeUid, invoiceId, invoice);
        }
        throw err;
      }
    }
  );
  inFlightInvoiceSaves.set(lockKey, run);

  try {
    return await run;
  } finally {
    if (inFlightInvoiceSaves.get(lockKey) === run) {
      inFlightInvoiceSaves.delete(lockKey);
    }
  }
}

async function saveInvoiceToFirestoreCore(
  safeUid: string,
  invoiceId: string,
  invoice: InvoiceData
): Promise<{ skippedPaidLock?: boolean; normalizedId: string }> {
  const invoicePath = `users/${safeUid}/invoices/${invoiceId}`;
  const itemsColPath = `${invoicePath}/items`;
  const invoiceRef = doc(db, 'users', safeUid, 'invoices', invoiceId);
  const itemsColRef = collection(db, 'users', safeUid, 'invoices', invoiceId, 'items');

  const { mutableFieldsWithoutTimestamp, sanitizedItems } =
    buildSanitizedInvoicePayload(invoice);

  const mutableFields = {
    ...mutableFieldsWithoutTimestamp,
    updatedAt: serverTimestamp(),
  };

  let activeOperation: OperationType = OperationType.GET;
  let activePath = invoicePath;
  let batchErrorMessage: string | null = null;
  let existingKeysCount = 0;
  let existingStatus = 'none';
  let existingUnexpectedKeys: string[] = [];
  let existingMissingRequiredKeys: string[] = [];
  let existingIdMatches = true;
  let existingOwnerMatches = true;
  let existingCreatedAtIsTimestamp = true;
  let needsCleanReconcile = false;

  try {
    const existingSnap = await getDoc(invoiceRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      const existingKeys = Object.keys(existingData);
      existingKeysCount = existingKeys.length;
      existingStatus = String(existingData.status || 'unknown');
      existingUnexpectedKeys = existingKeys.filter(
        (k) => !ALLOWED_INVOICE_DOC_KEYS.has(k)
      );
      existingMissingRequiredKeys = REQUIRED_INVOICE_DOC_KEYS.filter(
        (k) => !(k in existingData)
      );
      existingIdMatches = existingData.id === invoiceId;
      existingOwnerMatches = existingData.ownerId === safeUid;
      existingCreatedAtIsTimestamp = existingData.createdAt instanceof Timestamp;

      if (
        existingStatus !== 'paid' &&
        (existingUnexpectedKeys.length > 0 ||
          existingMissingRequiredKeys.length > 0 ||
          !existingIdMatches ||
          !existingOwnerMatches ||
          !existingCreatedAtIsTimestamp)
      ) {
        needsCleanReconcile = true;
      }
    }

    type BatchItemOp =
      | {
          kind: 'update';
          ref: ReturnType<typeof doc>;
          data: {
            sortOrder: number;
            description: string;
            details: string;
            quantity: number;
            rate: number;
            updatedAt: ReturnType<typeof serverTimestamp>;
          };
        }
      | {
          kind: 'set';
          ref: ReturnType<typeof doc>;
          data: {
            id: string;
            ownerId: string;
            invoiceId: string;
            sortOrder: number;
            description: string;
            details: string;
            quantity: number;
            rate: number;
            createdAt: ReturnType<typeof serverTimestamp>;
            updatedAt: ReturnType<typeof serverTimestamp>;
          };
        }
      | {
          kind: 'delete';
          ref: ReturnType<typeof doc>;
        };

    const itemOps: BatchItemOp[] = [];
    const isExisting = existingSnap.exists();

    if (isExisting) {
      if (existingSnap.data().status === 'paid') {
        return { skippedPaidLock: true, normalizedId: invoiceId };
      }

      activeOperation = OperationType.LIST;
      activePath = itemsColPath;
      const existingItemsSnap = await getDocs(
        query(itemsColRef, where('ownerId', '==', safeUid))
      );
      const existingIds = new Set(existingItemsSnap.docs.map((d) => d.id));
      const seenItemIds = new Set<string>();

      for (const item of sanitizedItems) {
        seenItemIds.add(item.itemId);
        const itemRef = doc(
          db,
          'users',
          safeUid,
          'invoices',
          invoiceId,
          'items',
          item.itemId
        );

        if (existingIds.has(item.itemId)) {
          itemOps.push({
            kind: 'update',
            ref: itemRef,
            data: {
              sortOrder: item.sortOrder,
              description: item.description,
              details: item.details,
              quantity: item.quantity,
              rate: item.rate,
              updatedAt: serverTimestamp(),
            },
          });
        } else {
          itemOps.push({
            kind: 'set',
            ref: itemRef,
            data: {
              id: item.itemId,
              ownerId: safeUid,
              invoiceId,
              sortOrder: item.sortOrder,
              description: item.description,
              details: item.details,
              quantity: item.quantity,
              rate: item.rate,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          });
        }
      }

      existingItemsSnap.docs.forEach((oldDoc) => {
        if (!seenItemIds.has(oldDoc.id)) {
          itemOps.push({ kind: 'delete', ref: oldDoc.ref });
        }
      });
    } else {
      // Clean up any orphaned line items left behind by an interrupted delete/recreate
      // before creating the fresh parent invoice + items batch.
      const orphanedItemsSnap = await getDocs(
        query(itemsColRef, where('ownerId', '==', safeUid))
      ).catch(() => null);
      if (orphanedItemsSnap && !orphanedItemsSnap.empty) {
        for (const orphanDoc of orphanedItemsSnap.docs) {
          activeOperation = OperationType.DELETE;
          activePath = orphanDoc.ref.path;
          await deleteDoc(orphanDoc.ref).catch(() => undefined);
        }
      }

      for (const item of sanitizedItems) {
        const itemRef = doc(
          db,
          'users',
          safeUid,
          'invoices',
          invoiceId,
          'items',
          item.itemId
        );
        itemOps.push({
          kind: 'set',
          ref: itemRef,
          data: {
            id: item.itemId,
            ownerId: safeUid,
            invoiceId,
            sortOrder: item.sortOrder,
            description: item.description,
            details: item.details,
            quantity: item.quantity,
            rate: item.rate,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }

    const commitItemChunk = async (chunk: BatchItemOp[]) => {
      if (chunk.length === 0) return;
      const itemBatch = writeBatch(db);
      for (const op of chunk) {
        if (op.kind === 'update') {
          itemBatch.update(op.ref, op.data);
        } else if (op.kind === 'set') {
          itemBatch.set(op.ref, op.data);
        } else {
          itemBatch.delete(op.ref);
        }
      }
      activeOperation = OperationType.WRITE;
      activePath = itemsColPath;
      await itemBatch.commit();
    };

    const firstChunk = itemOps.slice(0, MAX_ITEM_OPS_PER_BATCH);
    const firstBatch = writeBatch(db);

    if (isExisting) {
      firstBatch.update(invoiceRef, mutableFields);
    } else {
      firstBatch.set(invoiceRef, {
        id: invoiceId,
        ownerId: safeUid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }

    for (const op of firstChunk) {
      if (op.kind === 'update') {
        firstBatch.update(op.ref, op.data);
      } else if (op.kind === 'set') {
        firstBatch.set(op.ref, op.data);
      } else {
        firstBatch.delete(op.ref);
      }
    }

    const writeCleanInvoiceFromScratch = async () => {
      activeOperation = OperationType.DELETE;
      activePath = invoicePath;
      await deleteDoc(invoiceRef);
      activeOperation = OperationType.CREATE;
      activePath = invoicePath;
      await setDoc(invoiceRef, {
        id: invoiceId,
        ownerId: safeUid,
        ...mutableFieldsWithoutTimestamp,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    };

    const runSequentialItemOps = async () => {
      for (const op of itemOps) {
        activePath = op.ref.path;
        if (op.kind === 'update') {
          activeOperation = OperationType.UPDATE;
          try {
            await updateDoc(op.ref, {
              ...op.data,
              updatedAt: serverTimestamp(),
            });
          } catch (itemUpdateErr) {
            const code = (itemUpdateErr as { code?: string })?.code;
            if (code !== 'permission-denied') throw itemUpdateErr;
            const matched = sanitizedItems.find((it) => op.ref.path.endsWith(`/${it.itemId}`));
            if (!matched) throw itemUpdateErr;
            await deleteDoc(op.ref);
            await setDoc(op.ref, {
              id: matched.itemId,
              ownerId: safeUid,
              invoiceId,
              sortOrder: matched.sortOrder,
              description: matched.description,
              details: matched.details,
              quantity: matched.quantity,
              rate: matched.rate,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } else if (op.kind === 'set') {
          activeOperation = OperationType.CREATE;
          try {
            await setDoc(op.ref, {
              ...op.data,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (itemSetErr) {
            const code = (itemSetErr as { code?: string })?.code;
            if (code !== 'permission-denied') throw itemSetErr;
            await deleteDoc(op.ref).catch(() => undefined);
            await setDoc(op.ref, {
              ...op.data,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          activeOperation = OperationType.DELETE;
          await deleteDoc(op.ref);
        }
      }
    };

    let usedSequentialFallback = false;

    if (isExisting && needsCleanReconcile) {
      usedSequentialFallback = true;
      await writeCleanInvoiceFromScratch();
      await runSequentialItemOps();
    } else {
      activeOperation = OperationType.WRITE;
      activePath = invoicePath;
      try {
        await firstBatch.commit();
      } catch (batchErr) {
        if (!isBatchCompatibilityError(batchErr)) {
          throw batchErr;
        }
        usedSequentialFallback = true;
        batchErrorMessage =
          batchErr instanceof Error ? batchErr.message.slice(0, 120) : String(batchErr).slice(0, 120);
        activeOperation = isExisting ? OperationType.UPDATE : OperationType.CREATE;
        activePath = invoicePath;
        if (isExisting) {
          try {
            await updateDoc(invoiceRef, {
              ...mutableFieldsWithoutTimestamp,
              updatedAt: serverTimestamp(),
            });
          } catch (updateErr) {
            const updateCode = (updateErr as { code?: string })?.code;
            const updateMsg =
              updateErr instanceof Error ? updateErr.message.toLowerCase() : String(updateErr).toLowerCase();
            if (
              existingStatus !== 'paid' &&
              (updateCode === 'permission-denied' || updateMsg.includes('permission'))
            ) {
              await writeCleanInvoiceFromScratch();
            } else {
              throw updateErr;
            }
          }
        } else {
          await setDoc(invoiceRef, {
            id: invoiceId,
            ownerId: safeUid,
            ...mutableFieldsWithoutTimestamp,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await runSequentialItemOps();
      }
    }

    if (!usedSequentialFallback && itemOps.length > MAX_ITEM_OPS_PER_BATCH) {
      for (
        let offset = MAX_ITEM_OPS_PER_BATCH;
        offset < itemOps.length;
        offset += MAX_ITEM_OPS_PER_BATCH
      ) {
        await commitItemChunk(itemOps.slice(offset, offset + MAX_ITEM_OPS_PER_BATCH));
      }
      activeOperation = OperationType.UPDATE;
      activePath = invoicePath;
      await updateDoc(invoiceRef, {
        updatedAt: serverTimestamp(),
      });
    }

    return { normalizedId: invoiceId };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    const errCode = (error as { code?: string })?.code;
    const isOfflineErr =
      errCode === 'unavailable' ||
      rawMsg.includes('client is offline') ||
      rawMsg.includes('network');

    if (isOfflineErr) {
      throw error instanceof Error ? error : new Error(String(error));
    }

    const s = mutableFieldsWithoutTimestamp.sender;
    const c = mutableFieldsWithoutTimestamp.client;
    const b = mutableFieldsWithoutTimestamp.bank;

    console.error('Firestore invoice write diagnostics (non-PII):', {
      activeOperation,
      activePath,
      databaseId: configuredDatabaseId,
      authUidMatchesPath: auth.currentUser?.uid === safeUid,
      emailVerified: Boolean(auth.currentUser?.emailVerified),
      topKeys: Object.keys(mutableFieldsWithoutTimestamp).length,
      existingKeysCount,
      existingStatus,
      existingUnexpectedKeys,
      existingMissingRequiredKeys,
      existingIdMatches,
      existingOwnerMatches,
      existingCreatedAtIsTimestamp,
      senderKeys: Object.keys(s).length,
      clientKeys: Object.keys(c).length,
      bankKeys: Object.keys(b).length,
      logoLen: s.logoDataUrl.length,
      qrLen: b.qrCodeDataUrl.length,
      invoiceNumberLen: mutableFieldsWithoutTimestamp.invoiceNumber.length,
      issueDateLen: mutableFieldsWithoutTimestamp.issueDate.length,
      dueDateLen: mutableFieldsWithoutTimestamp.dueDate.length,
      projectTitleLen: mutableFieldsWithoutTimestamp.projectTitle.length,
      notesLen: mutableFieldsWithoutTimestamp.notes.length,
      paymentTermsLen: mutableFieldsWithoutTimestamp.paymentTerms.length,
      paymentLinkLen: mutableFieldsWithoutTimestamp.paymentLink.length,
      errCode: errCode || 'unknown',
      errMessage:
        error instanceof Error
          ? error.message.slice(0, 140)
          : String(error).slice(0, 140),
      maxSenderTextLen: Math.max(
        s.businessName.length,
        s.tagline.length,
        s.email.length,
        s.phone.length,
        s.address.length,
        s.taxId.length,
        s.websiteOrSocial.length
      ),
      maxClientTextLen: Math.max(
        c.name.length,
        c.company.length,
        c.email.length,
        c.phone.length,
        c.address.length
      ),
      maxBankTextLen: Math.max(
        b.accountHolder.length,
        b.bankName.length,
        b.accountNumber.length,
        b.routingCode.length,
        b.accountType.length,
        b.upiOrHandle.length,
        b.bankBranchOrAddress.length
      ),
      itemCount: mutableFieldsWithoutTimestamp.itemCount,
      discountValue: mutableFieldsWithoutTimestamp.discountValue,
      taxRate: mutableFieldsWithoutTimestamp.taxRate,
      tdsEnabled: mutableFieldsWithoutTimestamp.tdsEnabled,
      tdsRate: mutableFieldsWithoutTimestamp.tdsRate,
      cachedSubtotal: mutableFieldsWithoutTimestamp.cachedSubtotal,
      cachedTotal: mutableFieldsWithoutTimestamp.cachedTotal,
      cachedNetPayable: mutableFieldsWithoutTimestamp.cachedNetPayable,
      currency: mutableFieldsWithoutTimestamp.currency,
      templateId: mutableFieldsWithoutTimestamp.templateId,
      accentColor: mutableFieldsWithoutTimestamp.accentColor,
      customAccentHex: mutableFieldsWithoutTimestamp.customAccentHex,
      surfaceTone: mutableFieldsWithoutTimestamp.surfaceTone,
      status: mutableFieldsWithoutTimestamp.status,
      taxMode: mutableFieldsWithoutTimestamp.taxMode,
      gstRegime: mutableFieldsWithoutTimestamp.gstRegime,
      discountType: mutableFieldsWithoutTimestamp.discountType,
      qrMode: mutableFieldsWithoutTimestamp.bank.qrMode,
      exportedAtLen: mutableFieldsWithoutTimestamp.exportedAt.length,
      paidAtLen: mutableFieldsWithoutTimestamp.paidAt.length,
      batchErrorMessage,
    });
    handleFirestoreError(error, activeOperation, activePath);
  }
}

export async function tagInvoiceStatusInFirestore(
  uid: string,
  invoiceId: string,
  status: InvoiceStatus
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeInvoiceId = sanitizeId(invoiceId, 'inv');
  const safeStatus = sanitizeEnum(status, VALID_STATUSES, 'draft');
  const path = `users/${safeUid}/invoices/${safeInvoiceId}`;
  const ref = doc(db, 'users', safeUid, 'invoices', safeInvoiceId);

  try {
    await updateDoc(ref, {
      status: safeStatus,
      paidAt: safeStatus === 'paid' ? new Date().toISOString() : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'permission-denied' && auth.currentUser) {
      try {
        await auth.currentUser.getIdToken(true).catch(() => undefined);
        await updateDoc(ref, {
          status: safeStatus,
          paidAt: safeStatus === 'paid' ? new Date().toISOString() : '',
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.UPDATE, path);
      }
    }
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
  const itemsPath = `${path}/items`;
  const invoiceRef = doc(db, 'users', safeUid, 'invoices', safeInvoiceId);
  const itemsColRef = collection(db, 'users', safeUid, 'invoices', safeInvoiceId, 'items');
  const paymentsColRef = collection(
    db,
    'users',
    safeUid,
    'invoices',
    safeInvoiceId,
    'payments'
  );

  let activeOperation: OperationType = OperationType.LIST;
  let activePath = itemsPath;

  try {
    const [itemsSnap, paymentsSnap] = await Promise.all([
      getDocs(query(itemsColRef, where('ownerId', '==', safeUid))),
      getDocs(query(paymentsColRef, where('ownerId', '==', safeUid))).catch(() => null),
    ]);
    const childRefs = [
      ...itemsSnap.docs.map((d) => d.ref),
      ...(paymentsSnap ? paymentsSnap.docs.map((d) => d.ref) : []),
    ];

    try {
      if (childRefs.length <= MAX_ITEM_OPS_PER_BATCH) {
        const batch = writeBatch(db);
        childRefs.forEach((ref) => batch.delete(ref));
        batch.delete(invoiceRef);
        activeOperation = OperationType.DELETE;
        activePath = path;
        await batch.commit();
        return;
      }

      for (let i = 0; i < childRefs.length; i += MAX_ITEM_OPS_PER_BATCH) {
        const chunk = childRefs.slice(i, i + MAX_ITEM_OPS_PER_BATCH);
        const isLastChunk = i + MAX_ITEM_OPS_PER_BATCH >= childRefs.length;
        const batch = writeBatch(db);
        chunk.forEach((ref) => batch.delete(ref));
        if (isLastChunk) {
          batch.delete(invoiceRef);
          activePath = path;
        } else {
          activePath = itemsPath;
        }
        activeOperation = OperationType.DELETE;
        await batch.commit();
      }
    } catch (batchDeleteErr) {
      if (!isBatchCompatibilityError(batchDeleteErr)) {
        throw batchDeleteErr;
      }
      for (const ref of childRefs) {
        activeOperation = OperationType.DELETE;
        activePath = ref.path;
        await deleteDoc(ref);
      }
      activeOperation = OperationType.DELETE;
      activePath = path;
      await deleteDoc(invoiceRef);
    }
  } catch (error) {
    handleFirestoreError(error, activeOperation, activePath);
  }
}

export async function loadAutomationConfigFromFirestore(
  uid: string
): Promise<AutomationConfig | null> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}/automation/default`;
  const ref = doc(db, 'users', safeUid, 'automation', 'default');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    return normalizeAutomationConfig({
      autoSendOnFinalize: Boolean(data.autoSendOnFinalize),
      enableScheduledReminders: Boolean(data.enableScheduledReminders),
      remindBeforeDueDays:
        typeof data.remindBeforeDueDays === 'number'
          ? data.remindBeforeDueDays
          : undefined,
      remindOnDueDate: Boolean(data.remindOnDueDate),
      remind3DaysOverdue: Boolean(data.remind3DaysOverdue),
      remind7DaysOverdue: Boolean(data.remind7DaysOverdue),
      remind14DaysOverdue:
        typeof data.remind14DaysOverdue === 'boolean'
          ? data.remind14DaysOverdue
          : undefined,
      preferredEmailEngine:
        data.preferredEmailEngine === 'email-api' ? 'email-api' : 'gmail',
      preferredWhatsAppEngine:
        data.preferredWhatsAppEngine === 'manual' ? 'manual' : 'whatsapp-api',
      autoIncludePdf: Boolean(data.autoIncludePdf),
      customFollowUpNote: String(data.customFollowUpNote || ''),
      emailSubjectTemplate: String(data.emailSubjectTemplate || ''),
      emailBodyTemplate: String(data.emailBodyTemplate || ''),
      whatsappBodyTemplate: String(data.whatsappBodyTemplate || ''),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAutomationConfigToFirestore(
  uid: string,
  config: AutomationConfig
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const ruleId = 'default';
  const path = `users/${safeUid}/automation/${ruleId}`;
  const ref = doc(db, 'users', safeUid, 'automation', ruleId);
  const clean = normalizeAutomationConfig(config);

  const mutableFields = {
    autoSendOnFinalize: clean.autoSendOnFinalize,
    enableScheduledReminders: clean.enableScheduledReminders,
    remindBeforeDueDays: clean.remindBeforeDueDays ?? 0,
    remindOnDueDate: clean.remindOnDueDate,
    remind3DaysOverdue: clean.remind3DaysOverdue,
    remind7DaysOverdue: clean.remind7DaysOverdue,
    remind14DaysOverdue: Boolean(clean.remind14DaysOverdue),
    preferredEmailEngine: clean.preferredEmailEngine,
    preferredWhatsAppEngine: clean.preferredWhatsAppEngine,
    autoIncludePdf: clean.autoIncludePdf,
    customFollowUpNote: clamp(clean.customFollowUpNote, 500),
    emailSubjectTemplate: clamp(clean.emailSubjectTemplate || '', 240),
    emailBodyTemplate: clamp(clean.emailBodyTemplate || '', 2000),
    whatsappBodyTemplate: clamp(clean.whatsappBodyTemplate || '', 1000),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        id: ruleId,
        ownerId: safeUid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const VALID_DISPATCH_CHANNELS: readonly DispatchChannel[] = [
  'gmail',
  'email-api',
  'whatsapp-api',
  'share',
];

export async function loadDispatchLogsFromFirestore(
  uid: string
): Promise<DispatchLogEntry[]> {
  const safeUid = sanitizeId(uid, 'user');
  const colPath = `users/${safeUid}/dispatches`;
  const q = query(
    collection(db, 'users', safeUid, 'dispatches'),
    where('ownerId', '==', safeUid)
  );
  try {
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          invoiceId: String(data.invoiceId || ''),
          invoiceNumber: String(data.invoiceNumber || ''),
          channel: sanitizeEnum(
            data.channel,
            VALID_DISPATCH_CHANNELS,
            'gmail'
          ),
          recipient: String(data.recipient || ''),
          triggerKey: String(data.triggerKey || ''),
          status: data.status === 'failed' ? 'failed' : 'sent',
          messageId: String(data.messageId || ''),
          errorSummary: String(data.errorSummary || ''),
          dispatchedAtIso: String(data.dispatchedAtIso || ''),
        } satisfies DispatchLogEntry;
      })
      .sort((a, b) => b.dispatchedAtIso.localeCompare(a.dispatchedAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function recordDispatchLogInFirestore(
  uid: string,
  entry: DispatchLogEntry
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const dispatchId = sanitizeId(entry.id, 'disp');
  const safeInvoiceId = sanitizeId(entry.invoiceId, 'inv');
  const path = `users/${safeUid}/dispatches/${dispatchId}`;
  const ref = doc(db, 'users', safeUid, 'dispatches', dispatchId);
  const channel = sanitizeEnum(entry.channel, VALID_DISPATCH_CHANNELS, 'gmail');

  try {
    await setDoc(ref, {
      id: dispatchId,
      ownerId: safeUid,
      invoiceId: safeInvoiceId,
      invoiceNumber: clamp(entry.invoiceNumber, 64),
      channel,
      recipient: clamp(entry.recipient, 200),
      triggerKey: clamp(entry.triggerKey, 64),
      status: entry.status === 'failed' ? 'failed' : 'sent',
      messageId: clamp(entry.messageId, 200),
      errorSummary: clamp(entry.errorSummary, 300),
      dispatchedAtIso: clamp(entry.dispatchedAtIso, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

const VALID_PAYMENT_METHODS: readonly PaymentProvider[] = [
  'paypal',
  'upi',
  'bank',
  'cash',
  'other',
];

function invoicePathSafe(safeUid: string, invoiceId: string): string {
  return `users/${safeUid}/invoices/${invoiceId}`;
}

export async function recordPaymentInFirestore(
  uid: string,
  payment: PaymentRecord
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeInvoiceId = sanitizeId(payment.invoiceId, 'inv');
  const safePaymentId = sanitizeId(payment.id, 'pay');
  const path = `${invoicePathSafe(safeUid, safeInvoiceId)}/payments/${safePaymentId}`;
  const ref = doc(
    db,
    'users',
    safeUid,
    'invoices',
    safeInvoiceId,
    'payments',
    safePaymentId
  );

  const safeAmount = Number(payment.amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  try {
    await setDoc(ref, {
      id: safePaymentId,
      ownerId: safeUid,
      invoiceId: safeInvoiceId,
      amount: Math.min(1_000_000_000, Math.round((safeAmount + Number.EPSILON) * 100) / 100),
      currency: sanitizeEnum(payment.currency, VALID_CURRENCIES, 'USD'),
      method: sanitizeEnum(payment.method, VALID_PAYMENT_METHODS, 'bank'),
      paidAtDate: clamp(payment.paidAtDate, 32),
      reference: clamp(payment.reference, 120),
      note: clamp(payment.note, 300),
      source: 'manual',
      createdAtIso: clamp(payment.createdAtIso || new Date().toISOString(), 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePaymentFromFirestore(
  uid: string,
  invoiceId: string,
  paymentId: string
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeInvoiceId = sanitizeId(invoiceId, 'inv');
  const safePaymentId = sanitizeId(paymentId, 'pay');
  const path = `${invoicePathSafe(safeUid, safeInvoiceId)}/payments/${safePaymentId}`;
  const ref = doc(
    db,
    'users',
    safeUid,
    'invoices',
    safeInvoiceId,
    'payments',
    safePaymentId
  );
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadPayoutProfilesFromFirestore(
  uid: string
): Promise<SavedPayoutProfile[]> {
  const safeUid = sanitizeId(uid, 'user');
  const colPath = `users/${safeUid}/payoutProfiles`;
  const q = query(
    collection(db, 'users', safeUid, 'payoutProfiles'),
    where('ownerId', '==', safeUid)
  );

  try {
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          label: clamp(data.label || 'Primary Account', 80),
          isDefault: Boolean(data.isDefault),
          bank: { ...EMPTY_BANK_DETAILS, ...(data.bank || {}) },
          sender: { ...EMPTY_SENDER_PROFILE, ...(data.sender || {}) },
          updatedAt: timestampToIso(data.updatedAt),
        } satisfies SavedPayoutProfile;
      })
      .sort((a, b) => {
        if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function savePayoutProfileToFirestore(
  uid: string,
  profile: SavedPayoutProfile
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const profileId = sanitizeId(profile.id, 'prof');
  const path = `users/${safeUid}/payoutProfiles/${profileId}`;
  const ref = doc(db, 'users', safeUid, 'payoutProfiles', profileId);

  const label = clamp(profile.label.trim() || 'Saved Account', 80);
  const mutableFields = {
    label,
    isDefault: Boolean(profile.isDefault),
    bank: sanitizeBank(profile.bank),
    sender: sanitizeSender(profile.sender),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        id: profileId,
        ownerId: safeUid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePayoutProfileFromFirestore(
  uid: string,
  profileId: string
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeProfileId = sanitizeId(profileId, 'prof');
  const path = `users/${safeUid}/payoutProfiles/${safeProfileId}`;
  const ref = doc(db, 'users', safeUid, 'payoutProfiles', safeProfileId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
