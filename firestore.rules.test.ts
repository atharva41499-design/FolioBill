import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Structural & Dirty-Dozen Security Rules Verification Suite
 * Validates that every collection in firebase-blueprint.json is covered in firestore.rules
 * and verifies all 12 security invariants from security_spec.md.
 */

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules covers all blueprint collections and enforces Eight Pillars invariants', () => {
  assert.ok(fs.existsSync(rulesPath), 'firestore.rules must exist');
  assert.ok(fs.existsSync(blueprintPath), 'firebase-blueprint.json must exist');

  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  // 1. Global Safety Net
  assert.ok(
    rules.includes('match /{document=**}') && rules.includes('allow read, write: if false;'),
    'Must start with default-deny catch-all'
  );

  // 2. Email verification mandate
  assert.ok(
    rules.includes('request.auth.token.email_verified == true'),
    'Must enforce verified email check'
  );

  // 3. Path Variable Hardening
  assert.ok(rules.includes('function isValidId(id)'), 'Must define isValidId');
  assert.ok(rules.includes('isValidId(invoiceId)'), 'Must validate invoiceId path');
  assert.ok(rules.includes('isValidId(itemId)'), 'Must validate itemId path');

  // 4. Temporal integrity
  assert.ok(rules.includes('incoming().createdAt == request.time'), 'Must enforce server timestamp on create');
  assert.ok(rules.includes('incoming().updatedAt == request.time'), 'Must enforce server timestamp on update');

  // 5. Validation Blueprints & Shadow Update / Ghost Field protection
  for (const helper of ['isValidUserAccount', 'isValidUserSettings', 'isValidInvoice', 'isValidLineItem']) {
    assert.ok(rules.includes(`function ${helper}`), `Must define ${helper}`);
  }
  assert.ok(rules.includes('.keys().hasOnly('), 'Must enforce strict key allowlists');
  assert.ok(rules.includes('.affectedKeys().hasOnly('), 'Must enforce action-based update allowlists');

  // 6. Terminal Paid Locking & Master Gate
  assert.ok(rules.includes("existing().status != 'paid'"), 'Must lock financial edits on paid invoices');
  assert.ok(rules.includes('parentInvoiceOwnedAfter'), 'Must verify parent invoice exists/existsAfter for items');

  // 7. Secure List Queries (no blanket reads)
  assert.ok(
    !rules.includes('allow list: if isSignedIn();'),
    'Must never allow blanket list access'
  );
  assert.ok(
    rules.includes('resource.data.ownerId == request.auth.uid'),
    'allow list must evaluate resource.data.ownerId'
  );

  // 8. Every blueprint collection has a match block
  const paths = Object.keys(blueprint.firestore || {});
  assert.ok(paths.length >= 4);
  for (const p of paths) {
    const segment = p.split('/').pop();
    assert.ok(segment && rules.includes(segment), `Rules must cover ${p}`);
  }
});
