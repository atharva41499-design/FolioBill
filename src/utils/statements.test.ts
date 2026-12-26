import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankInvoice } from '../data/presets';
import {
  buildMonthlyStatement,
  buildStatementCsv,
  buildStatementFilename,
  getAvailableStatementMonths,
} from './statements';

test('buildMonthlyStatement separates invoices generated in month from invoices paid in month', () => {
  // Generated in Nov, paid in Dec
  const invNovPaidDec = createBlankInvoice();
  invNovPaidDec.id = 'inv_nov_paid_dec';
  invNovPaidDec.invoiceNumber = 'INV-001';
  invNovPaidDec.issueDate = '2026-11-12';
  invNovPaidDec.dueDate = '2026-11-26';
  invNovPaidDec.currency = 'INR';
  invNovPaidDec.client.company = 'Studio Alpha';
  invNovPaidDec.client.email = 'billing@alpha.in';
  invNovPaidDec.items = [
    { id: '1', description: 'Reel edit', details: '', quantity: 1, rate: 10000 },
  ];
  invNovPaidDec.status = 'paid';
  invNovPaidDec.paidAt = '2026-12-03T10:00:00.000Z';

  // Generated in Dec, partially paid in Dec
  const invDecPartial = createBlankInvoice();
  invDecPartial.id = 'inv_dec_partial';
  invDecPartial.invoiceNumber = 'INV-002';
  invDecPartial.issueDate = '2026-12-05';
  invDecPartial.dueDate = '2026-12-30';
  invDecPartial.currency = 'INR';
  invDecPartial.client.company = 'Studio Alpha';
  invDecPartial.client.email = 'billing@alpha.in';
  invDecPartial.items = [
    { id: '2', description: 'Shoot day', details: '', quantity: 1, rate: 25000 },
  ];
  invDecPartial.status = 'sent';
  invDecPartial.payments = [
    {
      id: 'pay_1',
      invoiceId: 'inv_dec_partial',
      amount: 10000,
      currency: 'INR',
      method: 'upi',
      paidAtDate: '2026-12-06',
      reference: 'UTR123',
      note: 'Advance',
      source: 'manual',
      createdAtIso: '2026-12-06T09:00:00.000Z',
    },
  ];

  // Generated in Dec, unpaid for a second client
  const invDecUnpaid = createBlankInvoice();
  invDecUnpaid.id = 'inv_dec_unpaid';
  invDecUnpaid.invoiceNumber = 'INV-003';
  invDecUnpaid.issueDate = '2026-12-10';
  invDecUnpaid.dueDate = '2026-12-29';
  invDecUnpaid.currency = 'INR';
  invDecUnpaid.client.company = 'Cafe Beta';
  invDecUnpaid.items = [
    { id: '3', description: 'Live set', details: '', quantity: 1, rate: 8000 },
  ];
  invDecUnpaid.status = 'sent';

  const months = getAvailableStatementMonths([
    invNovPaidDec,
    invDecPartial,
    invDecUnpaid,
  ]);
  assert.equal(months.some((m) => m.key === '2026-11'), true);
  assert.equal(months.some((m) => m.key === '2026-12'), true);

  const decStatement = buildMonthlyStatement(
    [invNovPaidDec, invDecPartial, invDecUnpaid],
    { monthKey: '2026-12', nowIso: '2026-12-26T00:00:00.000Z' }
  );

  assert.equal(decStatement.currencySummaries.length, 1);
  const inr = decStatement.currencySummaries[0];
  assert.equal(inr.generatedCount, 2); // INV-002 and INV-003
  assert.equal(inr.totalBilled, 33000);
  assert.equal(inr.paidInMonthCount, 2); // INV-001 (full) + INV-002 (partial)
  assert.equal(inr.fullyPaidInMonthCount, 1); // INV-001 only
  assert.equal(inr.totalCollectedInMonth, 20000); // 10000 + 10000
  assert.equal(inr.generatedBalanceDue, 23000); // 15000 + 8000
  assert.equal(decStatement.clientBreakdown.length, 2);

  // Client filter isolates Studio Alpha accurately
  const alphaKey = 'studio alpha|billing@alpha.in';
  const alphaOnly = buildMonthlyStatement(
    [invNovPaidDec, invDecPartial, invDecUnpaid],
    { monthKey: '2026-12', clientKey: alphaKey, nowIso: '2026-12-26T00:00:00.000Z' }
  );
  assert.equal(alphaOnly.clientLabel, 'Studio Alpha');
  assert.equal(alphaOnly.rows.length, 2);
  assert.equal(alphaOnly.currencySummaries[0].totalCollectedInMonth, 20000);

  const csv = buildStatementCsv(alphaOnly);
  assert.match(csv, /Studio Alpha/);
  assert.match(csv, /MONTHLY SUMMARY BY CURRENCY/);
  assert.match(csv, /INV-001/);
  assert.match(csv, /INV-002/);
  assert.equal(csv.includes('INV-003'), false);

  assert.equal(
    buildStatementFilename(alphaOnly, 'pdf'),
    'settled-statement-2026-12-studio-alpha.pdf'
  );
});
