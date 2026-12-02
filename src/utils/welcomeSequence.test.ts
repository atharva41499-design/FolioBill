import test from 'node:test';
import assert from 'node:assert/strict';
import { getWelcomeTimings } from './welcomeSequence';
import { mergeGuestInvoicesWithRemote } from './storage';
import { createBlankInvoice } from '../data/presets';

test('first-time welcome sequence begins after ~700ms quiet period and reveals scenes sequentially', () => {
  const t = getWelcomeTimings('first', false);
  assert.equal(t.mode, 'first');
  assert.equal(t.brand.delay, 0.7);
  assert.ok(t.brand.duration >= 1.2 && t.brand.duration <= 1.4);
  assert.ok(t.subtitle.delay > t.brand.delay);
  assert.ok(t.divider.delay > t.subtitle.delay);
  assert.ok(t.headline.delay > t.divider.delay);
  assert.ok(t.copy.delay >= t.headline.delay + t.headline.duration);
  assert.ok(t.actions.delay > t.copy.delay);
  assert.ok(t.footer.delay >= t.actions.delay);
  assert.equal(t.actionsInteractableMs, Math.round(t.actions.delay * 1000));
});

test('returning visitors receive a significantly faster entrance', () => {
  const first = getWelcomeTimings('first', false);
  const returning = getWelcomeTimings('returning', false);
  assert.equal(returning.mode, 'returning');
  assert.ok(returning.totalDurationMs < first.totalDurationMs / 4);
  assert.ok(returning.actionsInteractableMs < 600);
});

test('reduced-motion or skipped mode resolves immediately with zero delay', () => {
  const instant = getWelcomeTimings('first', true);
  assert.equal(instant.mode, 'instant');
  assert.equal(instant.brand.delay, 0);
  assert.equal(instant.actions.delay, 0);
  assert.equal(instant.actionsInteractableMs, 0);
});

test('mergeGuestInvoicesWithRemote preserves guest invoices without overwriting remote ones', () => {
  const guestOnly = createBlankInvoice();
  guestOnly.id = 'inv_guest_1';
  guestOnly.invoiceNumber = 'INV-101';
  guestOnly.updatedAt = '2026-12-02T12:00:00.000Z';

  const shared = createBlankInvoice();
  shared.id = 'inv_shared';
  shared.invoiceNumber = 'INV-102';
  shared.updatedAt = '2026-12-02T11:00:00.000Z';

  const remoteShared = { ...shared, status: 'paid' as const };

  const { toUpload, merged } = mergeGuestInvoicesWithRemote(
    [guestOnly, shared],
    [remoteShared]
  );

  assert.equal(toUpload.length, 1);
  assert.equal(toUpload[0].id, 'inv_guest_1');
  assert.equal(merged.length, 2);
  assert.equal(merged.find((i) => i.id === 'inv_shared')?.status, 'paid');
});
