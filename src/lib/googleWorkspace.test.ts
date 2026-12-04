import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMimeMessageWithPdf, toBase64Url } from './googleWorkspace';

test('buildMimeMessageWithPdf builds RFC 2822 multipart/mixed email with PDF attachment', () => {
  const fakePdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]); // %PDF-1.4
  const mime = buildMimeMessageWithPdf({
    to: 'client@brand.com',
    subject: 'Invoice INV-009 — $1,200.00',
    body: 'Hi Elena,\n\nPlease find attached Invoice INV-009.',
    pdfFilename: 'Settled_INV-009.pdf',
    pdfBytes: fakePdf,
  });

  assert.ok(mime.includes('To: client@brand.com'));
  assert.ok(mime.includes('Subject: Invoice INV-009 — $1,200.00'));
  assert.ok(mime.includes('Content-Type: multipart/mixed; boundary="settled_boundary_'));
  assert.ok(mime.includes('Content-Type: text/plain; charset="UTF-8"'));
  assert.ok(mime.includes('Content-Type: application/pdf; name="Settled_INV-009.pdf"'));
  assert.ok(mime.includes('Content-Disposition: attachment; filename="Settled_INV-009.pdf"'));
  assert.ok(mime.includes('JVBERi0xLjQ='));

  const encoded = toBase64Url(mime);
  assert.ok(!encoded.includes('+'));
  assert.ok(!encoded.includes('/'));
  assert.ok(!encoded.includes('='));
});
