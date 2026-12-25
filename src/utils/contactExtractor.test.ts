import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmailDispatchPayload,
  buildOpenInvoiceReminderPayloads,
  buildSmsDispatchPayload,
  buildSmsHref,
  buildWhatsAppDispatchPayload,
  extractContactSnippet,
  extractContactsFromInvoice,
  normalizePhoneForWhatsApp,
} from './contactExtractor';
import { createBlankInvoice } from '../data/presets';
import { calculateInvoiceTotals } from './invoiceMath';

test('extractContactsFromInvoice identifies emails across client and notes fields with priority', () => {
  const inv = createBlankInvoice();
  inv.client.address = '45 Crosby St, Billing: ap@brandstudio.io';
  inv.notes = 'CC producer@agency.co if needed. Call +1 (415) 555-0192 on WhatsApp.';

  const result = extractContactsFromInvoice(inv, '1');
  assert.equal(result.emails.length, 2);
  assert.equal(result.primaryEmail, 'ap@brandstudio.io');
  assert.equal(result.emails[1].email, 'producer@agency.co');
  assert.equal(result.primaryPhone?.e164Digits, '14155550192');
});

test('extractContactsFromInvoice avoids treating ISO dates as phone numbers', () => {
  const inv = createBlankInvoice();
  inv.notes = 'Delivered on 2026-12-02. Invoice reference #99102.';

  const result = extractContactsFromInvoice(inv, '1');
  assert.equal(result.phones.length, 0);
});

test('normalizePhoneForWhatsApp handles 10-digit local and international numbers', () => {
  assert.deepEqual(normalizePhoneForWhatsApp('9876543210', '91'), {
    e164Digits: '919876543210',
    formatted: '+919876543210',
  });
  assert.deepEqual(normalizePhoneForWhatsApp('+44 7700 900077', '1'), {
    e164Digits: '447700900077',
    formatted: '+44 7700 900077',
  });
  assert.equal(normalizePhoneForWhatsApp('2026-12-02', '1'), null);
});

test('extractContactSnippet pulls email, phone, and company hint from pasted brief', () => {
  const snippet = extractContactSnippet(
    'Lumen Skincare\nSarah Jenkins - sarah@lumenskincare.com\nWhatsApp: +1 310-555-0188'
  );
  assert.equal(snippet.email, 'sarah@lumenskincare.com');
  assert.equal(snippet.phone, '+1 310-555-0188');
  assert.equal(snippet.companyOrName, 'Lumen Skincare');
});

test('buildEmailDispatchPayload and buildWhatsAppDispatchPayload generate concise cover notes referencing attached invoice', () => {
  const inv = createBlankInvoice();
  inv.invoiceNumber = 'INV-007';
  inv.sender.businessName = 'Studio Maya';
  inv.client.name = 'Alex';
  inv.items = [{ id: '1', description: 'UGC Reel', details: '', quantity: 1, rate: 750 }];

  const totals = calculateInvoiceTotals(inv.items, 'percent', 0, 0);
  const email = buildEmailDispatchPayload(inv, totals, 'alex@brand.com');
  const wa = buildWhatsAppDispatchPayload(inv, totals, '14155550192');

  assert.ok(email.mailtoHref.startsWith('mailto:alex%40brand.com?'));
  assert.ok(email.gmailHref.includes('mail.google.com'));
  assert.ok(email.body.includes('$750.00'));
  assert.ok(email.body.includes('attached'));
  assert.ok(!email.body.includes('1. UGC Reel'));

  assert.ok(wa.whatsappHref.startsWith('https://wa.me/14155550192?text='));
  assert.ok(wa.message.includes('INV-007'));
  assert.ok(wa.message.includes('$750.00'));
});

test('buildOpenInvoiceReminderPayloads formats follow-up links for open invoices', () => {
  const inv = createBlankInvoice();
  inv.invoiceNumber = 'INV-099';
  inv.client.name = 'Elena';
  inv.client.email = 'elena@brand.com';
  inv.client.phone = '+1 310 555 0198';
  inv.items = [{ id: '1', description: 'Campaign', details: '', quantity: 1, rate: 1200 }];

  const reminder = buildOpenInvoiceReminderPayloads(inv, '1', 'Checking in before EOM.');
  assert.equal(reminder.recipientEmail, 'elena@brand.com');
  assert.equal(reminder.recipientPhone?.e164Digits, '13105550198');
  assert.ok(reminder.subject.includes('INV-099'));
  assert.ok(reminder.reminderText.includes('$1,200.00'));
  assert.ok(reminder.reminderText.includes('Checking in before EOM.'));
  assert.ok(reminder.whatsappHref.startsWith('https://wa.me/13105550198?text='));
});

test('dispatch and reminder payloads quote net payable amount when TDS applies', () => {
  const inv = createBlankInvoice();
  inv.currency = 'INR';
  inv.invoiceNumber = 'INV-208';
  inv.sender.businessName = 'Kiran Studio';
  inv.client.name = 'Aarav';
  inv.client.email = 'aarav@brand.in';
  inv.taxMode = 'gst';
  inv.gstRegime = 'cgst_sgst';
  inv.taxRate = 18;
  inv.tdsEnabled = true;
  inv.tdsRate = 10;
  inv.items = [{ id: '1', description: 'Production', details: '', quantity: 1, rate: 10000 }];

  // Base 10,000 + 18% GST (1,800) = 11,800 gross; less 10% TDS (1,000) = 10,800 net
  const reminder = buildOpenInvoiceReminderPayloads(inv, '91');
  assert.ok(reminder.subject.includes('10,800.00'));
  assert.ok(reminder.subject.includes('Rs. '));
  assert.ok(!reminder.subject.includes('₹'));
  assert.ok(!reminder.subject.includes('—'));

  const totals = calculateInvoiceTotals(inv.items, 'percent', 0, inv.taxRate, {
    taxMode: inv.taxMode,
    gstRegime: inv.gstRegime,
    tdsEnabled: inv.tdsEnabled,
    tdsRate: inv.tdsRate,
  });
  const email = buildEmailDispatchPayload(inv, totals, 'aarav@brand.in');
  assert.ok(email.subject.includes('Rs. 10,800.00'));
  assert.ok(!email.subject.includes('₹'));
  assert.ok(!email.subject.includes('—'));
});

test('buildSmsHref and buildSmsDispatchPayload produce platform-clean SMS links', () => {
  const inv = createBlankInvoice();
  inv.currency = 'INR';
  inv.invoiceNumber = 'INV-311';
  inv.sender.businessName = 'Plated';
  inv.client.name = 'Asmi';
  inv.items = [{ id: '1', description: 'Reel', details: '', quantity: 1, rate: 5000 }];
  const totals = calculateInvoiceTotals(inv.items, 'percent', 0, 0);

  const sms = buildSmsDispatchPayload(inv, totals, '919876543210');
  assert.equal(sms.phoneDigits, '919876543210');
  assert.ok(sms.message.includes('Rs. 5,000.00'));
  assert.ok(sms.smsHref.startsWith('sms:+919876543210?body='));
  assert.ok(buildSmsHref('919876543210', 'Hi', 'ios').startsWith('sms:+919876543210&body='));
  assert.ok(buildSmsHref('', 'Hi', 'standard').startsWith('sms:?body='));
});

