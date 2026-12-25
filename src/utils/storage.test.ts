import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBlankInvoice,
  createGigJobSampleInvoice,
  createInfluencerSampleInvoice,
  createSmallBusinessSampleInvoice,
} from '../data/presets';
import {
  areInvoicesDraftEquivalent,
  hasMeaningfulDraftContent,
  isInvoiceDirtyComparedToSaved,
  isSampleInvoiceId,
  loadDeviceSavedInvoicesForUser,
  loadGuestBankDetails,
  loadGuestSavedInvoices,
  loadScopedDraft,
  loadUnsyncedInvoiceIds,
  mergeDeviceAndRemoteInvoices,
  mergeGuestInvoicesWithRemote,
  parseInvoicesBackup,
  purgeAllUserDraftStorage,
  purgeLegacyGlobalStorage,
  saveDeviceSavedInvoicesForUser,
  saveGuestBankDetails,
  saveScopedDraft,
  saveUnsyncedInvoiceIds,
  serializeInvoicesBackup,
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
  const gigSample = createGigJobSampleInvoice();
  assert.equal(isSampleInvoiceId(creatorSample.id), true);
  assert.equal(isSampleInvoiceId(bizSample.id), true);
  assert.equal(isSampleInvoiceId(gigSample.id), true);
  assert.equal(hasMeaningfulDraftContent(creatorSample), false);
  assert.equal(hasMeaningfulDraftContent(bizSample), false);
  assert.equal(hasMeaningfulDraftContent(gigSample), false);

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

    // Save draft for User A with bank credentials and verify:
    // 1) User B and Guest cannot see it
    // 2) localStorage never receives settled.user.*
    // 3) sessionStorage strips sensitive bank fields completely
    const userADraft = createBlankInvoice();
    userADraft.client.company = 'User A Client';
    userADraft.bank.bankName = 'Mercury Bank';
    userADraft.bank.accountNumber = '9988776655';
    userADraft.bank.routingCode = '021000021';
    userADraft.bank.upiOrHandle = 'maya@okaxis';
    saveScopedDraft({ kind: 'user', uid: 'uid_a' }, userADraft);

    assert.equal(window.localStorage.getItem('settled.user.uid_a.draft.v1'), null);
    const rawSessionDraft = window.sessionStorage.getItem('settled.user.uid_a.draft.v1');
    assert.ok(rawSessionDraft);
    const parsedSessionDraft = JSON.parse(rawSessionDraft);
    assert.equal(parsedSessionDraft.bank.bankName, '');
    assert.equal(parsedSessionDraft.bank.accountNumber, '');
    assert.equal(parsedSessionDraft.bank.routingCode, '');
    assert.equal(parsedSessionDraft.bank.upiOrHandle, '');

    const loadedUserADraft = loadScopedDraft({ kind: 'user', uid: 'uid_a' });
    assert.equal(loadedUserADraft?.client.company, 'User A Client');
    assert.equal(loadedUserADraft?.bank.accountNumber, '');
    assert.equal(loadScopedDraft({ kind: 'user', uid: 'uid_b' }), null);
    assert.equal(loadScopedDraft({ kind: 'guest' }), null);

    // Sign-out cleanup wipes all settled.user.* keys from both localStorage and sessionStorage
    window.localStorage.setItem('settled.user.uid_stale.draft.v1', '{"id":"old"}');
    purgeAllUserDraftStorage();
    assert.equal(window.sessionStorage.getItem('settled.user.uid_a.draft.v1'), null);
    assert.equal(window.localStorage.getItem('settled.user.uid_stale.draft.v1'), null);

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

test('mergeDeviceAndRemoteInvoices keeps unsynced local saves even when remote is empty or older', () => {
  const localUnsynced = createBlankInvoice();
  localUnsynced.id = 'inv_local_unsynced';
  localUnsynced.invoiceNumber = 'INV-901';
  localUnsynced.updatedAt = '2026-12-04T02:00:00.000Z';

  const syncedOlderLocal = createBlankInvoice();
  syncedOlderLocal.id = 'inv_shared';
  syncedOlderLocal.invoiceNumber = 'INV-900';
  syncedOlderLocal.updatedAt = '2026-12-04T01:00:00.000Z';

  const syncedNewerRemote = createBlankInvoice();
  syncedNewerRemote.id = 'inv_shared';
  syncedNewerRemote.invoiceNumber = 'INV-900-REV';
  syncedNewerRemote.updatedAt = '2026-12-04T03:00:00.000Z';

  const sample = createSmallBusinessSampleInvoice();

  const merged = mergeDeviceAndRemoteInvoices(
    [localUnsynced, syncedOlderLocal, sample],
    [syncedNewerRemote],
    ['inv_local_unsynced']
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.id, 'inv_shared');
  assert.equal(merged[0]?.invoiceNumber, 'INV-900-REV');
  assert.equal(merged[1]?.id, 'inv_local_unsynced');
  assert.equal(merged[1]?.invoiceNumber, 'INV-901');
});

test('device invoice cache and unsynced queue persist per UID and survive purgeAllUserDraftStorage', () => {
  withMockBrowserStorage(() => {
    const inv = createBlankInvoice();
    inv.id = 'inv_device_1';
    inv.invoiceNumber = 'INV-104';

    saveDeviceSavedInvoicesForUser('uid_device', [inv, createInfluencerSampleInvoice()]);
    saveUnsyncedInvoiceIds('uid_device', ['inv_device_1', 'inv_device_1']);

    purgeAllUserDraftStorage();

    const loaded = loadDeviceSavedInvoicesForUser('uid_device');
    const unsynced = loadUnsyncedInvoiceIds('uid_device');
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0]?.invoiceNumber, 'INV-104');
    assert.deepEqual(unsynced, ['inv_device_1']);
  });
});

