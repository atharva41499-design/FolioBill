export class WorkspaceAuthExpiredError extends Error {
  constructor(message = 'Google Workspace session expired. Please reconnect your Google account.') {
    super(message);
    this.name = 'WorkspaceAuthExpiredError';
  }
}

export interface DriveUploadResult {
  fileId: string;
  name: string;
  webViewLink: string;
  updatedExisting: boolean;
}

export interface GmailDraftResult {
  draftId: string;
  messageId: string;
  gmailDraftUrl: string;
}

const DRIVE_FOLDER_NAME = 'Settled Invoices';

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
  const safeTo = sanitizeHeaderText(params.to);
  const safeSubject = sanitizeHeaderText(params.subject);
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

export async function findOrCreateSettledDriveFolder(
  accessToken: string
): Promise<string> {
  const q = encodeURIComponent(
    `name = '${DRIVE_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  await assertGoogleResponseOk(
    searchRes,
    'Could not look up your Google Drive folder.'
  );
  const searchJson = (await searchRes.json()) as {
    files?: Array<{ id: string; name: string }>;
  };
  if (searchJson.files && searchJson.files.length > 0) {
    return searchJson.files[0].id;
  }

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  await assertGoogleResponseOk(
    createRes,
    'Could not create the Settled Invoices folder in Google Drive.'
  );
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function findExistingDriveFile(
  accessToken: string,
  folderId: string,
  filename: string
): Promise<{ id: string; name: string; webViewLink?: string } | null> {
  const escapedName = filename.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const q = encodeURIComponent(
    `name = '${escapedName}' and '${folderId}' in parents and trashed = false`
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)&spaces=drive`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  await assertGoogleResponseOk(res, 'Could not inspect Google Drive files.');
  const json = (await res.json()) as {
    files?: Array<{ id: string; name: string; webViewLink?: string }>;
  };
  return json.files?.[0] ?? null;
}

export async function uploadBlobToGoogleDrive(
  accessToken: string,
  params: {
    folderId: string;
    filename: string;
    mimeType: string;
    blob: Blob;
    existingFileId?: string;
  }
): Promise<DriveUploadResult> {
  const boundary = `settled_drive_${Date.now().toString(36)}`;
  const metadata = params.existingFileId
    ? { name: params.filename, mimeType: params.mimeType }
    : {
        name: params.filename,
        mimeType: params.mimeType,
        parents: [params.folderId],
      };

  const fileBuffer = await params.blob.arrayBuffer();
  const encoder = new TextEncoder();
  const preamble = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
      metadata
    )}\r\n--${boundary}\r\nContent-Type: ${params.mimeType}\r\n\r\n`
  );
  const closing = encoder.encode(`\r\n--${boundary}--`);
  const multipartBlob = new Blob([preamble, fileBuffer, closing], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const url = params.existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        params.existingFileId
      )}?uploadType=multipart&fields=id,name,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';

  const res = await fetch(url, {
    method: params.existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBlob,
  });

  await assertGoogleResponseOk(
    res,
    'Could not save the file to Google Drive.'
  );
  const uploaded = (await res.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };
  return {
    fileId: uploaded.id,
    name: uploaded.name || params.filename,
    webViewLink:
      uploaded.webViewLink ||
      `https://drive.google.com/file/d/${uploaded.id}/view`,
    updatedExisting: Boolean(params.existingFileId),
  };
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
