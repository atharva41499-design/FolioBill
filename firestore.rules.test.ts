import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  createBlankInvoice,
  createInfluencerSampleInvoice,
  createSmallBusinessSampleInvoice,
} from './src/data/presets';
import {
  MAX_ITEM_OPS_PER_BATCH,
  buildSanitizedInvoicePayload,
  sanitizeId,
} from './src/lib/invoiceFirestorePayload';
import { normalizeLoadedInvoice } from './src/utils/storage';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

interface MockAuth {
  uid: string;
  token: {
    email_verified: boolean;
  };
}

const SERVER_TIME = Symbol('request.time');

type FirestoreValue = unknown;
type DocData = Record<string, FirestoreValue>;

interface BatchWriteOp {
  type: 'create' | 'update' | 'delete';
  path: string;
  data?: DocData;
}

/**
 * Deterministic model of the exact predicates in firestore.rules for offline verification
 * when the JVM-based Firebase Emulator is unavailable in the build container.
 */
function createRulesSimulator(initialDocs: Record<string, DocData> = {}) {
  const store = new Map<string, DocData>(
    Object.entries(initialDocs).map(([k, v]) => [k, structuredClone(v)])
  );

  const isValidId = (id: unknown): id is string =>
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= 128 &&
    /^[a-zA-Z0-9_-]+$/.test(id);

  const isVerifiedOwner = (auth: MockAuth | null, userId: string): boolean =>
    auth !== null && auth.token.email_verified === true && auth.uid === userId;

  const hasExactKeys = (obj: DocData, expected: string[]): boolean => {
    const keys = Object.keys(obj);
    return (
      expected.every((k) => keys.includes(k)) &&
      keys.every((k) => expected.includes(k))
    );
  };

  const isValidBankMap = (bank: unknown): boolean => {
    if (!bank || typeof bank !== 'object' || Array.isArray(bank)) return false;
    const b = bank as DocData;
    const keys = [
      'accountHolder',
      'bankName',
      'accountNumber',
      'routingCode',
      'accountType',
      'upiOrHandle',
      'bankBranchOrAddress',
      'qrMode',
      'qrCodeDataUrl',
    ];
    return (
      hasExactKeys(b, keys) &&
      typeof b.accountHolder === 'string' &&
      b.accountHolder.length <= 160 &&
      typeof b.bankName === 'string' &&
      b.bankName.length <= 160 &&
      typeof b.accountNumber === 'string' &&
      b.accountNumber.length <= 80 &&
      typeof b.routingCode === 'string' &&
      b.routingCode.length <= 64 &&
      typeof b.accountType === 'string' &&
      b.accountType.length <= 64 &&
      typeof b.upiOrHandle === 'string' &&
      b.upiOrHandle.length <= 160 &&
      typeof b.bankBranchOrAddress === 'string' &&
      b.bankBranchOrAddress.length <= 240 &&
      typeof b.qrMode === 'string' &&
      b.qrMode.length <= 16 &&
      ['auto', 'payment-link', 'upload', 'none'].includes(b.qrMode) &&
      typeof b.qrCodeDataUrl === 'string' &&
      b.qrCodeDataUrl.length <= 160000
    );
  };

  const isValidSenderMap = (sender: unknown): boolean => {
    if (!sender || typeof sender !== 'object' || Array.isArray(sender)) return false;
    const s = sender as DocData;
    const keys = [
      'businessName',
      'tagline',
      'email',
      'phone',
      'address',
      'taxId',
      'websiteOrSocial',
      'logoDataUrl',
    ];
    return (
      hasExactKeys(s, keys) &&
      typeof s.businessName === 'string' &&
      s.businessName.length <= 160 &&
      typeof s.tagline === 'string' &&
      s.tagline.length <= 200 &&
      typeof s.email === 'string' &&
      s.email.length <= 200 &&
      typeof s.phone === 'string' &&
      s.phone.length <= 64 &&
      typeof s.address === 'string' &&
      s.address.length <= 300 &&
      typeof s.taxId === 'string' &&
      s.taxId.length <= 80 &&
      typeof s.websiteOrSocial === 'string' &&
      s.websiteOrSocial.length <= 160 &&
      typeof s.logoDataUrl === 'string' &&
      s.logoDataUrl.length <= 160000
    );
  };

  const isValidClientMap = (client: unknown): boolean => {
    if (!client || typeof client !== 'object' || Array.isArray(client)) return false;
    const c = client as DocData;
    const keys = ['name', 'company', 'email', 'phone', 'address'];
    return (
      hasExactKeys(c, keys) &&
      typeof c.name === 'string' &&
      c.name.length <= 160 &&
      typeof c.company === 'string' &&
      c.company.length <= 160 &&
      typeof c.email === 'string' &&
      c.email.length <= 200 &&
      typeof c.phone === 'string' &&
      c.phone.length <= 64 &&
      typeof c.address === 'string' &&
      c.address.length <= 300
    );
  };

  const INVOICE_KEYS = [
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
  ];

  const OPTIONAL_INVOICE_KEYS = [
    'paymentLink',
    'fontStyle',
    'sheetDensity',
    'cornerStyle',
    'showAccentBar',
  ];

  const isValidInvoice = (
    data: DocData,
    auth: MockAuth | null,
    userId: string,
    invoiceId: string
  ): boolean => {
    const keys = Object.keys(data);
    const requiredKeys = INVOICE_KEYS.filter((k) => !OPTIONAL_INVOICE_KEYS.includes(k));
    const keysOk =
      requiredKeys.every((k) => keys.includes(k)) &&
      keys.every((k) => INVOICE_KEYS.includes(k));
    return (
      keysOk &&
      isValidId(data.id) &&
      data.id === invoiceId &&
      isValidId(data.ownerId) &&
      data.ownerId === auth?.uid &&
      data.ownerId === userId &&
      typeof data.invoiceNumber === 'string' &&
      data.invoiceNumber.length <= 64 &&
      typeof data.issueDate === 'string' &&
      data.issueDate.length <= 32 &&
      typeof data.dueDate === 'string' &&
      data.dueDate.length <= 32 &&
      typeof data.currency === 'string' &&
      data.currency.length <= 8 &&
      ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'SGD'].includes(data.currency) &&
      typeof data.projectTitle === 'string' &&
      data.projectTitle.length <= 200 &&
      isValidSenderMap(data.sender) &&
      isValidClientMap(data.client) &&
      isValidBankMap(data.bank) &&
      typeof data.discountType === 'string' &&
      data.discountType.length <= 16 &&
      ['percent', 'fixed'].includes(data.discountType) &&
      typeof data.discountValue === 'number' &&
      Number.isFinite(data.discountValue) &&
      data.discountValue >= 0 &&
      typeof data.taxRate === 'number' &&
      Number.isFinite(data.taxRate) &&
      data.taxRate >= 0 &&
      data.taxRate <= 100 &&
      typeof data.taxMode === 'string' &&
      data.taxMode.length <= 16 &&
      ['simple', 'gst'].includes(data.taxMode) &&
      typeof data.gstRegime === 'string' &&
      data.gstRegime.length <= 16 &&
      ['cgst_sgst', 'igst'].includes(data.gstRegime) &&
      typeof data.tdsEnabled === 'boolean' &&
      typeof data.tdsRate === 'number' &&
      Number.isFinite(data.tdsRate) &&
      data.tdsRate >= 0 &&
      data.tdsRate <= 100 &&
      typeof data.cachedSubtotal === 'number' &&
      data.cachedSubtotal >= 0 &&
      typeof data.cachedTotal === 'number' &&
      data.cachedTotal >= 0 &&
      typeof data.cachedNetPayable === 'number' &&
      data.cachedNetPayable >= 0 &&
      typeof data.itemCount === 'number' &&
      data.itemCount >= 0 &&
      data.itemCount <= 200 &&
      typeof data.notes === 'string' &&
      data.notes.length <= 2000 &&
      typeof data.paymentTerms === 'string' &&
      data.paymentTerms.length <= 400 &&
      (!('paymentLink' in data) ||
        (typeof data.paymentLink === 'string' &&
          data.paymentLink.length <= 400 &&
          (data.paymentLink === '' || /^https:\/\/.+$/.test(data.paymentLink)))) &&
      typeof data.templateId === 'string' &&
      data.templateId.length <= 32 &&
      [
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
      ].includes(data.templateId) &&
      typeof data.accentColor === 'string' &&
      data.accentColor.length <= 32 &&
      ['slate', 'cobalt', 'emerald', 'clay', 'plum', 'rose', 'amber', 'custom'].includes(
        data.accentColor
      ) &&
      typeof data.customAccentHex === 'string' &&
      data.customAccentHex.length <= 16 &&
      /^#[0-9a-fA-F]{6}$/.test(data.customAccentHex) &&
      typeof data.surfaceTone === 'string' &&
      data.surfaceTone.length <= 16 &&
      ['light', 'dark'].includes(data.surfaceTone) &&
      (!('fontStyle' in data) ||
        (typeof data.fontStyle === 'string' &&
          ['serif', 'sans', 'mono'].includes(data.fontStyle))) &&
      (!('sheetDensity' in data) ||
        (typeof data.sheetDensity === 'string' &&
          ['airy', 'balanced', 'compact'].includes(data.sheetDensity))) &&
      (!('cornerStyle' in data) ||
        (typeof data.cornerStyle === 'string' &&
          ['sharp', 'rounded'].includes(data.cornerStyle))) &&
      (!('showAccentBar' in data) || typeof data.showAccentBar === 'boolean') &&
      typeof data.status === 'string' &&
      data.status.length <= 16 &&
      ['draft', 'sent', 'paid'].includes(data.status) &&
      typeof data.exportedAt === 'string' &&
      data.exportedAt.length <= 64 &&
      typeof data.paidAt === 'string' &&
      data.paidAt.length <= 64 &&
      data.createdAt === SERVER_TIME &&
      data.updatedAt === SERVER_TIME
    );
  };

  const ITEM_KEYS = [
    'id',
    'ownerId',
    'invoiceId',
    'sortOrder',
    'description',
    'details',
    'quantity',
    'rate',
    'createdAt',
    'updatedAt',
  ];

  const isValidLineItem = (
    data: DocData,
    auth: MockAuth | null,
    userId: string,
    invoiceId: string,
    itemId: string
  ): boolean => {
    return (
      hasExactKeys(data, ITEM_KEYS) &&
      isValidId(data.id) &&
      data.id === itemId &&
      isValidId(data.ownerId) &&
      data.ownerId === auth?.uid &&
      data.ownerId === userId &&
      isValidId(data.invoiceId) &&
      data.invoiceId === invoiceId &&
      typeof data.sortOrder === 'number' &&
      data.sortOrder >= 0 &&
      data.sortOrder <= 500 &&
      typeof data.description === 'string' &&
      data.description.length <= 300 &&
      typeof data.details === 'string' &&
      data.details.length <= 600 &&
      typeof data.quantity === 'number' &&
      data.quantity >= 0 &&
      typeof data.rate === 'number' &&
      data.rate >= 0 &&
      data.createdAt === SERVER_TIME &&
      data.updatedAt === SERVER_TIME
    );
  };

  const PAYMENT_KEYS = [
    'id',
    'ownerId',
    'invoiceId',
    'amount',
    'currency',
    'method',
    'paidAtDate',
    'reference',
    'note',
    'source',
    'createdAtIso',
    'createdAt',
    'updatedAt',
  ];

  const isValidPaymentRecord = (
    data: DocData,
    auth: MockAuth | null,
    userId: string,
    invoiceId: string,
    paymentId: string
  ): boolean => {
    return (
      hasExactKeys(data, PAYMENT_KEYS) &&
      isValidId(data.id) &&
      data.id === paymentId &&
      isValidId(data.ownerId) &&
      data.ownerId === auth?.uid &&
      data.ownerId === userId &&
      isValidId(data.invoiceId) &&
      data.invoiceId === invoiceId &&
      typeof data.amount === 'number' &&
      Number.isFinite(data.amount) &&
      data.amount > 0 &&
      data.amount <= 1_000_000_000 &&
      typeof data.currency === 'string' &&
      data.currency.length <= 8 &&
      ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'SGD'].includes(data.currency) &&
      typeof data.method === 'string' &&
      data.method.length <= 24 &&
      ['stripe', 'razorpay', 'paypal', 'upi', 'bank', 'cash', 'other'].includes(data.method) &&
      typeof data.paidAtDate === 'string' &&
      data.paidAtDate.length <= 32 &&
      typeof data.reference === 'string' &&
      data.reference.length <= 120 &&
      typeof data.note === 'string' &&
      data.note.length <= 300 &&
      typeof data.source === 'string' &&
      data.source.length <= 24 &&
      ['manual', 'stripe', 'razorpay'].includes(data.source) &&
      typeof data.createdAtIso === 'string' &&
      data.createdAtIso.length <= 64 &&
      data.createdAt === SERVER_TIME &&
      data.updatedAt === SERVER_TIME
    );
  };

  const getAffectedKeys = (incoming: DocData, existing: DocData): string[] => {
    const all = new Set([...Object.keys(incoming), ...Object.keys(existing)]);
    const changed: string[] = [];
    for (const k of all) {
      if (JSON.stringify(incoming[k]) !== JSON.stringify(existing[k]) || incoming[k] !== existing[k]) {
        changed.push(k);
      }
    }
    return changed;
  };

  function canGet(auth: MockAuth | null, docPath: string): boolean {
    const invMatch = docPath.match(/^users\/([^/]+)\/invoices\/([^/]+)$/);
    if (invMatch) {
      const [, userId, invoiceId] = invMatch;
      return isVerifiedOwner(auth, userId) && isValidId(userId) && isValidId(invoiceId);
    }
    const itemMatch = docPath.match(/^users\/([^/]+)\/invoices\/([^/]+)\/items\/([^/]+)$/);
    if (itemMatch) {
      const [, userId, invoiceId, itemId] = itemMatch;
      const parent = store.get(`users/${userId}/invoices/${invoiceId}`);
      return (
        isVerifiedOwner(auth, userId) &&
        isValidId(userId) &&
        isValidId(invoiceId) &&
        isValidId(itemId) &&
        Boolean(parent && parent.ownerId === auth?.uid)
      );
    }
    return false;
  }

  function canList(
    auth: MockAuth | null,
    collectionPath: string,
    queryOwnerFilter?: string
  ): boolean {
    const invCol = collectionPath.match(/^users\/([^/]+)\/invoices$/);
    if (invCol) {
      const [, userId] = invCol;
      return (
        isVerifiedOwner(auth, userId) &&
        isValidId(userId) &&
        queryOwnerFilter === auth?.uid
      );
    }
    const itemsCol = collectionPath.match(/^users\/([^/]+)\/invoices\/([^/]+)\/items$/);
    if (itemsCol) {
      const [, userId] = itemsCol;
      return (
        isVerifiedOwner(auth, userId) &&
        isValidId(userId) &&
        queryOwnerFilter === auth?.uid
      );
    }
    return false;
  }

  function commitBatch(
    auth: MockAuth | null,
    ops: BatchWriteOp[]
  ): { allowed: boolean; reason?: string; lookupCount: number } {
    const staged = new Map(store);
    for (const op of ops) {
      if (op.type === 'delete') {
        staged.delete(op.path);
      } else if (op.type === 'create') {
        staged.set(op.path, { ...(op.data || {}) });
      } else {
        const cur = staged.get(op.path) || {};
        staged.set(op.path, { ...cur, ...(op.data || {}) });
      }
    }

    let lookupCount = 0;

    for (const op of ops) {
      const invMatch = op.path.match(/^users\/([^/]+)\/invoices\/([^/]+)$/);
      if (invMatch) {
        const [, userId, invoiceId] = invMatch;
        if (!isVerifiedOwner(auth, userId) || !isValidId(userId) || !isValidId(invoiceId)) {
          return { allowed: false, reason: 'Failed owner/id gate on invoice', lookupCount };
        }
        if (op.type === 'delete') continue;

        const existing = store.get(op.path);
        const incoming =
          op.type === 'update'
            ? { ...(existing || {}), ...(op.data || {}) }
            : { ...(op.data || {}) };

        if (!isValidInvoice(incoming, auth, userId, invoiceId)) {
          return { allowed: false, reason: 'Failed isValidInvoice', lookupCount };
        }

        if (op.type === 'create') {
          if (incoming.createdAt !== SERVER_TIME || incoming.updatedAt !== SERVER_TIME) {
            return { allowed: false, reason: 'Invalid server timestamp on create', lookupCount };
          }
        } else {
          if (!existing) {
            return { allowed: false, reason: 'Cannot update missing invoice', lookupCount };
          }
          const affected = getAffectedKeys(incoming, existing);
          const isStatusOnly = affected.every((k) => ['status', 'paidAt', 'updatedAt'].includes(k));
          const fullRevisionAllowed = [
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
            'updatedAt',
          ];
          const isFullRevision = affected.every((k) => fullRevisionAllowed.includes(k));
          const immutableOk =
            incoming.ownerId === existing.ownerId &&
            incoming.id === existing.id &&
            incoming.createdAt === existing.createdAt &&
            incoming.updatedAt === SERVER_TIME;

          if (
            !immutableOk ||
            (!isStatusOnly && !(existing.status !== 'paid' && isFullRevision))
          ) {
            return { allowed: false, reason: 'Failed update immutability/paid/diff gate', lookupCount };
          }
        }
        continue;
      }

      const itemMatch = op.path.match(/^users\/([^/]+)\/invoices\/([^/]+)\/items\/([^/]+)$/);
      if (itemMatch) {
        const [, userId, invoiceId, itemId] = itemMatch;
        if (
          !isVerifiedOwner(auth, userId) ||
          !isValidId(userId) ||
          !isValidId(invoiceId) ||
          !isValidId(itemId)
        ) {
          return { allowed: false, reason: 'Failed owner/id gate on item', lookupCount };
        }

        const parentPath = `users/${userId}/invoices/${invoiceId}`;
        if (op.type === 'delete') {
          lookupCount += 2; // exists + get
          if (lookupCount > 20) {
            return { allowed: false, reason: 'Exceeded 20 batch lookup limit', lookupCount };
          }
          const parentBefore = store.get(parentPath);
          if (parentBefore && parentBefore.ownerId !== auth?.uid) {
            return { allowed: false, reason: 'Parent invoice not owned on delete', lookupCount };
          }
          continue;
        }

        const existing = store.get(op.path);
        const incoming =
          op.type === 'update'
            ? { ...(existing || {}), ...(op.data || {}) }
            : { ...(op.data || {}) };

        if (!isValidLineItem(incoming, auth, userId, invoiceId, itemId)) {
          return { allowed: false, reason: 'Failed isValidLineItem', lookupCount };
        }

        if (op.type === 'create') {
          const parentBefore = store.get(parentPath);
          const parentBeforeOwned = Boolean(parentBefore && parentBefore.ownerId === auth?.uid);
          const parentAfter = staged.get(parentPath);
          const parentAfterOwned = Boolean(parentAfter && parentAfter.ownerId === auth?.uid);
          // firestore.rules short-circuits:
          // - parentInvoiceOwned(userId, invoiceId): exists(1) + get(1) when present
          // - || parentInvoiceOwnedAfter(userId, invoiceId): existsAfter(1) + getAfter(1) when not in store
          lookupCount += parentBeforeOwned ? 2 : parentBefore ? 4 : 3;
          if (lookupCount > 20) {
            return { allowed: false, reason: 'Exceeded 20 batch lookup limit', lookupCount };
          }
          if (
            incoming.createdAt !== SERVER_TIME ||
            incoming.updatedAt !== SERVER_TIME ||
            (!parentBeforeOwned && !parentAfterOwned)
          ) {
            return {
              allowed: false,
              reason: 'Failed parentInvoiceOwned || parentInvoiceOwnedAfter on item create',
              lookupCount,
            };
          }
        } else {
          if (!existing) {
            return { allowed: false, reason: 'Cannot update missing item', lookupCount };
          }
          lookupCount += 3; // exists + get(ownerId) + get(status)
          if (lookupCount > 20) {
            return { allowed: false, reason: 'Exceeded 20 batch lookup limit', lookupCount };
          }
          const parentBefore = store.get(parentPath);
          const affected = getAffectedKeys(incoming, existing);
          const allowedUpdateKeys = [
            'sortOrder',
            'description',
            'details',
            'quantity',
            'rate',
            'updatedAt',
          ];
          const ok =
            incoming.id === existing.id &&
            incoming.ownerId === existing.ownerId &&
            incoming.invoiceId === existing.invoiceId &&
            incoming.createdAt === existing.createdAt &&
            incoming.updatedAt === SERVER_TIME &&
            Boolean(parentBefore) &&
            parentBefore?.ownerId === auth?.uid &&
            parentBefore?.status !== 'paid' &&
            affected.every((k) => allowedUpdateKeys.includes(k));
          if (!ok) {
            return { allowed: false, reason: 'Failed parentInvoiceEditable or item update diff', lookupCount };
          }
        }
        continue;
      }

      const payMatch = op.path.match(/^users\/([^/]+)\/invoices\/([^/]+)\/payments\/([^/]+)$/);
      if (payMatch) {
        const [, userId, invoiceId, paymentId] = payMatch;
        if (
          !isVerifiedOwner(auth, userId) ||
          !isValidId(userId) ||
          !isValidId(invoiceId) ||
          !isValidId(paymentId)
        ) {
          return { allowed: false, reason: 'Failed owner/id gate on payment', lookupCount };
        }
        if (op.type === 'update') {
          return { allowed: false, reason: 'Payments are immutable (update denied)', lookupCount };
        }
        const parentPath = `users/${userId}/invoices/${invoiceId}`;
        if (op.type === 'delete') {
          const parentBefore = store.get(parentPath);
          if (parentBefore && parentBefore.ownerId !== auth?.uid) {
            return { allowed: false, reason: 'Parent invoice not owned on payment delete', lookupCount };
          }
          continue;
        }
        const incoming = { ...(op.data || {}) };
        if (!isValidPaymentRecord(incoming, auth, userId, invoiceId, paymentId)) {
          return { allowed: false, reason: 'Failed isValidPaymentRecord', lookupCount };
        }
        const parentBefore = store.get(parentPath);
        const parentAfter = staged.get(parentPath);
        const parentOwned =
          Boolean(parentBefore && parentBefore.ownerId === auth?.uid) ||
          Boolean(parentAfter && parentAfter.ownerId === auth?.uid);
        if (!parentOwned) {
          return { allowed: false, reason: 'Parent invoice not owned on payment create', lookupCount };
        }
        continue;
      }

      return { allowed: false, reason: 'Matched global default-deny rule', lookupCount };
    }

    for (const [k, v] of staged.entries()) {
      store.set(k, v);
    }
    for (const k of Array.from(store.keys())) {
      if (!staged.has(k)) store.delete(k);
    }
    return { allowed: true, lookupCount };
  }

  return { canGet, canList, commitBatch, store };
}

