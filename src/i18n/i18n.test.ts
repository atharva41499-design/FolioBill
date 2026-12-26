import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankInvoice } from '../data/presets';
import { encodeRfc2047Utf8Header } from '../lib/googleWorkspace';
import { DEFAULT_AUTOMATION_CONFIG, resolveFollowUpMessages } from '../utils/automation';
import {
  buildEmailDispatchPayload,
  buildOpenInvoiceReminderPayloads,
  buildSmsDispatchPayload,
  buildWhatsAppDispatchPayload,
} from '../utils/contactExtractor';
import { calculateInvoiceTotalsFor } from '../utils/invoiceMath';
import { LANGUAGE_OPTIONS, type AppLanguage } from './languages';
import { MESSAGE_TEMPLATES } from './messages';
import { TRANSLATIONS } from './translations';

const EXPECTED_LANGUAGES: AppLanguage[] = [
  'en',
  'hi',
  'mr',
  'bn',
  'kn',
  'ta',
  'te',
  'ml',
  'or',
  'gu',
  'mwr',
];

function makeSampleInrInvoice() {
  const base = createBlankInvoice();
  return {
    ...base,
    id: 'inv_lang_test',
    invoiceNumber: 'INV-101',
    currency: 'INR' as const,
    issueDate: '2026-12-26',
    dueDate: '2027-01-05',
    projectTitle: 'Festival Stage Sound',
    sender: {
      ...base.sender,
      businessName: 'SoundCrew',
      email: 'desk@soundcrew.in',
    },
    client: {
      ...base.client,
      name: 'Client Team',
      company: 'Stage Venue',
      email: 'accounts@stagevenue.in',
      phone: '+91 98765 43210',
    },
    paymentLink: 'https://razorpay.me/@soundcrew',
    items: [
      {
        id: 'line-1',
        description: 'Live stage audio mix',
        details: 'Two hour set',
        quantity: 1,
        rate: 15000,
      },
    ],
  };
}

test('includes all 11 requested languages with non-empty UI dictionaries', () => {
  const codes = LANGUAGE_OPTIONS.map((o) => o.code);
  assert.deepEqual(codes, EXPECTED_LANGUAGES);

  for (const code of EXPECTED_LANGUAGES) {
    const dict = TRANSLATIONS[code];
    assert.ok(dict, `Missing translation dictionary for ${code}`);
    assert.ok(dict.landing.heroHeadline.trim().length > 0);
    assert.ok(dict.landing.footerMadeInIndia.trim().length > 0);
    assert.ok(dict.nav.overview.trim().length > 0);
    assert.ok(dict.overview.totalBilled.trim().length > 0);
    assert.ok(dict.followups.messageLanguage.trim().length > 0);
    assert.ok(dict.statements.title.trim().length > 0);
  }
});

test('generates clean localized email, WhatsApp, SMS, and reminder payloads for all 11 languages', () => {
  const inv = makeSampleInrInvoice();
  const totals = calculateInvoiceTotalsFor(inv);
  const seenReminderSubjects = new Set<string>();

  for (const code of EXPECTED_LANGUAGES) {
    assert.ok(MESSAGE_TEMPLATES[code], `Missing message templates for ${code}`);

    const email = buildEmailDispatchPayload(inv, totals, inv.client.email, code);
    const wa = buildWhatsAppDispatchPayload(inv, totals, '919876543210', code);
    const sms = buildSmsDispatchPayload(inv, totals, '919876543210', code);
    const reminder = buildOpenInvoiceReminderPayloads(inv, '91', 'Thank you for your time.', code);
    const resolved = resolveFollowUpMessages(inv, DEFAULT_AUTOMATION_CONFIG, '91', code);

    for (const text of [
      email.subject,
      email.body,
      wa.message,
      sms.message,
      reminder.subject,
      reminder.reminderText,
      reminder.smsMessage,
      resolved.subject,
      resolved.emailBody,
      resolved.whatsappBody,
      resolved.smsBody,
    ]) {
      assert.ok(text.trim().length > 0, `Empty payload text for ${code}`);
      assert.equal(text.includes('{{'), false, `Unreplaced token in ${code}: ${text}`);
      assert.equal(text.includes('}}'), false, `Unreplaced token in ${code}: ${text}`);
    }

    // Subject hygiene: no raw rupee glyph or em-dash/en-dash
    for (const subj of [email.subject, reminder.subject, resolved.subject]) {
      assert.equal(subj.includes('₹'), false, `Raw rupee glyph in subject for ${code}: ${subj}`);
      assert.equal(/[—–]/.test(subj), false, `Long dash in subject for ${code}: ${subj}`);
      assert.ok(subj.includes('Rs.'), `Expected ASCII Rs. in subject for ${code}: ${subj}`);

      // RFC 2047 UTF-8 header encoding must stay ASCII-clean
      const encoded = encodeRfc2047Utf8Header(subj);
      // eslint-disable-next-line no-control-regex
      assert.equal(/[^\x20-\x7E]/.test(encoded), false, `Unencoded non-ASCII header for ${code}`);
    }

    assert.ok(wa.whatsappHref.startsWith('https://wa.me/919876543210?text='));
    assert.ok(sms.smsHref.startsWith('sms:+919876543210'));

    seenReminderSubjects.add(reminder.subject);
  }

  // Every language should produce a genuinely distinct localized reminder subject
  assert.equal(seenReminderSubjects.size, EXPECTED_LANGUAGES.length);
});

test('keeps Marwari phrasing distinct from Hindi', () => {
  const inv = makeSampleInrInvoice();
  const hi = buildOpenInvoiceReminderPayloads(inv, '91', '', 'hi');
  const mwr = buildOpenInvoiceReminderPayloads(inv, '91', '', 'mwr');
  assert.notEqual(hi.reminderText, mwr.reminderText);
  assert.ok(mwr.reminderText.includes('राम राम'));
});
