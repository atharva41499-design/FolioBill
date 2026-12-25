import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMimeMessageWithPdf,
  encodeRfc2047Utf8Header,
} from './googleWorkspace';

test('encodeRfc2047Utf8Header leaves plain ASCII intact and RFC 2047 encodes non-ASCII UTF-8', () => {
  assert.equal(
    encodeRfc2047Utf8Header('Friendly Reminder: Invoice INV-001 - Rs. 1,500.00'),
    'Friendly Reminder: Invoice INV-001 - Rs. 1,500.00'
  );

  const encoded = encodeRfc2047Utf8Header('Invoice INV-001 — ₹1,500.00');
  assert.ok(encoded.startsWith('=?UTF-8?B?'));
  assert.ok(encoded.endsWith('?='));
  assert.ok(!encoded.includes('—'));
  assert.ok(!encoded.includes('₹'));

  const decodedText = encoded
    .split(/\s+/)
    .map((word) => {
      const m = /^=\?UTF-8\?B\?(.+)\?=$/.exec(word);
      assert.ok(m, `Expected RFC 2047 word, got ${word}`);
      return Buffer.from(m[1], 'base64').toString('utf8');
    })
    .join('');
  assert.equal(decodedText, 'Invoice INV-001 — ₹1,500.00');
});

test('buildMimeMessageWithPdf encodes non-ASCII Subject safely while preserving ASCII headers', () => {
  const mime = buildMimeMessageWithPdf({
    to: 'client@example.com',
    subject: 'Friendly Reminder: INV-001 — ₹500.00',
    body: 'Hi there — total ₹500.00',
    pdfFilename: 'INV-001.pdf',
    pdfBytes: new TextEncoder().encode('%PDF-1.4 sample'),
  });

  const subjectLine = mime
    .split('\r\n')
    .find((line) => line.startsWith('Subject: '));
  assert.ok(subjectLine);
  assert.ok(subjectLine.includes('=?UTF-8?B?'));
  assert.ok(!subjectLine.includes('â'));
  assert.ok(!subjectLine.includes('₹'));
});