test('firestore.rules covers all blueprint collections and enforces Eight Pillars invariants', () => {
  assert.ok(fs.existsSync(rulesPath), 'firestore.rules must exist');
  assert.ok(fs.existsSync(blueprintPath), 'firebase-blueprint.json must exist');

  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  assert.ok(
    rules.includes('match /{document=**}') && rules.includes('allow read, write: if false;'),
    'Must start with default-deny catch-all'
  );
  assert.ok(
    rules.includes('request.auth.token.email_verified == true'),
    'Must enforce verified email check'
  );
  assert.ok(rules.includes('function isValidId(id)'), 'Must define isValidId');
  assert.ok(rules.includes('isValidId(invoiceId)'), 'Must validate invoiceId path');
  assert.ok(rules.includes('isValidId(itemId)'), 'Must validate itemId path');
  assert.ok(rules.includes('incoming().createdAt == request.time'), 'Must enforce strict server timestamp on create');
  assert.ok(rules.includes('incoming().updatedAt == request.time'), 'Must enforce strict server timestamp on update');

  for (const helper of [
    'isValidUserAccount',
    'isValidUserSettings',
    'isValidAutomationConfig',
    'isValidDispatchLog',
    'isValidInvoice',
    'isValidLineItem',
    'parentInvoiceOwnedAfter',
    'parentInvoiceEditable',
  ]) {
    assert.ok(rules.includes(`function ${helper}`), `Must define ${helper}`);
  }
  assert.ok(
    rules.includes('.keys().hasOnly(') || rules.includes('keys.hasOnly('),
    'Must enforce strict key allowlists'
  );
  assert.ok(rules.includes('.affectedKeys().hasOnly('), 'Must enforce action-based update allowlists');
  assert.ok(rules.includes("existing().status != 'paid'"), 'Must lock financial edits on paid invoices');
  assert.ok(!rules.includes('allow list: if isSignedIn();'), 'Must never allow blanket list access');
  assert.ok(rules.includes('resource.data.ownerId == request.auth.uid'), 'allow list must evaluate resource.data.ownerId');

  // Verify parentInvoiceOwnedAfter does not waste lookups on redundant exists() before existsAfter()
  const ownedAfterFn = rules.slice(
    rules.indexOf('function parentInvoiceOwnedAfter'),
    rules.indexOf('function parentInvoiceEditable')
  );
  assert.ok(
    !ownedAfterFn.includes('exists(/databases'),
    'parentInvoiceOwnedAfter should use existsAfter/getAfter directly to conserve batch lookup quota'
  );
  assert.ok(MAX_ITEM_OPS_PER_BATCH * 3 <= 20, 'Chunk size must stay within Firestore 20-lookup batch cap');

  const paths = Object.keys(blueprint.firestore || {});
  assert.ok(paths.length >= 4);
  for (const p of paths) {
    const segment = p.split('/').pop();
    assert.ok(segment && rules.includes(segment), `Rules must cover ${p}`);
  }
});

