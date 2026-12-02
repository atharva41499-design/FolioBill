import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpiPaymentUri,
  extractUpiId,
  generateUpiQrDataUrl,
  getCachedQrDataUrl,
} from './upiQr';

test('extractUpiId extracts valid NPCI UPI VPAs and ignores email addresses', () => {
  assert.equal(extractUpiId('maya@okaxis'), 'maya@okaxis');
  assert.equal(extractUpiId('UPI: 9876543210@YBL (GPay)'), '9876543210@ybl');
  assert.equal(extractUpiId('maya@gmail.com'), null);
  assert.equal(extractUpiId('paypal.me/mayalin'), null);
  assert.equal(extractUpiId(''), null);
});

test('buildUpiPaymentUri encodes exact INR net payable amount and omits am for non-INR currencies', () => {
  const inrUri = buildUpiPaymentUri({
    upiId: 'maya@okaxis',
    payeeName: 'Maya Lin Studio',
    amount: 10800,
    currency: 'INR',
    invoiceNumber: 'INV-101',
  });
  assert.ok(inrUri.startsWith('upi://pay?'));
  assert.ok(inrUri.includes('pa=maya%40okaxis'));
  assert.ok(inrUri.includes('am=10800.00'));
  assert.ok(inrUri.includes('cu=INR'));

  const usdUri = buildUpiPaymentUri({
    upiId: 'maya@okaxis',
    payeeName: 'Maya Lin Studio',
    amount: 500,
    currency: 'USD',
    invoiceNumber: 'INV-102',
  });
  assert.ok(!usdUri.includes('am='));
});

test('generateUpiQrDataUrl produces a PNG data URL and caches it synchronously', async () => {
  const uri = buildUpiPaymentUri({
    upiId: 'maya@okaxis',
    payeeName: 'Maya Lin',
    amount: 5000,
    currency: 'INR',
    invoiceNumber: 'INV-103',
  });
  const dataUrl = await generateUpiQrDataUrl(uri);
  assert.ok(dataUrl.startsWith('data:image/png;base64,'));
  assert.equal(getCachedQrDataUrl(uri), dataUrl);
});
