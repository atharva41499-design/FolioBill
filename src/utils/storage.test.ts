import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBlankInvoice,
  createInfluencerSampleInvoice,
  createSmallBusinessSampleInvoice,
} from '../data/presets';
import {
  hasMeaningfulDraftContent,
  isSampleInvoiceId,
  loadGuestBankDetails,
  loadGuestSavedInvoices,
  loadScopedDraft,
  mergeGuestInvoicesWithRemote,
  purgeLegacyGlobalStorage,
  saveGuestBankDetails,
  saveScopedDraft,
} from './storage';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function withMockBrowserStorage(fn: () => void) {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  (globalThis as { window?: unknown }).window = {
    localStorage,
    sessionStorage,
  };
  try {
    fn();
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
}

test('createBlankInvoice starts with completely empty bank, sender, client, and payment terms', () => {
  const blank = createBlankInvoice();
  assert.equal(blank.bank.bankName, '');
  assert.equal(blank.bank.accountNumber, '');
  assert.equal(blank.bank.accountHolder, '');
  assert.equal(blank.sender.businessName, '');
  assert.equal(blank.client.name, '');
  assert.equal(blank.client.company, '');
  assert.equal(blank.paymentTerms, '');
  assert.equal(blank.items[0]?.description, '');
  assert.equal(blank.items[0]?.rate, 0);
  assert.equal(hasMeaningfulDraftContent(blank), false);
});

test('hasMeaningfulDraftContent rejects sample invoices and accepts real user edits', () => {
  const creatorSample = createInfluencerSampleInvoice();
  const bizSample = createSmallBusinessSampleInvoice();
  assert.equal(isSampleInvoiceId(creatorSample.id), true);
  assert.equal(isSampleInvoiceId(bizSample.id), true);
  assert.equal(hasMeaningfulDraftContent(creatorSample), false);
  assert.equal(hasMeaningfulDraftContent(bizSample), false);

  const edited = createBlankInvoice();
  edited.client.company = 'Acme Studios';
  assert.equal(hasMeaningfulDraftContent(edited), true);
});

test('purgeLegacyGlobalStorage wipes stale foliobill keys and isolates guest vs Gmail UIDs', () => {
  withMockBrowserStorage(() => {
    window.localStorage.setItem(
      'foliobill.currentDraft.v1',
      JSON.stringify(createInfluencerSampleInvoice())
    );
    window.localStorage.setItem(
      'foliobill.bankDetails.v1',
      JSON.stringify({ bankName: 'Mercury', accountNumber: '123' })
    );

    purgeLegacyGlobalStorage();

    assert.equal(window.localStorage.getItem('foliobill.currentDraft.v1'), null);
    assert.equal(window.localStorage.getItem('foliobill.bankDetails.v1'), null);
    assert.equal(loadGuestBankDetails().bankName, '');
    assert.equal(loadScopedDraft({ kind: 'guest' }), null);

    // Save draft for User A and verify User B and Guest cannot see it
    const userADraft = createBlankInvoice();
    userADraft.client.company = 'User A Client';
    saveScopedDraft({ kind: 'user', uid: 'uid_a' }, userADraft);

    assert.equal(
      loadScopedDraft({ kind: 'user', uid: 'uid_a' })?.client.company,
      'User A Client'
    );
    assert.equal(loadScopedDraft({ kind: 'user', uid: 'uid_b' }), null);
    assert.equal(loadScopedDraft({ kind: 'guest' }), null);

    // Sample previews are never saved to any scope draft
    saveScopedDraft({ kind: 'guest' }, createInfluencerSampleInvoice());
    assert.equal(loadScopedDraft({ kind: 'guest' }), null);

    // Explicit guest bank defaults stay isolated to guest scope
    saveGuestBankDetails({
      ...loadGuestBankDetails(),
      bankName: 'Guest Bank',
    });
    assert.equal(loadGuestBankDetails().bankName, 'Guest Bank');
    assert.equal(loadGuestSavedInvoices().length, 0);
  });
});

test('mergeGuestInvoicesWithRemote filters out any sample IDs', () => {
  const sample = createSmallBusinessSampleInvoice();
  const realGuest = createBlankInvoice();
  realGuest.id = 'inv_real_guest';
  const { toUpload, merged } = mergeGuestInvoicesWithRemote(
    [sample, realGuest],
    []
  );
  assert.equal(toUpload.length, 1);
  assert.equal(toUpload[0].id, 'inv_real_guest');
  assert.equal(merged.length, 1);
});