test('1. Authenticated verified user creating their own invoice succeeds across blank, sample, GST/TDS/QR, and normalized legacy payloads', () => {
  const uidA = 'HbK3vtA6AaTq3a896qPmgKFHLY83';
  const authA: MockAuth = { uid: uidA, token: { email_verified: true } };
  const sim = createRulesSimulator();

  const blank = createBlankInvoice();
  const creator = createInfluencerSampleInvoice();
  const business = createSmallBusinessSampleInvoice();
  const legacyCorrupted = normalizeLoadedInvoice({
    id: 'inv_legacy_1',
    currency: 'INVALID' as never,
    templateId: 'old_template' as never,
    accentColor: 'neon' as never,
    status: 'archived' as never,
    customAccentHex: 'abc',
    taxMode: 'gst',
    gstRegime: 'igst',
    tdsEnabled: true,
    tdsRate: 10,
    taxRate: 18,
    bank: {
      accountHolder: 'A',
      bankName: 'B',
      accountNumber: '123',
      routingCode: 'IFSC0001',
      accountType: 'Current',
      upiOrHandle: 'test@upi',
      bankBranchOrAddress: 'Mumbai',
      qrMode: 'auto',
      qrCodeDataUrl: '',
    },
    items: [
      { id: 'dup', description: 'One', details: '', quantity: 1, rate: 100 },
      { id: 'dup', description: 'Two', details: '', quantity: 2, rate: 50 },
    ],
  });

  for (const inv of [blank, creator, business, legacyCorrupted]) {
    const invoiceId = sanitizeId(inv.id, 'inv');
    const { mutableFieldsWithoutTimestamp, sanitizedItems } =
      buildSanitizedInvoicePayload(inv);

    // Ensure duplicate item IDs are deduplicated cleanly
    assert.equal(
      new Set(sanitizedItems.map((i) => i.itemId)).size,
      sanitizedItems.length
    );

    const ops: BatchWriteOp[] = [
      {
        type: 'create',
        path: `users/${uidA}/invoices/${invoiceId}`,
        data: {
          id: invoiceId,
          ownerId: uidA,
          ...mutableFieldsWithoutTimestamp,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
      ...sanitizedItems.map((item) => ({
        type: 'create' as const,
        path: `users/${uidA}/invoices/${invoiceId}/items/${item.itemId}`,
        data: {
          id: item.itemId,
          ownerId: uidA,
          invoiceId,
          sortOrder: item.sortOrder,
          description: item.description,
          details: item.details,
          quantity: item.quantity,
          rate: item.rate,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      })),
    ];

    const res = sim.commitBatch(authA, ops);
    assert.equal(res.allowed, true, `Expected create to pass for ${invoiceId}: ${res.reason}`);
  }
});

test('1d. Exact reported production payload (INR, creator, custom #737373, light, sent, 3 items, 33KB logo) passes create rules', () => {
  const uid = 'HbK3vtA6AaTq3a896gPmgKFHlY83';
  const auth: MockAuth = { uid, token: { email_verified: true } };
  const sim = createRulesSimulator();

  const inv = createBlankInvoice();
  inv.id = 'inv_1796313330916_qh0ot';
  inv.currency = 'INR';
  inv.templateId = 'creator';
  inv.accentColor = 'custom';
  inv.customAccentHex = '#737373';
  inv.surfaceTone = 'light';
  inv.status = 'sent';
  inv.exportedAt = '2026-12-04T12:27:00.000Z';
  inv.taxMode = 'gst';
  inv.gstRegime = 'cgst_sgst';
  inv.taxRate = 28;
  inv.sender.businessName = 'Plated';
  inv.sender.logoDataUrl = `data:image/png;base64,${'A'.repeat(33400)}`;
  inv.bank = {
    accountHolder: 'Asmi Kulkarni',
    bankName: 'HDFC',
    accountNumber: '1234567890',
    routingCode: 'Kkbk0000011',
    accountType: '',
    upiOrHandle: '8433972555@kotakbank',
    bankBranchOrAddress: '',
    qrMode: 'auto',
    qrCodeDataUrl: '',
  };
  inv.items = [
    { id: 'item_1', description: 'TEST', details: 'Marketing Campaign', quantity: 1, rate: 15000 },
    { id: 'item_2', description: 'REVIEW', details: 'Audit Services', quantity: 5, rate: 5000 },
    { id: 'item_3', description: 'Tax', details: 'Consultant Services', quantity: 2, rate: 9000 },
  ];

  const invoiceId = sanitizeId(inv.id, 'inv');
  const { mutableFieldsWithoutTimestamp, sanitizedItems } =
    buildSanitizedInvoicePayload(inv);

  const ops: BatchWriteOp[] = [
    {
      type: 'create',
      path: `users/${uid}/invoices/${invoiceId}`,
      data: {
        id: invoiceId,
        ownerId: uid,
        ...mutableFieldsWithoutTimestamp,
        createdAt: SERVER_TIME,
        updatedAt: SERVER_TIME,
      },
    },
    ...sanitizedItems.map((item) => ({
      type: 'create' as const,
      path: `users/${uid}/invoices/${invoiceId}/items/${item.itemId}`,
      data: {
        id: item.itemId,
        ownerId: uid,
        invoiceId,
        sortOrder: item.sortOrder,
        description: item.description,
        details: item.details,
        quantity: item.quantity,
        rate: item.rate,
        createdAt: SERVER_TIME,
        updatedAt: SERVER_TIME,
      },
    })),
  ];

  const res = sim.commitBatch(auth, ops);
  assert.equal(res.allowed, true, res.reason);
  assert.ok(res.lookupCount <= 20);
});

test('1b. Chunked batches keep multi-item invoices (e.g. 14 items) safely within the 20-lookup Firestore batch cap', () => {
  const uidA = 'HbK3vtA6AaTq3a896qPmgKFHLY83';
  const authA: MockAuth = { uid: uidA, token: { email_verified: true } };
  const sim = createRulesSimulator();

  const manyItemsInvoice = createBlankInvoice();
  manyItemsInvoice.items = Array.from({ length: 14 }, (_, idx) => ({
    id: `item_${idx + 1}`,
    description: `Deliverable ${idx + 1}`,
    details: 'Scope detail',
    quantity: 1,
    rate: 100,
  }));

  const invoiceId = sanitizeId(manyItemsInvoice.id, 'inv');
  const { mutableFieldsWithoutTimestamp, sanitizedItems } =
    buildSanitizedInvoicePayload(manyItemsInvoice);

  const firstChunk = sanitizedItems.slice(0, MAX_ITEM_OPS_PER_BATCH);
  const firstRes = sim.commitBatch(authA, [
    {
      type: 'create',
      path: `users/${uidA}/invoices/${invoiceId}`,
      data: {
        id: invoiceId,
        ownerId: uidA,
        ...mutableFieldsWithoutTimestamp,
        createdAt: SERVER_TIME,
        updatedAt: SERVER_TIME,
      },
    },
    ...firstChunk.map((item) => ({
      type: 'create' as const,
      path: `users/${uidA}/invoices/${invoiceId}/items/${item.itemId}`,
      data: {
        id: item.itemId,
        ownerId: uidA,
        invoiceId,
        sortOrder: item.sortOrder,
        description: item.description,
        details: item.details,
        quantity: item.quantity,
        rate: item.rate,
        createdAt: SERVER_TIME,
        updatedAt: SERVER_TIME,
      },
    })),
  ]);
  assert.equal(firstRes.allowed, true, firstRes.reason);
  assert.ok(firstRes.lookupCount <= 20);

  for (
    let offset = MAX_ITEM_OPS_PER_BATCH;
    offset < sanitizedItems.length;
    offset += MAX_ITEM_OPS_PER_BATCH
  ) {
    const chunk = sanitizedItems.slice(offset, offset + MAX_ITEM_OPS_PER_BATCH);
    const res = sim.commitBatch(
      authA,
      chunk.map((item) => ({
        type: 'create' as const,
        path: `users/${uidA}/invoices/${invoiceId}/items/${item.itemId}`,
        data: {
          id: item.itemId,
          ownerId: uidA,
          invoiceId,
          sortOrder: item.sortOrder,
          description: item.description,
          details: item.details,
          quantity: item.quantity,
          rate: item.rate,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      }))
    );
    assert.equal(res.allowed, true, res.reason);
    assert.ok(res.lookupCount <= 20);
  }
});

test('1c. Sequential fallback (create parent invoice first, then items in <=5 chunks) stays within 20-lookup cap', () => {
  const uidA = 'HbK3vtA6AaTq3a896qPmgKFHLY83';
  const authA: MockAuth = { uid: uidA, token: { email_verified: true } };
  const sim = createRulesSimulator();

  const inv = createBlankInvoice();
  inv.items = Array.from({ length: 7 }, (_, idx) => ({
    id: `seq_item_${idx + 1}`,
    description: `Line ${idx + 1}`,
    details: 'Fallback check',
    quantity: 1,
    rate: 250,
  }));

  const invoiceId = sanitizeId(inv.id, 'inv');
  const { mutableFieldsWithoutTimestamp, sanitizedItems } =
    buildSanitizedInvoicePayload(inv);

  const parentRes = sim.commitBatch(authA, [
    {
      type: 'create',
      path: `users/${uidA}/invoices/${invoiceId}`,
      data: {
        id: invoiceId,
        ownerId: uidA,
        ...mutableFieldsWithoutTimestamp,
        createdAt: SERVER_TIME,
        updatedAt: SERVER_TIME,
      },
    },
  ]);
  assert.equal(parentRes.allowed, true, parentRes.reason);

  for (let offset = 0; offset < sanitizedItems.length; offset += MAX_ITEM_OPS_PER_BATCH) {
    const chunk = sanitizedItems.slice(offset, offset + MAX_ITEM_OPS_PER_BATCH);
    const chunkRes = sim.commitBatch(
      authA,
      chunk.map((item) => ({
        type: 'create' as const,
        path: `users/${uidA}/invoices/${invoiceId}/items/${item.itemId}`,
        data: {
          id: item.itemId,
          ownerId: uidA,
          invoiceId,
          sortOrder: item.sortOrder,
          description: item.description,
          details: item.details,
          quantity: item.quantity,
          rate: item.rate,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      }))
    );
    assert.equal(chunkRes.allowed, true, chunkRes.reason);
    assert.ok(chunkRes.lookupCount <= 20);
  }
});

test('2. Authenticated user updating their own unpaid invoice succeeds and paid invoice edits are locked', () => {
  const uidA = 'user_alpha_1';
  const authA: MockAuth = { uid: uidA, token: { email_verified: true } };
  const sim = createRulesSimulator();

  const inv = createBlankInvoice();
  const invoiceId = sanitizeId(inv.id, 'inv');
  const { mutableFieldsWithoutTimestamp, sanitizedItems } =
    buildSanitizedInvoicePayload(inv);

  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/${invoiceId}`,
        data: {
          id: invoiceId,
          ownerId: uidA,
          ...mutableFieldsWithoutTimestamp,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
      {
        type: 'create',
        path: `users/${uidA}/invoices/${invoiceId}/items/${sanitizedItems[0].itemId}`,
        data: {
          id: sanitizedItems[0].itemId,
          ownerId: uidA,
          invoiceId,
          sortOrder: sanitizedItems[0].sortOrder,
          description: sanitizedItems[0].description,
          details: sanitizedItems[0].details,
          quantity: sanitizedItems[0].quantity,
          rate: sanitizedItems[0].rate,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    true
  );

  // Revision update before paid
  const updated = { ...inv, projectTitle: 'Updated Brand Retainer', status: 'sent' as const };
  const nextPayload = buildSanitizedInvoicePayload(updated);
  const updateRes = sim.commitBatch(authA, [
    {
      type: 'update',
      path: `users/${uidA}/invoices/${invoiceId}`,
      data: { ...nextPayload.mutableFieldsWithoutTimestamp, updatedAt: SERVER_TIME },
    },
    {
      type: 'update',
      path: `users/${uidA}/invoices/${invoiceId}/items/${sanitizedItems[0].itemId}`,
      data: {
        sortOrder: 0,
        description: 'Retainer fee',
        details: 'Phase 1',
        quantity: 1,
        rate: 1200,
        updatedAt: SERVER_TIME,
      },
    },
  ]);
  assert.equal(updateRes.allowed, true, updateRes.reason);

  // Tag as paid (allowed transition)
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'update',
        path: `users/${uidA}/invoices/${invoiceId}`,
        data: { status: 'paid', paidAt: '2026-12-03T00:00:00.000Z', updatedAt: SERVER_TIME },
      },
    ]).allowed,
    true
  );

  // Subsequent mutation on paid invoice or line item is denied
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'update',
        path: `users/${uidA}/invoices/${invoiceId}`,
        data: { projectTitle: 'Tampered', updatedAt: SERVER_TIME },
      },
    ]).allowed,
    false
  );
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'update',
        path: `users/${uidA}/invoices/${invoiceId}/items/${sanitizedItems[0].itemId}`,
        data: { rate: 9999, updatedAt: SERVER_TIME },
      },
    ]).allowed,
    false
  );

  // Reopen as Sent (status-only transition) is allowed for the verified owner
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'update',
        path: `users/${uidA}/invoices/${invoiceId}`,
        data: { status: 'sent', paidAt: '', updatedAt: SERVER_TIME },
      },
    ]).allowed,
    true
  );
});

test('3. Unauthenticated or unverified user attempting to write an invoice is denied', () => {
  const uidA = 'user_alpha_1';
  const sim = createRulesSimulator();
  const inv = createBlankInvoice();
  const invoiceId = sanitizeId(inv.id, 'inv');
  const { mutableFieldsWithoutTimestamp } = buildSanitizedInvoicePayload(inv);

  const payload: DocData = {
    id: invoiceId,
    ownerId: uidA,
    ...mutableFieldsWithoutTimestamp,
    createdAt: SERVER_TIME,
    updatedAt: SERVER_TIME,
  };

  assert.equal(
    sim.commitBatch(null, [
      { type: 'create', path: `users/${uidA}/invoices/${invoiceId}`, data: payload },
    ]).allowed,
    false
  );

  assert.equal(
    sim.commitBatch(
      { uid: uidA, token: { email_verified: false } },
      [{ type: 'create', path: `users/${uidA}/invoices/${invoiceId}`, data: payload }]
    ).allowed,
    false
  );
});

test('4. User A attempting to create or modify an invoice belonging to User B is denied', () => {
  const uidA = 'user_alpha_1';
  const uidB = 'user_beta_2';
  const authA: MockAuth = { uid: uidA, token: { email_verified: true } };
  const authB: MockAuth = { uid: uidB, token: { email_verified: true } };
  const sim = createRulesSimulator();

  const invB = createBlankInvoice();
  const invoiceBId = sanitizeId(invB.id, 'inv');
  const payloadB = buildSanitizedInvoicePayload(invB).mutableFieldsWithoutTimestamp;

  // Seed User B's invoice legitimately
  assert.equal(
    sim.commitBatch(authB, [
      {
        type: 'create',
        path: `users/${uidB}/invoices/${invoiceBId}`,
        data: {
          id: invoiceBId,
          ownerId: uidB,
          ...payloadB,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    true
  );

  // User A tries to create under User B's path (both with uidA and spoofed uidB)
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidB}/invoices/inv_spoofed_1`,
        data: {
          id: 'inv_spoofed_1',
          ownerId: uidA,
          ...payloadB,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    false
  );
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidB}/invoices/inv_spoofed_2`,
        data: {
          id: 'inv_spoofed_2',
          ownerId: uidB,
          ...payloadB,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    false
  );

  // User A tries to update User B's existing invoice or item
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'update',
        path: `users/${uidB}/invoices/${invoiceBId}`,
        data: { projectTitle: 'Hijacked', updatedAt: SERVER_TIME },
      },
    ]).allowed,
    false
  );

  // User A tries to spoof User B's ownerId under User A's own path
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/inv_owner_spoof`,
        data: {
          id: 'inv_owner_spoof',
          ownerId: uidB,
          ...payloadB,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    false
  );
});

test('5. Authenticated user attempting to access (get/list/delete) another user invoice or inject dirty payloads is denied', () => {
  const uidA = 'user_alpha_1';
  const uidB = 'user_beta_2';
  const authA: MockAuth = { uid: uidA, token: { email_verified: true } };
  const authB: MockAuth = { uid: uidB, token: { email_verified: true } };
  const sim = createRulesSimulator();

  const invB = createBlankInvoice();
  const invoiceBId = sanitizeId(invB.id, 'inv');
  const { mutableFieldsWithoutTimestamp, sanitizedItems } =
    buildSanitizedInvoicePayload(invB);

  assert.equal(
    sim.commitBatch(authB, [
      {
        type: 'create',
        path: `users/${uidB}/invoices/${invoiceBId}`,
        data: {
          id: invoiceBId,
          ownerId: uidB,
          ...mutableFieldsWithoutTimestamp,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
      {
        type: 'create',
        path: `users/${uidB}/invoices/${invoiceBId}/items/${sanitizedItems[0].itemId}`,
        data: {
          id: sanitizedItems[0].itemId,
          ownerId: uidB,
          invoiceId: invoiceBId,
          sortOrder: sanitizedItems[0].sortOrder,
          description: sanitizedItems[0].description,
          details: sanitizedItems[0].details,
          quantity: sanitizedItems[0].quantity,
          rate: sanitizedItems[0].rate,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    true
  );

  // Cross-tenant read/list/delete denied
  assert.equal(sim.canGet(authA, `users/${uidB}/invoices/${invoiceBId}`), false);
  assert.equal(
    sim.canGet(authA, `users/${uidB}/invoices/${invoiceBId}/items/${sanitizedItems[0].itemId}`),
    false
  );
  assert.equal(sim.canList(authA, `users/${uidB}/invoices`, uidB), false);
  assert.equal(sim.canList(authA, `users/${uidB}/invoices`, uidA), false);
  assert.equal(sim.canList(authA, `users/${uidB}/invoices/${invoiceBId}/items`, uidB), false);
  assert.equal(
    sim.commitBatch(authA, [{ type: 'delete', path: `users/${uidB}/invoices/${invoiceBId}` }])
      .allowed,
    false
  );

  // Owner reads/list succeed
  assert.equal(sim.canGet(authB, `users/${uidB}/invoices/${invoiceBId}`), true);
  assert.equal(sim.canList(authB, `users/${uidB}/invoices`, uidB), true);

  // Dirty Dozen invariants: ghost field, forged timestamp, bad path ID, orphaned item
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/inv_ghost`,
        data: {
          id: 'inv_ghost',
          ownerId: uidA,
          ...mutableFieldsWithoutTimestamp,
          isAdmin: true,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    false
  );
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/inv_forged_time`,
        data: {
          id: 'inv_forged_time',
          ownerId: uidA,
          ...mutableFieldsWithoutTimestamp,
          createdAt: '2020-01-01T00:00:00Z',
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    false
  );
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/bad$id`,
        data: {
          id: 'bad$id',
          ownerId: uidA,
          ...mutableFieldsWithoutTimestamp,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    false
  );
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/missing_parent/items/item_orphan`,
        data: {
          id: 'item_orphan',
          ownerId: uidA,
          invoiceId: 'missing_parent',
          sortOrder: 0,
          description: 'Orphan',
          details: '',
          quantity: 1,
          rate: 100,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    false
  );
});

test('6. AutomationConfig, 16 template allowlist, and immutable DispatchLog rules enforce schema, ownership, and update restrictions', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.ok(rules.includes('match /automation/{ruleId}'));
  assert.ok(rules.includes('match /dispatches/{dispatchId}'));
  assert.ok(rules.includes("allow update: if false;"));
  assert.ok(rules.includes("'preferredEmailEngine',"));
  assert.ok(rules.includes("'preferredWhatsAppEngine',"));
  assert.ok(rules.includes("'emailSubjectTemplate'"));
  assert.ok(rules.includes("'remindBeforeDueDays'"));

  const uid = 'template_check_user';
  const auth: MockAuth = { uid, token: { email_verified: true } };
  const sim = createRulesSimulator();
  const allTemplates = [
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

  for (const tpl of allTemplates) {
    const inv = createBlankInvoice();
    inv.id = `inv_tpl_${tpl.replace(/-/g, '_')}`;
    inv.templateId = tpl;
    const invoiceId = sanitizeId(inv.id, 'inv');
    const { mutableFieldsWithoutTimestamp } = buildSanitizedInvoicePayload(inv);
    const res = sim.commitBatch(auth, [
      {
        type: 'create',
        path: `users/${uid}/invoices/${invoiceId}`,
        data: {
          id: invoiceId,
          ownerId: uid,
          ...mutableFieldsWithoutTimestamp,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]);
    assert.equal(res.allowed, true, `Template ${tpl} should be allowed: ${res.reason}`);
  }
});

test('7. Payment link validation, Link QR mode, and immutable InvoicePayment ledger rules enforce HTTPS & ownership', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.ok(rules.includes('function isValidPaymentRecord('));
  assert.ok(rules.includes('match /payments/{paymentId}'));
  assert.ok(rules.includes("'payment-link'"));

  const uidA = 'pay_owner_a';
  const uidB = 'pay_owner_b';
  const authA: MockAuth = { uid: uidA, token: { email_verified: true } };
  const authB: MockAuth = { uid: uidB, token: { email_verified: true } };
  const sim = createRulesSimulator();

  // Valid HTTPS payment link + payment-link QR mode succeeds
  const inv = createBlankInvoice();
  inv.id = 'inv_pay_1';
  inv.paymentLink = 'https://paypal.me/northstarstudio';
  inv.bank.qrMode = 'payment-link';
  const invPayload = buildSanitizedInvoicePayload(inv);
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/${inv.id}`,
        data: {
          id: inv.id,
          ownerId: uidA,
          ...invPayload.mutableFieldsWithoutTimestamp,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        },
      },
    ]).allowed,
    true
  );

  // Insecure HTTP or javascript: paymentLink is rejected at rule layer
  const rawBadData = {
    id: 'inv_bad_link',
    ownerId: uidA,
    ...invPayload.mutableFieldsWithoutTimestamp,
    paymentLink: 'http://insecure.example/pay',
    createdAt: SERVER_TIME,
    updatedAt: SERVER_TIME,
  };
  assert.equal(
    sim.commitBatch(authA, [
      { type: 'create', path: `users/${uidA}/invoices/inv_bad_link`, data: rawBadData },
    ]).allowed,
    false
  );
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/inv_js_link`,
        data: { ...rawBadData, id: 'inv_js_link', paymentLink: 'javascript:alert(1)' },
      },
    ]).allowed,
    false
  );

  // Owner can create payment record under their invoice
  const paymentDoc: DocData = {
    id: 'pay_1',
    ownerId: uidA,
    invoiceId: inv.id,
    amount: 250,
    currency: 'USD',
    method: 'stripe',
    paidAtDate: '2026-12-23',
    reference: 'cs_test_1',
    note: 'Deposit',
    source: 'stripe',
    createdAtIso: '2026-12-23T10:00:00.000Z',
    createdAt: SERVER_TIME,
    updatedAt: SERVER_TIME,
  };
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/${inv.id}/payments/pay_1`,
        data: paymentDoc,
      },
    ]).allowed,
    true
  );

  // Payment updates are immutable (denied)
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'update',
        path: `users/${uidA}/invoices/${inv.id}/payments/pay_1`,
        data: { amount: 1, updatedAt: SERVER_TIME },
      },
    ]).allowed,
    false
  );

  // Zero/negative amount denied
  assert.equal(
    sim.commitBatch(authA, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/${inv.id}/payments/pay_zero`,
        data: { ...paymentDoc, id: 'pay_zero', amount: 0 },
      },
    ]).allowed,
    false
  );

  // Cross-user payment create/delete denied
  assert.equal(
    sim.commitBatch(authB, [
      {
        type: 'create',
        path: `users/${uidA}/invoices/${inv.id}/payments/pay_hijack`,
        data: { ...paymentDoc, id: 'pay_hijack', ownerId: uidB },
      },
    ]).allowed,
    false
  );
  assert.equal(
    sim.commitBatch(authB, [
      { type: 'delete', path: `users/${uidA}/invoices/${inv.id}/payments/pay_1` },
    ]).allowed,
    false
  );
});

test('8. Reusable PayoutProfile vault rules enforce strict verified-owner isolation and key validation', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.ok(rules.includes('function isValidPayoutProfile('));
  assert.ok(rules.includes('match /payoutProfiles/{profileId}'));
  assert.ok(rules.includes('isVerifiedOwner(userId)'));
  assert.ok(rules.includes('isValidPayoutProfile(incoming(), userId, profileId)'));
  assert.ok(rules.includes('resource.data.ownerId == request.auth.uid'));

  // Assert no public or unauthenticated read/write bypass exists near payoutProfiles
  const blockStart = rules.indexOf('match /payoutProfiles/{profileId}');
  assert.ok(blockStart > 0);
  const blockEnd = rules.indexOf('\n      }', blockStart);
  const blockSlice = rules.slice(blockStart, blockEnd > blockStart ? blockEnd : blockStart + 1400);
  assert.ok(!blockSlice.includes('allow read: if true'));
  assert.ok(!blockSlice.includes('allow write: if true'));
  assert.ok(blockSlice.includes('allow get: if isVerifiedOwner(userId)'));
  assert.ok(blockSlice.includes('allow delete: if isVerifiedOwner(userId)'));
});

test('9. Verified owner can clean up orphaned line items and payment docs after parent invoice removal while cross-user delete stays blocked', () => {
  const uidA = 'HbK3vtA6AaTq3a896gPmgKFHlY83';
  const uidB = 'user_other_9';
  const authA: MockAuth = { uid: uidA, token: { email_verified: true } };
  const authB: MockAuth = { uid: uidB, token: { email_verified: true } };
  const persistedTs = new Date('2026-12-23T10:00:00.000Z');
  const sim = createRulesSimulator({
    [`users/${uidA}/invoices/inv_orphan_1/items/item_1`]: {
      id: 'item_1',
      ownerId: uidA,
      invoiceId: 'inv_orphan_1',
      sortOrder: 0,
      description: 'Orphaned line',
      details: '',
      quantity: 1,
      rate: 500,
      createdAt: persistedTs,
      updatedAt: persistedTs,
    },
    [`users/${uidA}/invoices/inv_orphan_1/payments/pay_1`]: {
      id: 'pay_1',
      ownerId: uidA,
      invoiceId: 'inv_orphan_1',
      amount: 500,
      currency: 'USD',
      method: 'bank',
      paidAtDate: '2026-12-23',
      reference: 'WIRE-1',
      note: '',
      source: 'manual',
      createdAtIso: '2026-12-23T10:00:00.000Z',
      createdAt: persistedTs,
      updatedAt: persistedTs,
    },
  });

  // Cross-user delete still denied
  assert.equal(
    sim.commitBatch(authB, [
      { type: 'delete', path: `users/${uidA}/invoices/inv_orphan_1/items/item_1` },
    ]).allowed,
    false
  );
  assert.equal(
    sim.commitBatch(authB, [
      { type: 'delete', path: `users/${uidA}/invoices/inv_orphan_1/payments/pay_1` },
    ]).allowed,
    false
  );

  // Verified owner orphan cleanup succeeds
  assert.equal(
    sim.commitBatch(authA, [
      { type: 'delete', path: `users/${uidA}/invoices/inv_orphan_1/items/item_1` },
      { type: 'delete', path: `users/${uidA}/invoices/inv_orphan_1/payments/pay_1` },
    ]).allowed,
    true
  );
});

test('10. isValidAutomationConfig key cap matches hasOnly allowlist and allows all 18 fields written by saveAutomationConfigToFirestore', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const start = rules.indexOf('function isValidAutomationConfig');
  assert.ok(start > 0, 'isValidAutomationConfig must exist');
  const end = rules.indexOf('\n    }', start);
  const block = rules.slice(start, end);

  const hasOnlyMatch = block.match(/keys\.hasOnly\(\[([\s\S]*?)\]\)/);
  assert.ok(hasOnlyMatch, 'isValidAutomationConfig must define keys.hasOnly([...])');
  const allowedKeys = [...hasOnlyMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.equal(allowedKeys.length, 18, 'Expected 18 allowed AutomationConfig keys');

  const maxMatch = block.match(/keys\.size\(\)\s*<=\s*(\d+)/);
  assert.ok(maxMatch, 'isValidAutomationConfig must define max keys.size()');
  const maxKeys = Number(maxMatch[1]);
  assert.ok(
    maxKeys >= allowedKeys.length,
    `isValidAutomationConfig keys.size() <= ${maxKeys} rejects valid ${allowedKeys.length}-key payloads`
  );

  // Verify every isValid* helper's max keys.size() is >= its keys.hasOnly() count
  const helperBlocks = rules.split(/\n    function /).slice(1);
  for (const hb of helperBlocks) {
    const name = hb.split('(')[0];
    const only = hb.match(/keys\.hasOnly\(\[([\s\S]*?)\]\)/);
    if (!only) continue;
    const count = [...only[1].matchAll(/'([^']+)'/g)].length;
    const exact = hb.match(/keys\.size\(\)\s*==\s*(\d+)/);
    const max = hb.match(/keys\.size\(\)\s*<=\s*(\d+)/);
    if (exact) {
      assert.equal(
        Number(exact[1]),
        count,
        `${name} exact keys.size() == ${exact[1]} must match hasOnly count (${count})`
      );
    }
    if (max) {
      assert.equal(
        Number(max[1]),
        count,
        `${name} max keys.size() <= ${max[1]} must match hasOnly count (${count})`
      );
    }
  }
});
