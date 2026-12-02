const SUPPORTED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
]);

const MAX_RAW_FILE_BYTES = 12 * 1024 * 1024; // 12 MB upload ceiling
const MAX_STORED_DATA_URL_LENGTH = 150_000; // Fits cleanly under Firestore rule cap (160,000 chars)
const TARGET_MAX_DIMENSION = 360;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode logo image.'));
    img.src = src;
  });
}

/**
 * Validates, resizes, and compresses a user-uploaded logo into a crisp data URL
 * that fits safely inside localStorage and Firestore document limits.
 */
export async function processLogoFile(file: File): Promise<string> {
  if (!file) {
    throw new Error('No file was selected.');
  }

  const mime = file.type.toLowerCase();
  if (mime && !SUPPORTED_MIME_TYPES.has(mime)) {
    throw new Error('Please upload a PNG, JPG, WebP, or SVG logo.');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Logo image must be smaller than 12 MB.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  // Keep small SVGs crisp without rasterizing
  if (mime === 'image/svg+xml' && rawDataUrl.length <= MAX_STORED_DATA_URL_LENGTH) {
    return rawDataUrl;
  }

  const img = await loadImage(rawDataUrl);
  const srcWidth = img.naturalWidth || img.width || TARGET_MAX_DIMENSION;
  const srcHeight = img.naturalHeight || img.height || TARGET_MAX_DIMENSION;

  const scale = Math.min(1, TARGET_MAX_DIMENSION / Math.max(srcWidth, srcHeight));
  const outWidth = Math.max(1, Math.round(srcWidth * scale));
  const outHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (rawDataUrl.length <= MAX_STORED_DATA_URL_LENGTH) return rawDataUrl;
    throw new Error('Could not process image in this browser.');
  }

  ctx.clearRect(0, 0, outWidth, outHeight);
  ctx.drawImage(img, 0, 0, outWidth, outHeight);

  // Preserve transparency via PNG when it fits comfortably
  const pngUrl = canvas.toDataURL('image/png');
  if (pngUrl.length <= MAX_STORED_DATA_URL_LENGTH) {
    return pngUrl;
  }

  // Fallback to WebP / JPEG compression for large photographic logos
  const webpUrl = canvas.toDataURL('image/webp', 0.86);
  if (webpUrl.length <= MAX_STORED_DATA_URL_LENGTH) {
    return webpUrl;
  }

  const jpegCanvas = document.createElement('canvas');
  jpegCanvas.width = outWidth;
  jpegCanvas.height = outHeight;
  const jCtx = jpegCanvas.getContext('2d');
  if (jCtx) {
    jCtx.fillStyle = '#FFFFFF';
    jCtx.fillRect(0, 0, outWidth, outHeight);
    jCtx.drawImage(img, 0, 0, outWidth, outHeight);
    const jpegUrl = jpegCanvas.toDataURL('image/jpeg', 0.84);
    if (jpegUrl.length <= MAX_STORED_DATA_URL_LENGTH) {
      return jpegUrl;
    }
  }

  throw new Error('Logo file is too complex even after compression. Try a simpler PNG or JPG.');
}
