import { toBlob, toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { buildPdfFilename } from './invoiceMath';

export interface ExportSurfaceOptions {
  backgroundColor?: string;
}

async function captureElementPng(
  element: HTMLElement,
  backgroundColor = '#ffffff'
): Promise<string> {
  const captureOptions = {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor,
    width: element.offsetWidth,
    height: element.scrollHeight,
  };

  try {
    return await toPng(element, captureOptions);
  } catch {
    return await toPng(element, {
      ...captureOptions,
      skipFonts: true,
    });
  }
}

export async function exportInvoiceElementToPngBlob(
  element: HTMLElement,
  options?: ExportSurfaceOptions
): Promise<Blob> {
  const backgroundColor = options?.backgroundColor || '#ffffff';
  const captureOptions = {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor,
    width: element.offsetWidth,
    height: element.scrollHeight,
  };

  let blob: Blob | null = null;
  try {
    blob = await toBlob(element, captureOptions);
  } catch {
    blob = await toBlob(element, {
      ...captureOptions,
      skipFonts: true,
    });
  }
  if (!blob) {
    throw new Error('Could not render invoice image.');
  }
  return blob;
}

export async function copyInvoiceImageToClipboard(
  element: HTMLElement,
  options?: ExportSurfaceOptions
): Promise<void> {
  const blob = await exportInvoiceElementToPngBlob(element, options);
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    throw new Error('Clipboard image copy is not supported in this browser.');
  }
  await navigator.clipboard.write([
    new ClipboardItem({ 'image/png': blob }),
  ]);
}

export async function buildInvoicePngFile(
  element: HTMLElement,
  invoiceNumber: string,
  options?: ExportSurfaceOptions
): Promise<{ blob: Blob; file: File; filename: string }> {
  const blob = await exportInvoiceElementToPngBlob(element, options);
  const pdfName = buildPdfFilename(invoiceNumber);
  const filename = pdfName.replace(/\.pdf$/i, '.png');
  const file = new File([blob], filename, { type: 'image/png' });
  return { blob, file, filename };
}

export async function buildInvoicePdfBlob(
  element: HTMLElement,
  invoiceNumber: string,
  options?: ExportSurfaceOptions
): Promise<{ blob: Blob; file: File; filename: string }> {
  const backgroundColor = options?.backgroundColor || '#ffffff';
  const dataUrl = await captureElementPng(element, backgroundColor);

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth(); // 210mm
  const pageHeightMm = pdf.internal.pageSize.getHeight(); // 297mm

  const imgProps = pdf.getImageProperties(dataUrl);
  const renderedHeightMm = (imgProps.height * pageWidthMm) / imgProps.width;

  if (renderedHeightMm <= pageHeightMm + 1) {
    pdf.addImage(
      dataUrl,
      'PNG',
      0,
      0,
      pageWidthMm,
      renderedHeightMm,
      undefined,
      'FAST'
    );
  } else {
    let heightLeft = renderedHeightMm;
    let position = 0;

    pdf.addImage(
      dataUrl,
      'PNG',
      0,
      position,
      pageWidthMm,
      renderedHeightMm,
      undefined,
      'FAST'
    );
    heightLeft -= pageHeightMm;

    while (heightLeft > 1) {
      position -= pageHeightMm;
      pdf.addPage();
      pdf.addImage(
        dataUrl,
        'PNG',
        0,
        position,
        pageWidthMm,
        renderedHeightMm,
        undefined,
        'FAST'
      );
      heightLeft -= pageHeightMm;
    }
  }

  const filename = buildPdfFilename(invoiceNumber);
  const blob = pdf.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });
  return { blob, file, filename };
}

export async function exportInvoiceElementToPdf(
  element: HTMLElement,
  invoiceNumber: string,
  options?: ExportSurfaceOptions
): Promise<File> {
  const { blob, file, filename } = await buildInvoicePdfBlob(
    element,
    invoiceNumber,
    options
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return file;
}

export function canShareFiles(file: File): boolean {
  try {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    );
  } catch {
    return false;
  }
}
