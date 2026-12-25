import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankInvoice } from '../data/presets';
import {
  formatPaymentReceiptText,
  getInvoicePaymentSummary,
  getPaymentLinkHostLabel,
  isValidPaymentLinkInput,
  sanitizePaymentLinkUrl,
} from './payments';

test('sanitizePaymentLinkUrl allows HTTPS only and rejects unsafe schemes or credentials', () => {
  assert.equal(
    sanitizePaymentLinkUrl('https://paypal.me/northstarstudio'),
    'https://paypal.me/northstarstudio'
  );
  assert.equal(sanitizePaymentLinkUrl('http://example.com/pay'), '');
  assert.equal(sanitizePaymentLinkUrl('javascript:alert(1)'), '');
  assert.equal(sanitizePaymentLinkUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizePaymentLinkUrl('https://user:pass@example.com/pay'), '');
  assert.equal(sanitizePaymentLinkUrl(''), '');

  assert.equal(isValidPaymentLinkInput(''), true);
  assert.equal(isValidPaymentLinkInput('https://wise.com/pay/me/studio'), true);
  assert.equal(isValidPaymentLinkInput('http://wise.com/pay/me/studio'), false);
  assert.equal(getPaymentLinkHostLabel('https://paypal.me/northstarstudio'), 'paypal.me');
});

test('getInvoicePaymentSummary computes unpaid, partial, settled, and manually-paid states accurately', () => {
  const base = createBlankInvoice();
  base.currency = 'USD';
  base.items = [
    { id: '1', description: 'Work', details: '', quantity: 1, rate: 1000 },
  ];

  const unpaid = getInvoicePaymentSummary(base);
  assert.equal(unpaid.payableTotal, 1000);
  assert.equal(unpaid.amountPaid, 0);
  assert.equal(unpaid.balanceDue, 1000);
  assert.equal(unpaid.isPartiallyPaid, false);
  assert.equal(unpaid.isFullyPaidByRecords, false);

  const partial = getInvoicePaymentSummary({
    ...base,
    payments: [
      {
        id: 'p1',
        invoiceId: base.id,
        amount: 350,
        currency: 'USD',
        method: 'paypal',
        paidAtDate: '2026-12-20',
        reference: 'PP-123',
        note: 'Deposit',
        source: 'manual',
        createdAtIso: '2026-12-20T10:00:00.000Z',
      },
    ],
  });
  assert.equal(partial.amountPaid, 350);
  assert.equal(partial.balanceDue, 650);
  assert.equal(partial.isPartiallyPaid, true);
  assert.equal(partial.isFullyPaidByRecords, false);

  const settled = getInvoicePaymentSummary({
    ...base,
    payments: [
      {
        id: 'p1',
        invoiceId: base.id,
        amount: 600,
        currency: 'USD',
        method: 'bank',
        paidAtDate: '2026-12-20',
        reference: 'ACH-1',
        note: '',
        source: 'manual',
        createdAtIso: '2026-12-20T10:00:00.000Z',
      },
      {
        id: 'p2',
        invoiceId: base.id,
        amount: 500,
        currency: 'USD',
        method: 'upi',
        paidAtDate: '2026-12-22',
        reference: 'UTR-456',
        note: '',
        source: 'manual',
        createdAtIso: '2026-12-22T10:00:00.000Z',
      },
    ],
  });
  assert.equal(settled.balanceDue, 0);
  assert.equal(settled.isFullyPaidByRecords, true);
  assert.equal(settled.isPartiallyPaid, false);

  const markedPaidNoLedger = getInvoicePaymentSummary({
    ...base,
    status: 'paid',
  });
  assert.equal(markedPaidNoLedger.balanceDue, 0);
  assert.equal(markedPaidNoLedger.amountPaid, 1000);
  assert.equal(markedPaidNoLedger.isFullyPaidByRecords, false);
});

test('formatPaymentReceiptText includes invoice number, method, reference, and remaining balance', () => {
  const inv = createBlankInvoice();
  inv.invoiceNumber = 'INV-2026-09';
  inv.currency = 'USD';
  inv.sender.businessName = 'Northstar Studio';
  inv.client.company = 'Acme Co';
  inv.items = [
    { id: '1', description: 'Brand Kit', details: '', quantity: 1, rate: 1000 },
  ];

  const receipt = formatPaymentReceiptText(
    inv,
    {
      id: 'p1',
      invoiceId: inv.id,
      amount: 400,
      currency: 'USD',
      method: 'paypal',
      paidAtDate: '2026-12-23',
      reference: 'PP_TEST_987',
      note: '40% upfront',
      source: 'manual',
      createdAtIso: '2026-12-23T10:00:00.000Z',
    },
    600
  );

  assert.match(receipt, /INV-2026-09/);
  assert.match(receipt, /Northstar Studio/);
  assert.match(receipt, /Acme Co/);
  assert.match(receipt, /PP_TEST_987/);
  assert.match(receipt, /PayPal/);
  assert.match(receipt, /600/);
});