test('serializeInvoicesBackup and parseInvoicesBackup round-trip portable device/iCloud backups', () => {
  const realInv = createBlankInvoice();
  realInv.id = 'inv_backup_1';
  realInv.invoiceNumber = 'INV-777';
  realInv.client.company = 'Nordic Studio';
  const sampleInv = createInfluencerSampleInvoice();

  const json = serializeInvoicesBackup({
    invoices: [realInv, sampleInv],
    bank: realInv.bank,
    sender: realInv.sender,
  });

  const parsed = parseInvoicesBackup(json);
  assert.equal(parsed.invoices.length, 1);
  assert.equal(parsed.invoices[0]?.id, 'inv_backup_1');
  assert.equal(parsed.invoices[0]?.client.company, 'Nordic Studio');

  assert.throws(() => parseInvoicesBackup('{"notInvoices":true}'));
});

test('isInvoiceDirtyComparedToSaved detects partial edits and ignores saved or untouched baselines', () => {
  const blank = createBlankInvoice();
  blank.bank.bankName = 'HDFC';
  // Prefilled blank that hasn't been touched since load is NOT dirty
  assert.equal(isInvoiceDirtyComparedToSaved(blank, [], blank), false);

  // Editing an invoice relative to baseline makes it dirty
  const editedBlank = {
    ...blank,
    client: { ...blank.client, company: 'Kaveri Crafts' },
  };
  assert.equal(isInvoiceDirtyComparedToSaved(editedBlank, [], blank), true);

  // Matching a saved invoice (even if updatedAt differs) is NOT dirty
  const savedCopy = {
    ...editedBlank,
    id: 'inv_saved_1',
    updatedAt: '2026-12-25T10:00:00.000Z',
  };
  const sameAsSaved = {
    ...savedCopy,
    updatedAt: '2026-12-25T11:00:00.000Z',
    exportedAt: '2026-12-25T11:00:00.000Z',
  };
  assert.equal(areInvoicesDraftEquivalent(savedCopy, sameAsSaved), true);
  assert.equal(isInvoiceDirtyComparedToSaved(sameAsSaved, [savedCopy], savedCopy), false);

  // Changing notes/rate on a saved invoice marks it dirty
  const modifiedSaved = {
    ...sameAsSaved,
    notes: 'Updated payment window',
  };
  assert.equal(isInvoiceDirtyComparedToSaved(modifiedSaved, [savedCopy], savedCopy), true);

  // Untouched sample is clean; modified sample becomes dirty
  const sample = createInfluencerSampleInvoice();
  assert.equal(isInvoiceDirtyComparedToSaved(sample, [], sample), false);
  const modifiedSample = {
    ...sample,
    client: { ...sample.client, company: 'Edited Brand' },
  };
  assert.equal(isInvoiceDirtyComparedToSaved(modifiedSample, [], sample), true);
});


