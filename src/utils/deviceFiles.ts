import { canShareFiles } from './pdfExport';

export interface SaveToDeviceResult {
  method: 'picker' | 'download' | 'cancelled';
}

interface SaveFilePickerWindow {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Saves a Blob directly to the user's device storage.
 * Uses File System Access API (`showSaveFilePicker`) when supported so the user can pick
 * a local folder (Desktop, Documents, iCloud Drive, Android Files), falling back to download.
 */
export async function saveBlobToDeviceStorage(
  blob: Blob,
  filename: string,
  options?: {
    description?: string;
    mimeType?: string;
    extension?: string;
  }
): Promise<SaveToDeviceResult> {
  const pickerWin =
    typeof window !== 'undefined'
      ? (window as unknown as SaveFilePickerWindow)
      : undefined;

  if (typeof pickerWin?.showSaveFilePicker === 'function') {
    try {
      const mimeType = options?.mimeType || blob.type || 'application/octet-stream';
      const extension =
        options?.extension ||
        (filename.includes('.') ? `.${filename.split('.').pop()}` : '.bin');
      const handle = await pickerWin.showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: options?.description || 'Settled File',
            accept: { [mimeType]: [extension] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { method: 'picker' };
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return { method: 'cancelled' };
      }
      // SecurityError inside cross-origin iframes (like preview frames): fall back cleanly to download
    }
  }

  triggerBlobDownload(blob, filename);
  return { method: 'download' };
}

export async function shareAttachedFileViaOsSheet(
  file: File,
  params: { title: string; text: string }
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (!canShareFiles(file)) {
    return 'unsupported';
  }
  try {
    await navigator.share({
      files: [file],
      title: params.title,
      text: params.text,
    });
    return 'shared';
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}
