import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPdfFilename,
  calculateInvoiceTotals,
  calculateInvoiceTotalsFor,
  calculateLineAmount,
  incrementInvoiceNumber,
  validateInvoiceForDispatch,
} from './invoiceMath';
import { createBlankInvoice } from '../data/presets';

test('buildPdfFilename sanitizes invoice numbers cleanly', () => {
  assert.equal(buildPdfFilename('INV-2026/014'), 'INV-2026-014.pdf');
  assert.equal(buildPdfFilename('  '), 'Invoice.pdf');
  assert.equal(buildPdfFilename('INV_001'), 'INV_001.pdf');
});

test('calculateLineAmount handles valid and negative quantities safely', () => {
  assert.equal(calculateLineAmount({ quantity: 2, rate: 450.5 }), 901);
  assert.equal(calculateLineAmount({ quantity: -3, rate: 100 }), 0);
  assert.equal(calculateLineAmount({ quantity: 1.5, rate: 200 }), 300);
});

test('calculateInvoiceTotals applies percentage discount then tax', () => {
  const totals = calculateInvoiceTotals(
    [
      { id: '1', description: 'Reel', details: '', quantity: 2, rate: 500 },
      { id: '2', description: 'Story', details: '', quantity: 1, rate: 200 },
    ],
    'percent',
    10,
    18
  );

  assert.equal(totals.subtotal, 1200);
  assert.equal(totals.discountAmount, 120);
  assert.equal(totals.taxableAmount, 1080);
  assert.equal(totals.taxAmount, 194.4);
  assert.equal(totals.total, 1274.4);
  assert.equal(totals.netPayable, 1274.4);
});

test('calculateInvoiceTotals caps fixed discount at subtotal', () => {
  const totals = calculateInvoiceTotals(
    [{ id: '1', description: 'Consulting', details: '', quantity: 1, rate: 100 }],
    'fixed',
    250,
    10
  );

  assert.equal(totals.subtotal, 100);
  assert.equal(totals.discountAmount, 100);
  assert.equal(totals.taxableAmount, 0);
  assert.equal(totals.taxAmount, 0);
  assert.equal(totals.total, 0);
});

test('calculateInvoiceTotals splits GST into CGST + SGST without penny drift and computes TDS on pre-GST base', () => {
  const inv = createBlankInvoice();
  inv.currency = 'INR';
  inv.items = [{ id: '1', description: 'Brand Shoot', details: '', quantity: 1, rate: 10005 }];
  inv.taxMode = 'gst';
  inv.gstRegime = 'cgst_sgst';
  inv.taxRate = 5; // 5% of 10005 = 500.25 -> CGST 250.13 + SGST 250.12 = 500.25
  inv.tdsEnabled = true;
  inv.tdsRate = 10; // 10% on 10005 (pre-GST) = 1000.50

  const totals = calculateInvoiceTotalsFor(inv);
  assert.equal(totals.taxableAmount, 10005);
  assert.equal(totals.taxAmount, 500.25);
  assert.equal(totals.cgstAmount + totals.sgstAmount, 500.25);
  assert.equal(totals.igstAmount, 0);
  assert.equal(totals.total, 10505.25);
  assert.equal(totals.tdsAmount, 1000.5);
  assert.equal(totals.netPayable, 9504.75);
});

test('calculateInvoiceTotals assigns full GST to IGST for inter-state supplies', () => {
  const totals = calculateInvoiceTotals(
    [{ id: '1', description: 'Retainer', details: '', quantity: 1, rate: 50000 }],
    'percent',
    0,
    18,
    {
      taxMode: 'gst',
      gstRegime: 'igst',
      tdsEnabled: true,
      tdsRate: 2,
    }
  );

  assert.equal(totals.cgstAmount, 0);
  assert.equal(totals.sgstAmount, 0);
  assert.equal(totals.igstAmount, 9000);
  assert.equal(totals.total, 59000);
  assert.equal(totals.tdsAmount, 1000);
  assert.equal(totals.netPayable, 58000);
});

test('incrementInvoiceNumber preserves zero padding', () => {
  assert.equal(incrementInvoiceNumber('INV-001'), 'INV-002');
  assert.equal(incrementInvoiceNumber('INV-2026-019'), 'INV-2026-020');
  assert.equal(incrementInvoiceNumber('CREATOR'), 'CREATOR-2');
});

test('validateInvoiceForDispatch flags missing bank details and empty items', () => {
  const blank = createBlankInvoice();
  const issues = validateInvoiceForDispatch(blank);
  const fields = issues.map((i) => i.field);
  assert.ok(fields.includes('sender'));
  assert.ok(fields.includes('client'));
  assert.ok(fields.includes('bank'));
  assert.ok(fields.includes('items'));
});

