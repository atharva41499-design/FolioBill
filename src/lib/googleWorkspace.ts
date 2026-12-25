export class WorkspaceAuthExpiredError extends Error {
  constructor(message = 'Google Workspace session expired. Please reconnect your Google account.') {
    super(message);
    this.name = 'WorkspaceAuthExpiredError';
  }
}

export interface GmailDraftResult {
  draftId: string;
  messageId: string;
  gmailDraftUrl: string;
}

function encodeUint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function toBase64Url(input: string | Uint8Array): string {
  const bytes =
    typeof input === 'string' ? new TextEncoder().encode(input) : input;
  return encodeUint8ArrayToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function wrapBase64(b64: string, lineLength = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += lineLength) {
    lines.push(b64.slice(i, i + lineLength));
  }
  return lines.join('\r\n');
}

function sanitizeHeaderText(val: string): string {
  return String(val || '').replace(/[\r\n]+/g, ' ').trim();
}

export function encodeRfc2047Utf8Header(val: string): string {
  const clean = sanitizeHeaderText(val);
  if (!clean) return '';
  // eslint-disable-next-line no-control-regex
  if (!/[^\x20-\x7E]/.test(clean)) {
    return clean;
  }
  const utf8Bytes = new TextEncoder().encode(clean);
  const words: string[] = [];
  // Split by UTF-8 byte boundaries <= 45 bytes (~60 Base64 chars) so each encoded-word stays <= 75 chars (RFC 2047)
  let chunkBytes: number[] = [];
  for (const ch of clean) {
    const chBytes = new TextEncoder().encode(ch);
    if (chunkBytes.length + chBytes.length > 42 && chunkBytes.length > 0) {
      words.push(`=?UTF-8?B?${encodeUint8ArrayToBase64(new Uint8Array(chunkBytes))}?=`);
      chunkBytes = [];
    }
    for (let i = 0; i < chBytes.length; i += 1) {
      chunkBytes.push(chBytes[i]);
    }
  }
  if (chunkBytes.length > 0 || utf8Bytes.length === 0) {
    words.push(`=?UTF-8?B?${encodeUint8ArrayToBase64(new Uint8Array(chunkBytes))}?=`);
  }
  return words.join(' ');
}

function sanitizeFilenameForHeader(val: string): string {
  return String(val || 'invoice.pdf').replace(/["\r\n\\/]+/g, '_');
}

/**
 * Encodes an RFC 2822 multipart/mixed email with a real PDF attachment.
 */
export function buildMimeMessageWithPdf(params: {
  to: string;
  subject: string;
  body: string;
  pdfFilename: string;
  pdfBytes: Uint8Array;
}): string {
  const boundary = `settled_boundary_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const safeTo = encodeRfc2047Utf8Header(params.to);
  const safeSubject = encodeRfc2047Utf8Header(params.subject);
  const safeFilename = sanitizeFilenameForHeader(params.pdfFilename);
  const bodyBase64 = wrapBase64(
    encodeUint8ArrayToBase64(new TextEncoder().encode(params.body || ''))
  );
  const pdfBase64 = wrapBase64(encodeUint8ArrayToBase64(params.pdfBytes));

  const lines = [
    ...(safeTo ? [`To: ${safeTo}`] : []),
    `Subject: ${safeSubject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    bodyBase64,
    '',
    `--${boundary}`,
    `Content-Type: application/pdf; name="${safeFilename}"`,
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: attachment; filename="${safeFilename}"`,
    '',
    pdfBase64,
    '',
    `--${boundary}--`,
  ];

  return lines.join('\r\n');
}

async function assertGoogleResponseOk(res: Response, fallbackMsg: string) {
  if (res.ok) return;
  if (res.status === 401) {
    throw new WorkspaceAuthExpiredError();
  }
  let detail = fallbackMsg;
  try {
    const errJson = (await res.json()) as {
      error?: { message?: string };
    };
    if (errJson?.error?.message) {
      detail = errJson.error.message;
    }
  } catch {
    // ignore parse failures
  }
  throw new Error(detail);
}

export async function createGmailDraftWithAttachment(
  accessToken: string,
  params: {
    to: string;
    subject: string;
    body: string;
    pdfFilename: string;
    pdfBlob: Blob;
  }
): Promise<GmailDraftResult> {
  const pdfBytes = new Uint8Array(await params.pdfBlob.arrayBuffer());
  const mime = buildMimeMessageWithPdf({
    to: params.to,
    subject: params.subject,
    body: params.body,
    pdfFilename: params.pdfFilename,
    pdfBytes,
  });
  const raw = toBase64Url(mime);

  const res = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: { raw },
      }),
    }
  );
  await assertGoogleResponseOk(
    res,
    'Could not create a Gmail draft with your PDF attachment.'
  );
  const json = (await res.json()) as {
    id?: string;
    message?: { id?: string };
  };
  const draftId = json.id || '';
  const messageId = json.message?.id || '';
  return {
    draftId,
    messageId,
    gmailDraftUrl: messageId
      ? `https://mail.google.com/mail/u/0/#drafts?compose=${encodeURIComponent(
          messageId
        )}`
      : 'https://mail.google.com/mail/u/0/#drafts',
  };
}

export async function sendGmailWithAttachment(
  accessToken: string,
  params: {
    to: string;
    subject: string;
    body: string;
    pdfFilename: string;
    pdfBlob: Blob;
  }
): Promise<{ messageId: string }> {
  const pdfBytes = new Uint8Array(await params.pdfBlob.arrayBuffer());
  const mime = buildMimeMessageWithPdf({
    to: params.to,
    subject: params.subject,
    body: params.body,
    pdfFilename: params.pdfFilename,
    pdfBytes,
  });
  const raw = toBase64Url(mime);

  const res = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    }
  );
  await assertGoogleResponseOk(
    res,
    'Could not send the Gmail message with your PDF attachment.'
  );
  const json = (await res.json()) as { id?: string };
  return { messageId: json.id || '' };
}
