# FolioBill Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Owner Isolation & Email Verification**: Every document under `/users/{userId}` (including `private/{settingsId}`, `invoices/{invoiceId}`, and `invoices/{invoiceId}/items/{itemId}`) belongs exclusively to `userId`. No authenticated user may `get`, `list`, `create`, `update`, or `delete` another user's documents. All writes require `request.auth.token.email_verified == true`.
2. **Identity Integrity & Immutability**: `ownerId` MUST match `request.auth.uid` on create and MUST remain immutable (`incoming().ownerId == existing().ownerId`) on update. `createdAt` MUST equal `request.time` on create and remain immutable on update. `updatedAt` MUST equal `request.time` on both create and update.
3. **Path Variable & Relational Sync**: All `{userId}`, `{settingsId}`, `{invoiceId}`, and `{itemId}` path variables MUST pass `isValidId()`. Every `InvoiceLineItem` under `/users/{userId}/invoices/{invoiceId}/items/{itemId}` MUST reference an existing parent invoice (`exists(...)` or `existsAfter(...)`) whose `ownerId == request.auth.uid`, and `incoming().invoiceId == invoiceId`.
4. **No Unbounded Arrays or Resource Exhaustion**: Line items live in the `/items/{itemId}` subcollection rather than an unbounded array. Every string field has a strict `.size()` upper bound matching `firebase-blueprint.json` (including compressed `logoDataUrl` <= 160,000 chars).
5. **Action-Based Updates & Status Guard**: Invoice updates are split into explicit actions (`updateInvoiceAction`, `updateStatusAction`) with strict `affectedKeys().hasOnly(...)` allowlists. Paid invoices (`existing().status == 'paid'`) lock financial edits to protect historical records, while permitting deletion or duplicating to a new invoice.
6. **PII Isolation & Query Enforcement**: All PII (email, phone, address, bank account numbers) lives inside owner-gated `/users/{userId}` paths. `allow list` on `/users/{userId}/invoices` and `/items` enforces `resource.data.ownerId == request.auth.uid` without `get()`/`exists()` inside list rules.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Read (`get`)**: User B tries to `get(/users/userA/invoices/inv_1)`. -> **PERMISSION_DENIED**
2. **Cross-Tenant List (`list`)**: User B tries to list `/users/userA/invoices`. -> **PERMISSION_DENIED**
3. **Unverified Email Write**: User A with `email_verified: false` tries to create `/users/userA/invoices/inv_1`. -> **PERMISSION_DENIED**
4. **Owner Spoofing on Create**: User A tries to create `/users/userA/invoices/inv_1` with `ownerId: "userB"`. -> **PERMISSION_DENIED**
5. **Shadow Ghost Field Injection**: User A creates an invoice containing an extra field `{ isVerifiedAdmin: true }`. -> **PERMISSION_DENIED** (rejected by `keys().hasOnly(...)`)
6. **ID Poisoning**: User A tries to write `/users/userA/invoices/bad$id..with*chars`. -> **PERMISSION_DENIED** (rejected by `isValidId(invoiceId)`)
7. **Logo / String Exhaustion (Denial of Wallet)**: User A sends `sender.logoDataUrl` of 500,000 chars (> 160,000 max). -> **PERMISSION_DENIED**
8. **Client-Forged Timestamp**: User A creates an invoice with `createdAt: Timestamp(2020-01-01)` instead of `request.time`. -> **PERMISSION_DENIED**
9. **Update-Gap Value Poisoning**: User A updates `status` with a boolean `true` or invalid string `'hacked'`. -> **PERMISSION_DENIED** (rejected by `isValidInvoice(incoming())`)
10. **Terminal Paid Mutation**: User A attempts to mutate `cachedTotal` or `bank` on an invoice whose `existing().status == 'paid'`. -> **PERMISSION_DENIED**
11. **Orphaned Line Item**: User A tries to create `/users/userA/invoices/nonexistent_inv/items/item_1` without a parent invoice. -> **PERMISSION_DENIED**
12. **Immutable Field Tampering**: User A tries to change `ownerId` or `createdAt` during an update on `/users/userA/private/settings`. -> **PERMISSION_DENIED**
