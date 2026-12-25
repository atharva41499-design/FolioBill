import { useEffect, useState } from 'react';
import type { InvoiceData, WizardStep } from '../types/invoice';
import { resolveInvoicePalette } from '../utils/colorPalette';
import {
  calculateInvoiceTotalsFor,
  calculateLineAmount,
  formatCurrency,
  hasAnyBankDetails,
} from '../utils/invoiceMath';
import {
  generateUpiQrDataUrl,
  getCachedQrDataUrl,
  resolveAutoUpiUri,
} from '../utils/upiQr';
import {
  getInvoicePaymentSummary,
  getPaymentLinkHostLabel,
  sanitizePaymentLinkUrl,
} from '../utils/payments';

interface InvoicePreviewProps {
  invoice: InvoiceData;
  forExport?: boolean;
  onJumpToStep?: (step: WizardStep) => void;
}

export function InvoicePreview({
  invoice,
  forExport = false,
  onJumpToStep,
}: InvoicePreviewProps) {
  const palette = resolveInvoicePalette(
    invoice.accentColor,
    invoice.customAccentHex,
    invoice.surfaceTone,
    invoice.templateId
  );

  const totals = calculateInvoiceTotalsFor(invoice);
  const paymentSummary = getInvoicePaymentSummary(invoice);
  const safePaymentLink = sanitizePaymentLinkUrl(invoice.paymentLink);
  const paymentLinkHost = getPaymentLinkHostLabel(safePaymentLink);
  const autoUpi = resolveAutoUpiUri(invoice, totals.netPayable);
  const qrSourceUri =
    invoice.bank.qrMode === 'payment-link'
      ? safePaymentLink
      : invoice.bank.qrMode === 'auto'
      ? autoUpi?.uri || ''
      : '';

  const [qrState, setQrState] = useState<{ uri: string; dataUrl: string } | null>(() => {
    if (!qrSourceUri) return null;
    const cached = getCachedQrDataUrl(qrSourceUri);
    return cached ? { uri: qrSourceUri, dataUrl: cached } : null;
  });

  useEffect(() => {
    if (!qrSourceUri) return;
    const cached = getCachedQrDataUrl(qrSourceUri);
    if (cached) {
      setQrState({ uri: qrSourceUri, dataUrl: cached });
      return;
    }
    let cancelled = false;
    void generateUpiQrDataUrl(qrSourceUri)
      .then((dataUrl) => {
        if (!cancelled) {
          setQrState({ uri: qrSourceUri, dataUrl });
        }
      })
      .catch(() => {
        // ignore QR render errors on malformed input
      });
    return () => {
      cancelled = true;
    };
  }, [qrSourceUri]);

  const activeAutoQr = qrSourceUri
    ? qrState?.uri === qrSourceUri
      ? qrState.dataUrl
      : getCachedQrDataUrl(qrSourceUri)
    : null;

  const activeQrSrc =
    invoice.bank.qrMode === 'upload'
      ? invoice.bank.qrCodeDataUrl || null
      : invoice.bank.qrMode === 'auto' || invoice.bank.qrMode === 'payment-link'
      ? activeAutoQr
      : null;

  const hasBank =
    hasAnyBankDetails(invoice.bank) || Boolean(activeQrSrc) || Boolean(safePaymentLink);
  const isDark = palette.isDarkSheet;

  const senderTitle =
    invoice.sender.businessName.trim() ||
    invoice.bank.accountHolder.trim() ||
    (forExport ? '' : 'Your Business or Creator Name');
  const isSenderPlaceholder =
    !invoice.sender.businessName.trim() && !invoice.bank.accountHolder.trim();

  const clientPrimary =
    invoice.client.company.trim() ||
    invoice.client.name.trim() ||
    (forExport ? '' : 'Client or Brand Name');
  const isClientPlaceholder =
    !invoice.client.company.trim() && !invoice.client.name.trim();

  const monogram = (senderTitle || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const tpl = invoice.templateId;
  const isSidebar = tpl === 'sidebar';
  const isCreator = tpl === 'creator';
  const isSwiss = tpl === 'swiss';
  const isPastel = tpl === 'pastel';
  const isClassic = tpl === 'classic';
  const isEditorial = tpl === 'editorial';
  const isExecutive = tpl === 'executive';
  const isSplitHeader = tpl === 'split-header';
  const isLedgerPro = tpl === 'ledger-pro';
  const isAtelier = tpl === 'atelier';
  const isArchitect = tpl === 'architect';
  const isBoldPoster = tpl === 'bold-poster';
  const isReceipt = tpl === 'receipt';
  const isHeritage = tpl === 'heritage';
  const isCyberNeon = tpl === 'cyber-neon';
  const isBrutalist = tpl === 'brutalist';
  const isY2kChrome = tpl === 'y2k-chrome';
  const isAcidZine = tpl === 'acid-zine';
  const isCandyGradient = tpl === 'candy-gradient';
  const isRetroArcade = tpl === 'retro-arcade';
  const isHypeDrop = tpl === 'hype-drop';
  const isBubbleStudio = tpl === 'bubble-studio';

  const hasTds = invoice.tdsEnabled && totals.tdsAmount > 0;
  const payableAmount = hasTds ? totals.netPayable : totals.total;
  const formattedPayable = formatCurrency(payableAmount, invoice.currency);

  const sheetBg = isCyberNeon
    ? '#05070E'
    : isRetroArcade
    ? '#090514'
    : isDark
    ? '#0B1120'
    : isBrutalist
    ? '#FFFEF7'
    : '#FFFFFF';
  const cardBg = isDark ? '#111827' : '#F8FAFC';
  const borderCol = isDark ? '#1E293B' : '#E2E8F0';
  const titleInk = isDark ? '#F8FAFC' : '#0F172A';
  const bodyInk = isDark ? '#CBD5E1' : '#334155';
  const mutedInk = isDark ? '#94A3B8' : '#64748B';

  const effectiveCorners = invoice.cornerStyle
    ? invoice.cornerStyle === 'sharp'
    : isArchitect || isLedgerPro || isExecutive || isSwiss;
  const sharpCorners = effectiveCorners;

  const fontStyleClass =
    invoice.fontStyle === 'serif'
      ? 'font-serif'
      : invoice.fontStyle === 'mono'
      ? 'font-mono'
      : 'font-sans';

  const densityClass =
    invoice.sheetDensity === 'airy'
      ? 'text-[103%] leading-relaxed'
      : invoice.sheetDensity === 'compact'
      ? 'text-[94%] leading-snug'
      : '';

  const showTopBar = invoice.showAccentBar !== false;
  const sheetStyle: Record<string, string | undefined> = {
    backgroundColor: sheetBg,
    color: titleInk,
    borderRightColor: borderCol,
    borderBottomColor: borderCol,
    borderLeftColor: borderCol,
    borderTopColor: showTopBar ? palette.primaryHex : borderCol,
    borderTopWidth: showTopBar ? '5px' : undefined,
  };

  const interactiveBoxClass =
    !forExport && onJumpToStep
      ? 'cursor-pointer rounded-md transition-shadow hover:ring-1 hover:ring-blue-400/70'
      : '';

  const sheetFrameClass = forExport
    ? `w-[794px] min-h-[1123px] ${fontStyleClass} ${densityClass}`
    : `invoice-paper w-full max-w-full min-w-0 border overflow-hidden ${sharpCorners ? 'rounded-sm' : 'rounded-xl'} ${fontStyleClass} ${densityClass}`;

  const renderLogo = (sizeClass = 'w-14 h-14', onColoredBg = false) => {
    if (invoice.sender.logoDataUrl) {
      return (
        <div
          className={`${sizeClass} ${
            sharpCorners ? 'rounded-sm' : 'rounded-lg'
          } overflow-hidden flex items-center justify-center shrink-0 p-1.5 border`}
          style={{
            backgroundColor: '#FFFFFF',
            borderColor: onColoredBg ? 'rgba(255,255,255,0.35)' : borderCol,
          }}
        >
          <img
            src={invoice.sender.logoDataUrl}
            alt="Business logo"
            className="w-full h-full object-contain"
          />
        </div>
      );
    }

    if ((tpl === 'minimal' || isAtelier || isBoldPoster || isReceipt) && !onColoredBg) {
      return null;
    }

    return (
      <div
        className={`${sizeClass} ${
          sharpCorners ? 'rounded-sm' : isHeritage ? 'rounded-full' : 'rounded-lg'
        } flex items-center justify-center text-sm font-bold tracking-wide shrink-0 border`}
        style={
          onColoredBg
            ? {
                backgroundColor: 'rgba(255,255,255,0.16)',
                borderColor: 'rgba(255,255,255,0.3)',
                color: palette.textOnPrimary,
              }
            : {
                backgroundColor: palette.softBgHex,
                borderColor: palette.borderHex,
                color: palette.primaryHex,
              }
        }
      >
        {monogram || 'S'}
      </div>
    );
  };

  const renderDeliverablesTable = (opts?: { showIndex?: boolean; fullBorders?: boolean }) => {
    const showIndex = Boolean(opts?.showIndex || isLedgerPro);
    const fullBorders = Boolean(opts?.fullBorders || isLedgerPro);
    const useColoredHeader =
      isCreator ||
      isSwiss ||
      isPastel ||
      isSidebar ||
      isDark ||
      isExecutive ||
      isSplitHeader ||
      isBoldPoster ||
      isLedgerPro;
    const headerBg = isPastel
      ? palette.highlightBgHex
      : isArchitect
      ? palette.softBgHex
      : useColoredHeader
      ? palette.tableHeaderBgHex
      : isClassic || isHeritage
      ? palette.softBgHex
      : 'transparent';
    const headerText = isPastel || isArchitect || isClassic || isHeritage
      ? palette.primaryHex
      : useColoredHeader
      ? palette.tableHeaderTextHex
      : mutedInk;

    const borderCellStyle = fullBorders ? { border: `1px solid ${borderCol}` } : undefined;

    return (
      <div
        onClick={() => !forExport && onJumpToStep?.(3)}
        title={!forExport && onJumpToStep ? 'Click to edit deliverables' : undefined}
        className={`overflow-x-auto ${interactiveBoxClass}`}
      >
        <table
          className={`w-full border-collapse text-left ${
            isClassic || fullBorders ? 'border' : ''
          }`}
          style={isClassic || fullBorders ? { borderColor: fullBorders ? palette.borderHex : palette.borderHex } : undefined}
        >
          <thead>
            <tr
              style={{
                backgroundColor: headerBg,
                color: headerText,
                borderBottom: `2px solid ${
                  isSwiss || isClassic || isExecutive || isLedgerPro || isArchitect
                    ? palette.primaryHex
                    : palette.borderHex
                }`,
              }}
            >
              {showIndex && (
                <th
                  className="py-2.5 px-1.5 sm:px-2.5 text-center text-[10px] font-semibold uppercase tracking-wider w-8 sm:w-10"
                  style={borderCellStyle}
                >
                  #
                </th>
              )}
              <th
                className={`py-2.5 ${
                  useColoredHeader || isClassic || isArchitect || isHeritage ? 'px-2.5 sm:px-3.5' : 'pr-2 sm:pr-4'
                } text-[10px] font-semibold uppercase tracking-wider ${
                  isPastel ? 'rounded-l-md' : ''
                }`}
                style={borderCellStyle}
              >
                Description
              </th>
              <th
                className="py-2.5 px-1.5 sm:px-3 text-right text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap"
                style={borderCellStyle}
              >
                Qty
              </th>
              <th
                className="py-2.5 px-1.5 sm:px-3 text-right text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap"
                style={borderCellStyle}
              >
                Rate
              </th>
              <th
                className={`py-2.5 ${
                  useColoredHeader || isClassic || isArchitect || isHeritage ? 'px-2.5 sm:px-3.5' : 'pl-2 sm:pl-3'
                } text-right text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap ${
                  isPastel ? 'rounded-r-md' : ''
                }`}
                style={borderCellStyle}
              >
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item, idx) => {
              const lineAmount = calculateLineAmount(item);
              const isBlankRow = !item.description.trim() && lineAmount === 0;
              const zebraBg =
                (isSwiss || isLedgerPro || isExecutive) && idx % 2 === 1
                  ? palette.softBgHex
                  : 'transparent';

              return (
                <tr
                  key={item.id}
                  className="invoice-no-break"
                  style={{
                    backgroundColor: zebraBg,
                    borderBottom: isReceipt ? `1px dashed ${borderCol}` : `1px solid ${borderCol}`,
                  }}
                >
                  {showIndex && (
                    <td
                      className="py-2.5 sm:py-3 px-1.5 sm:px-2.5 text-center text-[11px] sm:text-xs font-mono tabular-nums align-top"
                      style={{ color: mutedInk, ...borderCellStyle }}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </td>
                  )}
                  <td
                    className={`py-2.5 sm:py-3 ${
                      useColoredHeader || isClassic || isArchitect || isHeritage ? 'px-2.5 sm:px-3.5' : 'pr-2 sm:pr-4'
                    } align-top`}
                    style={borderCellStyle}
                  >
                    <p
                      className={`text-xs sm:text-sm font-medium break-words ${isArchitect ? 'font-mono text-[12px] sm:text-[13px]' : ''}`}
                      style={{
                        color: isBlankRow ? mutedInk : titleInk,
                      }}
                    >
                      {item.description.trim() ||
                        (forExport ? '' : `Deliverable / Item ${idx + 1}`)}
                    </p>
                    {item.details.trim() && (
                      <p
                        className="mt-0.5 text-[11px] sm:text-xs leading-relaxed break-words"
                        style={{ color: mutedInk }}
                      >
                        {item.details}
                      </p>
                    )}
                  </td>
                  <td
                    className="py-2.5 sm:py-3 px-1.5 sm:px-3 text-right text-xs sm:text-sm font-mono tabular-nums align-top whitespace-nowrap"
                    style={{ color: bodyInk, ...borderCellStyle }}
                  >
                    {item.quantity}
                  </td>
                  <td
                    className="py-2.5 sm:py-3 px-1.5 sm:px-3 text-right text-xs sm:text-sm font-mono tabular-nums align-top whitespace-nowrap"
                    style={{ color: bodyInk, ...borderCellStyle }}
                  >
                    {formatCurrency(item.rate, invoice.currency)}
                  </td>
                  <td
                    className={`py-2.5 sm:py-3 ${
                      useColoredHeader || isClassic || isArchitect || isHeritage ? 'px-2.5 sm:px-3.5' : 'pl-2 sm:pl-3'
                    } text-right text-xs sm:text-sm font-mono tabular-nums font-semibold align-top whitespace-nowrap`}
                    style={{ color: titleInk, ...borderCellStyle }}
                  >
                    {formatCurrency(lineAmount, invoice.currency)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderBankCard = (compact = false) => (
    <div
      onClick={() => !forExport && onJumpToStep?.(1)}
      title={!forExport && onJumpToStep ? 'Click to edit bank details' : undefined}
      className={interactiveBoxClass}
    >
      <div
        className={`p-4 border ${sharpCorners ? 'rounded-sm' : 'rounded-lg'}`}
        style={{
          backgroundColor: isClassic || isAtelier
            ? sheetBg
            : isSidebar
            ? 'rgba(255,255,255,0.12)'
            : palette.softBgHex,
          borderColor: isSidebar
            ? 'rgba(255,255,255,0.22)'
            : palette.borderHex,
        }}
      >
        <p
          className="text-[10px] font-semibold uppercase tracking-wider mb-2.5"
          style={{
            color: isSidebar ? palette.textOnPrimary : palette.primaryHex,
          }}
        >
          Bank &amp; Remittance Details
        </p>

        {!hasBank ? (
          <p
            className="text-xs"
            style={{
              color: isSidebar ? 'rgba(255,255,255,0.75)' : mutedInk,
            }}
          >
            {forExport
              ? '—'
              : 'Add your bank details in Step 1 so your client knows how to pay.'}
          </p>
        ) : (
          <div
            className={
              activeQrSrc
                ? compact
                  ? 'space-y-3.5'
                  : 'flex flex-col sm:flex-row sm:items-start justify-between gap-4'
                : undefined
            }
          >
            <dl
              className={`flex-1 min-w-0 grid ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'} gap-x-4 gap-y-2 text-xs break-words`}
            >
              {invoice.bank.accountHolder && (
                <div>
                  <dt style={{ color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk }}>
                    Account Holder
                  </dt>
                  <dd
                    className="font-medium"
                    style={{ color: isSidebar ? palette.textOnPrimary : titleInk }}
                  >
                    {invoice.bank.accountHolder}
                  </dd>
                </div>
              )}
              {invoice.bank.bankName && (
                <div>
                  <dt style={{ color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk }}>
                    Bank Name
                  </dt>
                  <dd
                    className="font-medium"
                    style={{ color: isSidebar ? palette.textOnPrimary : titleInk }}
                  >
                    {invoice.bank.bankName}
                  </dd>
                </div>
              )}
              {invoice.bank.accountNumber && (
                <div>
                  <dt style={{ color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk }}>
                    Account / IBAN
                  </dt>
                  <dd
                    className="font-mono tabular-nums font-medium"
                    style={{ color: isSidebar ? palette.textOnPrimary : titleInk }}
                  >
                    {invoice.bank.accountNumber}
                  </dd>
                </div>
              )}
              {invoice.bank.routingCode && (
                <div>
                  <dt style={{ color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk }}>
                    Routing / IFSC / SWIFT
                  </dt>
                  <dd
                    className="font-mono tabular-nums font-medium"
                    style={{ color: isSidebar ? palette.textOnPrimary : titleInk }}
                  >
                    {invoice.bank.routingCode}
                  </dd>
                </div>
              )}
              {invoice.bank.upiOrHandle && (
                <div className={compact ? '' : 'col-span-2'}>
                  <dt style={{ color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk }}>
                    UPI / Payment Handle
                  </dt>
                  <dd
                    className="font-medium"
                    style={{ color: isSidebar ? palette.textOnPrimary : titleInk }}
                  >
                    {invoice.bank.upiOrHandle}
                  </dd>
                </div>
              )}
              {safePaymentLink && (
                <div className={compact ? 'pt-1' : 'col-span-2 pt-1'}>
                  <dt style={{ color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk }}>
                    Pay Online
                  </dt>
                  <dd className="mt-1 space-y-1">
                    <a
                      href={safePaymentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold transition-opacity hover:opacity-90"
                      style={{
                        backgroundColor: isSidebar ? '#FFFFFF' : palette.primaryHex,
                        color: isSidebar ? palette.primaryHex : palette.textOnPrimary,
                      }}
                    >
                      Pay Now{paymentLinkHost ? ` · ${paymentLinkHost}` : ''}
                    </a>
                    {forExport && (
                      <span
                        className="block text-[10px] font-mono break-all"
                        style={{ color: isSidebar ? 'rgba(255,255,255,0.82)' : mutedInk }}
                      >
                        {safePaymentLink}
                      </span>
                    )}
                  </dd>
                </div>
              )}
            </dl>

            {activeQrSrc && (
              <div
                className={`shrink-0 flex flex-col ${
                  compact ? 'items-start' : 'items-center'
                } gap-1`}
              >
                <div
                  className={`${
                    compact ? 'w-20 h-20' : 'w-24 h-24'
                  } rounded-md bg-white p-1.5 border flex items-center justify-center`}
                  style={{
                    borderColor: isSidebar ? 'rgba(255,255,255,0.35)' : borderCol,
                  }}
                >
                  <img
                    src={activeQrSrc}
                    alt={
                      autoUpi
                        ? `UPI payment QR code for ${autoUpi.upiId}`
                        : 'Payment QR code'
                    }
                    className="w-full h-full object-contain"
                  />
                </div>
                <span
                  className="text-[10px] font-medium text-center leading-tight"
                  style={{
                    color: isSidebar ? 'rgba(255,255,255,0.85)' : mutedInk,
                  }}
                >
                  {invoice.bank.qrMode === 'payment-link' && safePaymentLink
                    ? 'Scan to Pay Online'
                    : autoUpi
                    ? 'Scan to Pay via UPI'
                    : 'Scan to Pay'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const renderTotalsBlock = () => {
    const halfGstRate = Math.round((invoice.taxRate / 2) * 100) / 100;
    const showTaxableLine =
      totals.discountAmount > 0 && (invoice.taxRate > 0 || hasTds);
    const solidTotalBg =
      isSwiss || isCreator || isExecutive || isBoldPoster || isSplitHeader || isLedgerPro;

    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-sm" style={{ color: bodyInk }}>
          <span>Subtotal</span>
          <span className="font-mono tabular-nums">
            {formatCurrency(totals.subtotal, invoice.currency)}
          </span>
        </div>

        {totals.discountAmount > 0 && (
          <div className="flex items-center justify-between text-sm" style={{ color: bodyInk }}>
            <span>
              Discount{invoice.discountType === 'percent' ? ` (${invoice.discountValue}%)` : ''}
            </span>
            <span className="font-mono tabular-nums">
              -{formatCurrency(totals.discountAmount, invoice.currency)}
            </span>
          </div>
        )}

        {showTaxableLine && (
          <div
            className="flex items-center justify-between text-sm pt-1 border-t"
            style={{ color: bodyInk, borderColor: borderCol }}
          >
            <span>Taxable Value</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(totals.taxableAmount, invoice.currency)}
            </span>
          </div>
        )}

        {invoice.taxMode === 'gst' && invoice.taxRate > 0 ? (
          invoice.gstRegime === 'cgst_sgst' ? (
            <>
              <div className="flex items-center justify-between text-sm" style={{ color: bodyInk }}>
                <span>CGST ({halfGstRate}%)</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.cgstAmount, invoice.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm" style={{ color: bodyInk }}>
                <span>SGST ({halfGstRate}%)</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.sgstAmount, invoice.currency)}
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between text-sm" style={{ color: bodyInk }}>
              <span>IGST ({invoice.taxRate}%)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(totals.igstAmount, invoice.currency)}
              </span>
            </div>
          )
        ) : (
          invoice.taxRate > 0 && (
            <div className="flex items-center justify-between text-sm" style={{ color: bodyInk }}>
              <span>Tax ({invoice.taxRate}%)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(totals.taxAmount, invoice.currency)}
              </span>
            </div>
          )
        )}

        {hasTds && (
          <>
            <div
              className="flex items-center justify-between text-sm pt-1.5 border-t font-medium"
              style={{ color: titleInk, borderColor: borderCol }}
            >
              <span>Gross Invoice Total</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(totals.total, invoice.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm" style={{ color: bodyInk }}>
              <span>Less: TDS ({invoice.tdsRate}% on base)</span>
              <span className="font-mono tabular-nums">
                -{formatCurrency(totals.tdsAmount, invoice.currency)}
              </span>
            </div>
          </>
        )}

        <div
          className={`mt-3 p-3.5 ${sharpCorners ? 'rounded-sm' : 'rounded-lg'} flex flex-wrap items-baseline justify-between gap-2 border`}
          style={{
            backgroundColor: solidTotalBg ? palette.primaryHex : palette.highlightBgHex,
            borderColor: palette.primaryHex,
            color: solidTotalBg ? palette.textOnPrimary : titleInk,
          }}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider">
            {paymentSummary.isPartiallyPaid
              ? 'Balance Due'
              : hasTds
              ? 'Net Payable'
              : 'Total Due'}
          </span>
          <span
            className={`text-xl sm:text-2xl font-bold tabular-nums ${
              isAtelier || isHeritage ? 'font-serif' : 'font-mono'
            }`}
            style={{
              color: solidTotalBg
                ? palette.textOnPrimary
                : isDark
                ? titleInk
                : palette.primaryHex,
            }}
          >
            {paymentSummary.isPartiallyPaid
              ? formatCurrency(paymentSummary.balanceDue, invoice.currency)
              : formattedPayable}
          </span>
        </div>

        {(paymentSummary.amountPaid > 0 || invoice.status === 'paid') && (
          <div className="pt-1.5 space-y-1 text-xs">
            <div className="flex items-center justify-between" style={{ color: '#0F766E' }}>
              <span className="font-medium">
                {invoice.status === 'paid' ? 'Paid in Full' : 'Amount Paid'}
              </span>
              <span className="font-mono tabular-nums font-semibold">
                {formatCurrency(paymentSummary.amountPaid, invoice.currency)}
              </span>
            </div>
            {paymentSummary.isPartiallyPaid && (
              <div className="flex items-center justify-between" style={{ color: mutedInk }}>
                <span>Invoice Total</span>
                <span className="font-mono tabular-nums">{formattedPayable}</span>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderFooterNotes = (showSignature = false) => {
    if (!invoice.paymentTerms.trim() && !invoice.notes.trim() && !showSignature) return null;
    return (
      <div
        className={`${forExport ? 'px-10 pb-9' : 'px-4 sm:px-10 pb-6 sm:pb-8'} pt-4 border-t space-y-4 text-xs break-words`}
        style={{ borderColor: borderCol, color: mutedInk }}
      >
        {(invoice.paymentTerms.trim() || invoice.notes.trim()) && (
          <div className="space-y-1.5">
            {invoice.paymentTerms.trim() && (
              <p>
                <span className="font-semibold" style={{ color: titleInk }}>
                  Terms:{' '}
                </span>
                {invoice.paymentTerms}
              </p>
            )}
            {invoice.notes.trim() && <p className="leading-relaxed">{invoice.notes}</p>}
          </div>
        )}
        {showSignature && (
          <div className="flex flex-wrap items-end justify-between gap-6 pt-4">
            <div className="text-[11px]" style={{ color: mutedInk }}>
              <p className="font-semibold" style={{ color: titleInk }}>
                {senderTitle}
              </p>
              <p>Authorized Billing Department</p>
            </div>
            <div className="w-44 text-center">
              <div className="h-8 border-b" style={{ borderColor: borderCol }} />
              <p className="mt-1 text-[10px] uppercase tracking-wider" style={{ color: mutedInk }}>
                Authorized Signatory
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderBillToBlock = () => (
    <div
      onClick={() => !forExport && onJumpToStep?.(2)}
      title={!forExport && onJumpToStep ? 'Click to edit client details' : undefined}
      className={`space-y-1 min-w-0 break-words ${interactiveBoxClass}`}
    >
      <p
        className="text-[10px] font-semibold uppercase tracking-wider"
        style={{ color: palette.primaryHex }}
      >
        Bill To
      </p>
      <p
        className={`text-base font-semibold ${isAtelier || isHeritage ? 'font-serif text-lg' : ''}`}
        style={{ color: isClientPlaceholder ? mutedInk : titleInk }}
      >
        {clientPrimary}
      </p>
      {invoice.client.company && invoice.client.name && (
        <p className="text-sm" style={{ color: bodyInk }}>
          Attn: {invoice.client.name}
        </p>
      )}
      {invoice.client.address && (
        <p className="text-xs leading-relaxed" style={{ color: mutedInk }}>
          {invoice.client.address}
        </p>
      )}
      {(invoice.client.email || invoice.client.phone) && (
        <div className="pt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs break-all" style={{ color: bodyInk }}>
          {invoice.client.email && <span>{invoice.client.email}</span>}
          {invoice.client.phone && <span>{invoice.client.phone}</span>}
        </div>
      )}
    </div>
  );

  // --- TEMPLATE: CYBER NEON ---
  if (isCyberNeon) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={{
          ...sheetStyle,
          backgroundColor: '#05070E',
          borderColor: palette.primaryHex,
          borderWidth: '2px',
          boxShadow: `0 0 28px ${palette.primaryHex}33`,
        }}
        className={`${sheetFrameClass} flex flex-col justify-between font-mono`}
      >
        <div>
          <div
            className="px-4 sm:px-9 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-[0.2em] sm:tracking-[0.26em] border-b"
            style={{
              backgroundColor: `${palette.primaryHex}1A`,
              borderColor: `${palette.primaryHex}55`,
              color: palette.primaryHex,
            }}
          >
            <span>// SYS.INVOICE :: {invoice.invoiceNumber || 'INV-001'}</span>
            <span>STATUS: {(invoice.status || 'draft').toUpperCase()}</span>
          </div>

          <div className={forExport ? 'p-10 space-y-7' : 'p-4 sm:p-9 space-y-6 sm:space-y-7'}>
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div
                onClick={() => !forExport && onJumpToStep?.(1)}
                className={`flex items-start gap-4 ${interactiveBoxClass}`}
              >
                {renderLogo('w-14 h-14', true)}
                <div>
                  <h2
                    className="text-2xl sm:text-3xl font-extrabold tracking-tight"
                    style={{ color: '#FFFFFF' }}
                  >
                    {senderTitle}
                  </h2>
                  {invoice.sender.tagline && (
                    <p className="text-xs font-semibold mt-0.5" style={{ color: palette.primaryHex }}>
                      {invoice.sender.tagline}
                    </p>
                  )}
                  <p className="text-[11px] mt-1.5" style={{ color: '#94A3B8' }}>
                    {[invoice.sender.email, invoice.sender.phone, invoice.sender.websiteOrSocial]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              <div
                onClick={() => !forExport && onJumpToStep?.(3)}
                className={`px-5 py-3.5 rounded-lg border text-right ${interactiveBoxClass}`}
                style={{
                  backgroundColor: `${palette.primaryHex}16`,
                  borderColor: palette.primaryHex,
                  boxShadow: `0 0 18px ${palette.primaryHex}28`,
                }}
              >
                <span className="block text-[10px] uppercase tracking-[0.22em]" style={{ color: palette.primaryHex }}>
                  {hasTds ? 'NET PAYABLE' : 'TOTAL DUE'}
                </span>
                <p className="text-2xl sm:text-3xl font-black tabular-nums mt-0.5" style={{ color: '#FFFFFF' }}>
                  {formattedPayable}
                </p>
                <p className="text-[10px] mt-1" style={{ color: '#94A3B8' }}>
                  DUE {invoice.dueDate || '—'}
                </p>
              </div>
            </div>

            <div
              className="grid grid-cols-1 sm:grid-cols-12 gap-4 p-4 rounded-lg border"
              style={{ backgroundColor: '#0B1020', borderColor: `${palette.primaryHex}44` }}
            >
              <div className="sm:col-span-7">{renderBillToBlock()}</div>
              <div className="sm:col-span-5 sm:text-right space-y-1.5 text-xs">
                <p style={{ color: '#94A3B8' }}>
                  ISSUED: <span className="font-bold text-white">{invoice.issueDate || '—'}</span>
                </p>
                {invoice.projectTitle.trim() && (
                  <p style={{ color: palette.primaryHex }} className="font-semibold">
                    {invoice.projectTitle}
                  </p>
                )}
              </div>
            </div>

            {renderDeliverablesTable({ showIndex: true })}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
              <div className="md:col-span-7">{renderBankCard(false)}</div>
              <div className="md:col-span-5">{renderTotalsBlock()}</div>
            </div>
          </div>
        </div>
        {renderFooterNotes()}
      </article>
    );
  }

  // --- TEMPLATE: NEO-BRUTALIST ---
  if (isBrutalist) {
    const brutalInk = isDark ? '#FFFFFF' : '#000000';
    const brutalBorder = isDark ? '#FFFFFF' : '#000000';
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={{
          ...sheetStyle,
          borderColor: brutalBorder,
          borderWidth: '3px',
          boxShadow: forExport ? undefined : `6px 6px 0px ${brutalBorder}`,
        }}
        className={`${sheetFrameClass} flex flex-col justify-between`}
      >
        <div>
          <div
            onClick={() => !forExport && onJumpToStep?.(1)}
            className={`px-4 sm:px-8 py-5 sm:py-6 border-b-[3px] flex flex-wrap items-center justify-between gap-4 ${interactiveBoxClass}`}
            style={{
              backgroundColor: palette.primaryHex,
              color: palette.textOnPrimary,
              borderColor: brutalBorder,
            }}
          >
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              {renderLogo('w-12 h-12 sm:w-14 sm:h-14', true)}
              <div className="min-w-0">
                <span
                  className="inline-block px-2 py-0.5 text-[10px] font-black uppercase tracking-widest mb-1 border-2"
                  style={{
                    backgroundColor: brutalInk,
                    color: isDark ? '#000000' : '#FFFFFF',
                    borderColor: brutalInk,
                  }}
                >
                  INVOICE // #{invoice.invoiceNumber || 'INV-001'}
                </span>
                <h2 className="text-xl sm:text-3xl font-black uppercase tracking-tight break-words">
                  {senderTitle}
                </h2>
              </div>
            </div>
            <div className="text-left sm:text-right font-mono text-xs font-bold space-y-0.5 break-all">
              {invoice.sender.websiteOrSocial && <p>{invoice.sender.websiteOrSocial}</p>}
              {invoice.sender.email && <p>{invoice.sender.email}</p>}
              {invoice.sender.phone && <p>{invoice.sender.phone}</p>}
            </div>
          </div>

          <div className={forExport ? 'p-9 space-y-6' : 'p-4 sm:p-9 space-y-6'}>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div
                className="sm:col-span-7 p-4 border-2"
                style={{
                  borderColor: brutalBorder,
                  backgroundColor: isDark ? '#141820' : '#FFFFFF',
                  boxShadow: `4px 4px 0px ${brutalBorder}`,
                }}
              >
                {renderBillToBlock()}
              </div>
              <div
                onClick={() => !forExport && onJumpToStep?.(3)}
                className={`sm:col-span-5 p-4 border-2 flex flex-col justify-between ${interactiveBoxClass}`}
                style={{
                  borderColor: brutalBorder,
                  backgroundColor: palette.primaryHex,
                  color: palette.textOnPrimary,
                  boxShadow: `4px 4px 0px ${brutalBorder}`,
                }}
              >
                <span className="text-[10px] font-black uppercase tracking-widest">
                  {hasTds ? 'NET PAYABLE' : 'AMOUNT DUE'}
                </span>
                <p className="text-3xl font-mono font-black tabular-nums my-1">{formattedPayable}</p>
                <p className="text-[11px] font-mono font-bold">
                  ISSUED {invoice.issueDate || '—'} · DUE {invoice.dueDate || '—'}
                </p>
              </div>
            </div>

            {invoice.projectTitle.trim() && (
              <div
                className="px-4 py-2.5 border-2 font-bold text-sm uppercase tracking-wide"
                style={{ borderColor: brutalBorder, backgroundColor: palette.softBgHex }}
              >
                PROJECT: {invoice.projectTitle}
              </div>
            )}

            {renderDeliverablesTable({ showIndex: true, fullBorders: true })}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
              <div className="md:col-span-7">{renderBankCard(false)}</div>
              <div className="md:col-span-5">{renderTotalsBlock()}</div>
            </div>
          </div>
        </div>
        {renderFooterNotes()}
      </article>
    );
  }

  // --- TEMPLATE: Y2K POP CHROME ---
  if (isY2kChrome) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={sheetStyle}
        className={`${sheetFrameClass} flex flex-col justify-between`}
      >
        <div>
          <div
            onClick={() => !forExport && onJumpToStep?.(1)}
            className={`px-4 sm:px-8 py-6 sm:py-8 text-white ${interactiveBoxClass}`}
            style={{
              background: `linear-gradient(135deg, ${palette.primaryHex} 0%, #8B5CF6 55%, #06B6D4 100%)`,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                {renderLogo('w-12 h-12 sm:w-14 sm:h-14', true)}
                <div className="min-w-0">
                  <span className="inline-block px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-white/25 text-white mb-1.5">
                    ★ CREATOR BILLING · #{invoice.invoiceNumber || 'INV-001'}
                  </span>
                  <h2 className="text-xl sm:text-3xl font-black tracking-tight text-white break-words">
                    {senderTitle}
                  </h2>
                  {invoice.sender.tagline && (
                    <p className="text-xs text-white/90 mt-0.5 font-medium">
                      {invoice.sender.tagline}
                    </p>
                  )}
                </div>
              </div>
              <div className="px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl bg-white/20 border border-white/40 text-right">
                <span className="block text-[10px] uppercase tracking-widest text-white/90 font-bold">
                  {hasTds ? 'Net Payable' : 'Total Due'}
                </span>
                <p className="text-xl sm:text-2xl font-mono font-black tabular-nums text-white">
                  {formattedPayable}
                </p>
              </div>
            </div>
          </div>

          <div className={forExport ? 'p-10 space-y-6' : 'p-4 sm:p-9 space-y-6'}>
            <div
              className="grid grid-cols-1 sm:grid-cols-12 gap-5 p-5 rounded-2xl border-2"
              style={{ borderColor: palette.primaryHex, backgroundColor: palette.softBgHex }}
            >
              <div className="sm:col-span-7">{renderBillToBlock()}</div>
              <div className="sm:col-span-5 sm:text-right space-y-2 text-xs">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase" style={{ backgroundColor: palette.primaryHex, color: palette.textOnPrimary }}>
                    Issued {invoice.issueDate || '—'}
                  </span>
                </div>
                <p className="font-mono font-bold text-sm" style={{ color: titleInk }}>
                  Due: {invoice.dueDate || '—'}
                </p>
                {invoice.projectTitle.trim() && (
                  <p className="text-xs font-semibold" style={{ color: palette.primaryHex }}>
                    {invoice.projectTitle}
                  </p>
                )}
              </div>
            </div>

            {renderDeliverablesTable()}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
              <div className="md:col-span-7">{renderBankCard(false)}</div>
              <div className="md:col-span-5">{renderTotalsBlock()}</div>
            </div>
          </div>
        </div>
        {renderFooterNotes()}
      </article>
    );
  }

  // --- TEMPLATE: ACID ZINE ---
  if (isAcidZine) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={sheetStyle}
        className={`${sheetFrameClass} flex flex-row`}
      >
        <div className="w-2.5 sm:w-4 shrink-0" style={{ backgroundColor: palette.primaryHex }} />
        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div className={forExport ? 'p-10 space-y-7' : 'p-4 sm:p-9 space-y-6 sm:space-y-7'}>
            <div className="flex flex-wrap items-start justify-between gap-4 sm:gap-5 pb-5 border-b-2" style={{ borderColor: palette.primaryHex }}>
              <div onClick={() => !forExport && onJumpToStep?.(1)} className={`min-w-0 ${interactiveBoxClass}`}>
                <div className="flex items-center gap-3">
                  {renderLogo('w-11 h-11 sm:w-12 sm:h-12', false)}
                  <div className="min-w-0">
                    <h2 className="text-xl sm:text-3xl font-black uppercase tracking-tight break-words" style={{ color: titleInk }}>
                      {senderTitle}
                    </h2>
                    <p className="font-mono text-xs mt-0.5 break-all" style={{ color: palette.primaryHex }}>
                      {[invoice.sender.websiteOrSocial, invoice.sender.email].filter(Boolean).join(' // ') || 'INDEPENDENT CREATOR'}
                    </p>
                  </div>
                </div>
              </div>

              <div
                onClick={() => !forExport && onJumpToStep?.(3)}
                className={`px-4 py-2 font-mono text-right ${interactiveBoxClass}`}
                style={{
                  backgroundColor: palette.primaryHex,
                  color: palette.textOnPrimary,
                  transform: 'rotate(-1.5deg)',
                }}
              >
                <span className="block text-[10px] font-black uppercase tracking-widest">
                  INVOICE #{invoice.invoiceNumber || 'INV-001'}
                </span>
                <span className="text-lg sm:text-xl font-black tabular-nums">{formattedPayable}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-xs">
              <div className="flex-1 min-w-0 sm:min-w-[200px]">{renderBillToBlock()}</div>
              <div className="space-y-1 text-right">
                <p style={{ color: mutedInk }}>ISSUED // <strong style={{ color: titleInk }}>{invoice.issueDate || '—'}</strong></p>
                <p style={{ color: palette.primaryHex }}>DUE // <strong>{invoice.dueDate || '—'}</strong></p>
              </div>
            </div>

            {invoice.projectTitle.trim() && (
              <div
                className="px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider border-l-4"
                style={{ borderColor: palette.primaryHex, backgroundColor: palette.softBgHex }}
              >
                CAMPAIGN: {invoice.projectTitle}
              </div>
            )}

            {renderDeliverablesTable({ showIndex: true })}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
              <div className="md:col-span-7">{renderBankCard(false)}</div>
              <div className="md:col-span-5">{renderTotalsBlock()}</div>
            </div>
          </div>
          {renderFooterNotes()}
        </div>
      </article>
    );
  }

  // --- TEMPLATE: SUNSET POP (CANDY GRADIENT) ---
  if (isCandyGradient) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={sheetStyle}
        className={`${sheetFrameClass} flex flex-col justify-between`}
      >
        <div>
          <div
            onClick={() => !forExport && onJumpToStep?.(1)}
            className={`px-4 sm:px-8 py-6 sm:py-8 text-white flex flex-wrap items-end justify-between gap-4 sm:gap-5 ${interactiveBoxClass}`}
            style={{
              background: `linear-gradient(120deg, ${palette.primaryHex} 0%, #EC4899 55%, #F59E0B 100%)`,
            }}
          >
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              {renderLogo('w-12 h-12 sm:w-14 sm:h-14', true)}
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-white/85">
                  Creator Invoice
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mt-0.5 break-words">
                  {senderTitle}
                </h2>
                {invoice.sender.tagline && (
                  <p className="text-xs text-white/90 mt-0.5">{invoice.sender.tagline}</p>
                )}
              </div>
            </div>
            <div className="text-left sm:text-right">
              <p className="font-mono text-sm font-bold text-white/90">
                #{invoice.invoiceNumber || 'INV-001'}
              </p>
              <p className="text-2xl sm:text-3xl font-mono font-black tabular-nums text-white mt-0.5">
                {formattedPayable}
              </p>
            </div>
          </div>

          <div className={forExport ? 'p-10 space-y-6' : 'p-4 sm:p-9 space-y-6'}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 text-center">
              <div className="p-3 rounded-xl border" style={{ backgroundColor: palette.softBgHex, borderColor: palette.borderHex }}>
                <span className="block text-[10px] font-bold uppercase tracking-wider" style={{ color: palette.primaryHex }}>Issued</span>
                <span className="text-xs font-mono font-bold mt-0.5 block">{invoice.issueDate || '—'}</span>
              </div>
              <div className="p-3 rounded-xl border" style={{ backgroundColor: palette.softBgHex, borderColor: palette.borderHex }}>
                <span className="block text-[10px] font-bold uppercase tracking-wider" style={{ color: palette.primaryHex }}>Due Date</span>
                <span className="text-xs font-mono font-bold mt-0.5 block">{invoice.dueDate || '—'}</span>
              </div>
              <div className="p-3 rounded-xl border" style={{ backgroundColor: palette.primaryHex, borderColor: palette.primaryHex, color: palette.textOnPrimary }}>
                <span className="block text-[10px] font-bold uppercase tracking-wider opacity-85">Payable</span>
                <span className="text-xs font-mono font-black mt-0.5 block">{formattedPayable}</span>
              </div>
            </div>

            {renderBillToBlock()}

            {invoice.projectTitle.trim() && (
              <div className="px-4 py-3 rounded-xl border font-semibold text-sm" style={{ borderColor: palette.primaryHex, backgroundColor: palette.softBgHex }}>
                {invoice.projectTitle}
              </div>
            )}

            {renderDeliverablesTable()}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
              <div className="md:col-span-7">{renderBankCard(false)}</div>
              <div className="md:col-span-5">{renderTotalsBlock()}</div>
            </div>
          </div>
        </div>
        {renderFooterNotes()}
      </article>
    );
  }

  // --- TEMPLATE: RETRO ARCADE ---
  if (isRetroArcade) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={{
          ...sheetStyle,
          backgroundColor: '#090514',
          borderColor: palette.primaryHex,
          borderWidth: '3px',
          boxShadow: `inset 0 0 0 4px #090514, inset 0 0 0 6px ${palette.primaryHex}88`,
        }}
        className={`${sheetFrameClass} flex flex-col justify-between font-mono p-1.5 sm:p-2`}
      >
        <div className={forExport ? 'p-8 space-y-6' : 'p-3.5 sm:p-8 space-y-6'}>
          <div
            onClick={() => !forExport && onJumpToStep?.(1)}
            className={`p-5 border-2 flex flex-wrap items-center justify-between gap-4 ${interactiveBoxClass}`}
            style={{ borderColor: palette.primaryHex, backgroundColor: '#130A2A' }}
          >
            <div className="flex items-center gap-3.5">
              {renderLogo('w-12 h-12', true)}
              <div>
                <p className="text-[10px] uppercase tracking-[0.25em]" style={{ color: palette.primaryHex }}>
                  [ QUEST BILLING // {invoice.invoiceNumber || 'INV-001'} ]
                </p>
                <h2 className="text-xl sm:text-2xl font-black uppercase text-white mt-0.5">
                  {senderTitle}
                </h2>
              </div>
            </div>
            <div className="text-right">
              <span className="block text-[10px] uppercase" style={{ color: palette.primaryHex }}>
                TOTAL SCORE
              </span>
              <span className="text-2xl font-black tabular-nums text-white">{formattedPayable}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-7 p-4 border" style={{ borderColor: `${palette.primaryHex}66`, backgroundColor: '#110924' }}>
              {renderBillToBlock()}
            </div>
            <div className="sm:col-span-5 p-4 border space-y-1.5 text-xs" style={{ borderColor: `${palette.primaryHex}66`, backgroundColor: '#110924' }}>
              <p style={{ color: '#A78BFA' }}>ISSUED: <span className="text-white font-bold">{invoice.issueDate || '—'}</span></p>
              <p style={{ color: palette.primaryHex }}>DUE: <span className="font-bold">{invoice.dueDate || '—'}</span></p>
              {invoice.projectTitle.trim() && (
                <p className="pt-1 text-white font-semibold">{invoice.projectTitle}</p>
              )}
            </div>
          </div>

          {renderDeliverablesTable({ showIndex: true })}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
            <div className="md:col-span-7">{renderBankCard(false)}</div>
            <div className="md:col-span-5">{renderTotalsBlock()}</div>
          </div>
        </div>
        {renderFooterNotes()}
      </article>
    );
  }

  // --- TEMPLATE: HYPE DROP ---
  if (isHypeDrop) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={sheetStyle}
        className={`${sheetFrameClass} flex flex-col justify-between`}
      >
        <div>
          <div
            onClick={() => !forExport && onJumpToStep?.(1)}
            className={`px-4 sm:px-10 py-6 sm:py-8 ${interactiveBoxClass}`}
            style={{ backgroundColor: palette.primaryHex, color: palette.textOnPrimary }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] sm:tracking-[0.28em] opacity-80">
                  STUDIO RELEASE // {invoice.issueDate || '—'}
                </p>
                <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tighter leading-none mt-1 break-words">
                  {senderTitle}
                </h2>
              </div>
              <div className="text-left sm:text-right font-mono">
                <span className="block text-[10px] uppercase tracking-[0.2em] opacity-80">DROP REF</span>
                <span className="text-xl sm:text-2xl font-black">#{invoice.invoiceNumber || 'INV-001'}</span>
              </div>
            </div>
          </div>

          <div
            className="px-4 sm:px-10 py-3 grid grid-cols-3 gap-2 sm:gap-4 border-b-2 font-mono text-xs"
            style={{ borderColor: palette.primaryHex, backgroundColor: palette.softBgHex }}
          >
            <div>
              <span className="block text-[10px] uppercase" style={{ color: mutedInk }}>ISSUED</span>
              <strong style={{ color: titleInk }}>{invoice.issueDate || '—'}</strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase" style={{ color: palette.primaryHex }}>DUE BY</span>
              <strong style={{ color: titleInk }}>{invoice.dueDate || '—'}</strong>
            </div>
            <div className="text-right">
              <span className="block text-[10px] uppercase" style={{ color: mutedInk }}>PAYABLE</span>
              <strong className="text-xs sm:text-sm" style={{ color: palette.primaryHex }}>{formattedPayable}</strong>
            </div>
          </div>

          <div className={forExport ? 'p-10 space-y-7' : 'p-4 sm:p-10 space-y-6 sm:space-y-7'}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              {renderBillToBlock()}
              {invoice.projectTitle.trim() && (
                <div className="text-right max-w-xs">
                  <span className="block text-[10px] font-mono uppercase tracking-wider" style={{ color: mutedInk }}>PROJECT</span>
                  <p className="text-sm font-extrabold uppercase mt-0.5">{invoice.projectTitle}</p>
                </div>
              )}
            </div>

            {renderDeliverablesTable({ showIndex: true })}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
              <div className="md:col-span-7">{renderBankCard(false)}</div>
              <div className="md:col-span-5">{renderTotalsBlock()}</div>
            </div>
          </div>
        </div>
        {renderFooterNotes()}
      </article>
    );
  }

  // --- TEMPLATE: BUBBLE STUDIO ---
  if (isBubbleStudio) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={{ ...sheetStyle, borderColor: palette.primaryHex, borderWidth: '2px' }}
        className={`${sheetFrameClass} flex flex-col justify-between p-3 sm:p-6`}
      >
        <div
          className="flex-1 min-w-0 flex flex-col justify-between rounded-2xl border-2 overflow-hidden"
          style={{ borderColor: palette.borderHex }}
        >
          <div className={forExport ? 'p-9 space-y-6' : 'p-4 sm:p-8 space-y-6'}>
            <div
              onClick={() => !forExport && onJumpToStep?.(1)}
              className={`p-5 rounded-2xl border-2 flex flex-wrap items-center justify-between gap-4 ${interactiveBoxClass}`}
              style={{ backgroundColor: palette.softBgHex, borderColor: palette.primaryHex }}
            >
              <div className="flex items-center gap-3.5">
                {renderLogo('w-13 h-13', false)}
                <div>
                  <span
                    className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider mb-1"
                    style={{ backgroundColor: palette.primaryHex, color: palette.textOnPrimary }}
                  >
                    Invoice · #{invoice.invoiceNumber || 'INV-001'}
                  </span>
                  <h2 className="text-2xl font-extrabold tracking-tight" style={{ color: titleInk }}>
                    {senderTitle}
                  </h2>
                </div>
              </div>

              <div
                className="px-4 py-2.5 rounded-2xl text-right"
                style={{ backgroundColor: palette.primaryHex, color: palette.textOnPrimary }}
              >
                <span className="block text-[10px] uppercase tracking-wider opacity-85">Amount Due</span>
                <span className="text-xl font-mono font-black tabular-nums">{formattedPayable}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
              <div className="sm:col-span-7 p-4 rounded-2xl border" style={{ borderColor: palette.borderHex }}>
                {renderBillToBlock()}
              </div>
              <div className="sm:col-span-5 p-4 rounded-2xl border space-y-1.5 text-xs" style={{ borderColor: palette.borderHex, backgroundColor: palette.softBgHex }}>
                <p style={{ color: mutedInk }}>Issued: <strong style={{ color: titleInk }}>{invoice.issueDate || '—'}</strong></p>
                <p style={{ color: palette.primaryHex }}>Due: <strong>{invoice.dueDate || '—'}</strong></p>
                {invoice.projectTitle.trim() && (
                  <p className="font-semibold pt-1" style={{ color: titleInk }}>{invoice.projectTitle}</p>
                )}
              </div>
            </div>

            {renderDeliverablesTable()}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
              <div className="md:col-span-7">{renderBankCard(false)}</div>
              <div className="md:col-span-5">{renderTotalsBlock()}</div>
            </div>
          </div>
          {renderFooterNotes()}
        </div>
      </article>
    );
  }

  // --- TEMPLATE: SPLIT SIDEBAR ---
  if (isSidebar) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={sheetStyle}
        className={`${sheetFrameClass} flex flex-col md:flex-row ${forExport ? 'flex-row' : ''}`}
      >
        <aside
          className={`${forExport ? 'w-[275px] shrink-0' : 'md:w-[35%] shrink-0'} p-5 sm:p-7 flex flex-col justify-between gap-6 sm:gap-8 break-words`}
          style={{ backgroundColor: palette.primaryHex, color: palette.textOnPrimary }}
        >
          <div className="space-y-6">
            <div
              onClick={() => !forExport && onJumpToStep?.(1)}
              className={`space-y-3 ${!forExport && onJumpToStep ? 'cursor-pointer' : ''}`}
            >
              {renderLogo('w-16 h-16', true)}
              <div>
                <h2 className="text-xl font-bold leading-snug tracking-tight">{senderTitle}</h2>
                {invoice.sender.tagline && (
                  <p className="mt-1 text-xs opacity-85">{invoice.sender.tagline}</p>
                )}
              </div>
              <div className="space-y-1 text-xs opacity-85 pt-2 border-t border-white/20 break-all">
                {invoice.sender.email && <p>{invoice.sender.email}</p>}
                {invoice.sender.phone && <p>{invoice.sender.phone}</p>}
                {invoice.sender.websiteOrSocial && <p>{invoice.sender.websiteOrSocial}</p>}
                {invoice.sender.address && <p>{invoice.sender.address}</p>}
                {invoice.sender.taxId && <p className="font-mono">{invoice.sender.taxId}</p>}
              </div>
            </div>
            {renderBankCard(true)}
          </div>
          <div className="text-[11px] opacity-80 space-y-1 pt-4 border-t border-white/20">
            <p className="uppercase tracking-wider font-semibold">Invoice Ref</p>
            <p className="font-mono font-bold text-sm">{invoice.invoiceNumber || 'INV-001'}</p>
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div className={forExport ? 'p-10 space-y-8' : 'p-4 sm:p-9 space-y-6 sm:space-y-8'}>
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b" style={{ borderColor: borderCol }}>
              {renderBillToBlock()}
              <div
                onClick={() => !forExport && onJumpToStep?.(3)}
                className={`text-right space-y-2 shrink-0 ${interactiveBoxClass}`}
              >
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: mutedInk }}>
                    Issued
                  </span>
                  <span className="text-xs font-mono tabular-nums" style={{ color: titleInk }}>
                    {invoice.issueDate || '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: mutedInk }}>
                    Due Date
                  </span>
                  <span className="text-xs font-mono tabular-nums font-bold" style={{ color: palette.primaryHex }}>
                    {invoice.dueDate || '—'}
                  </span>
                </div>
              </div>
            </div>

            {invoice.projectTitle.trim() && (
              <div
                onClick={() => !forExport && onJumpToStep?.(3)}
                className={`px-4 py-2.5 rounded-lg border ${interactiveBoxClass}`}
                style={{ backgroundColor: palette.softBgHex, borderColor: palette.borderHex }}
              >
                <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: palette.primaryHex }}>
                  Project / Campaign
                </span>
                <p className="text-sm font-semibold mt-0.5" style={{ color: titleInk }}>
                  {invoice.projectTitle}
                </p>
              </div>
            )}

            {renderDeliverablesTable()}
            <div className="flex justify-end pt-2">
              <div className="w-full sm:w-72">{renderTotalsBlock()}</div>
            </div>
          </div>
          {renderFooterNotes()}
        </div>
      </article>
    );
  }

  // --- TEMPLATE: MODERN RECEIPT ---
  if (isReceipt) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={sheetStyle}
        className={`${sheetFrameClass} flex flex-col justify-between`}
      >
        <div className={forExport ? 'max-w-[560px] w-full mx-auto px-10 py-12 space-y-6' : 'max-w-[560px] w-full mx-auto px-4 sm:px-9 py-6 sm:py-9 space-y-6'}>
          <div
            onClick={() => !forExport && onJumpToStep?.(1)}
            className={`text-center space-y-1.5 pb-5 ${interactiveBoxClass}`}
            style={{ borderBottom: `1px dashed ${borderCol}` }}
          >
            {invoice.sender.logoDataUrl && (
              <div className="flex justify-center mb-2">{renderLogo('w-12 h-12', false)}</div>
            )}
            <p className="font-mono text-[10px] uppercase tracking-[0.26em]" style={{ color: palette.primaryHex }}>
              Payment Receipt · Invoice
            </p>
            <h2 className="text-2xl font-bold tracking-tight" style={{ color: isSenderPlaceholder ? mutedInk : titleInk }}>
              {senderTitle}
            </h2>
            <p className="text-xs font-mono" style={{ color: mutedInk }}>
              {[invoice.sender.email, invoice.sender.phone, invoice.sender.taxId].filter(Boolean).join(' · ') || '—'}
            </p>
          </div>

          <div
            className="grid grid-cols-3 gap-3 text-center py-3 px-4 rounded-lg border font-mono text-xs"
            style={{ backgroundColor: palette.softBgHex, borderColor: palette.borderHex }}
          >
            <div>
              <span className="block text-[10px] uppercase" style={{ color: mutedInk }}>Ref #</span>
              <span className="font-bold" style={{ color: titleInk }}>{invoice.invoiceNumber || 'INV-001'}</span>
            </div>
            <div>
              <span className="block text-[10px] uppercase" style={{ color: mutedInk }}>Issued</span>
              <span className="tabular-nums" style={{ color: titleInk }}>{invoice.issueDate || '—'}</span>
            </div>
            <div>
              <span className="block text-[10px] uppercase" style={{ color: palette.primaryHex }}>Due</span>
              <span className="tabular-nums font-bold" style={{ color: titleInk }}>{invoice.dueDate || '—'}</span>
            </div>
          </div>

          <div className="pb-4" style={{ borderBottom: `1px dashed ${borderCol}` }}>
            {renderBillToBlock()}
          </div>

          {renderDeliverablesTable()}

          <div className="pt-2">{renderTotalsBlock()}</div>

          <div className="pt-2" style={{ borderTop: `1px dashed ${borderCol}` }}>
            <div className="pt-4">{renderBankCard(true)}</div>
          </div>
        </div>
        {renderFooterNotes()}
      </article>
    );
  }

  // --- TEMPLATE: LUXURY ATELIER ---
  if (isAtelier) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={sheetStyle}
        className={`${sheetFrameClass} flex flex-col justify-between p-3 sm:p-6`}
      >
        <div
          className="flex-1 min-w-0 flex flex-col justify-between border p-1 sm:p-1.5"
          style={{ borderColor: palette.primaryHex }}
        >
          <div
            className="flex-1 min-w-0 flex flex-col justify-between border"
            style={{ borderColor: borderCol }}
          >
            <div className={forExport ? 'px-10 py-10 space-y-8' : 'px-4 sm:px-10 py-6 sm:py-8 space-y-6 sm:space-y-8'}>
              <div
                onClick={() => !forExport && onJumpToStep?.(1)}
                className={`text-center space-y-2 pb-6 border-b ${interactiveBoxClass}`}
                style={{ borderColor: borderCol }}
              >
                {invoice.sender.logoDataUrl && (
                  <div className="flex justify-center mb-3">{renderLogo('w-12 h-12', false)}</div>
                )}
                <p className="text-[10px] uppercase tracking-[0.35em]" style={{ color: palette.primaryHex }}>
                  Invoice · {invoice.invoiceNumber || 'INV-001'}
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight" style={{ color: isSenderPlaceholder ? mutedInk : titleInk }}>
                  {senderTitle}
                </h2>
                {invoice.sender.tagline && (
                  <p className="text-xs italic font-serif" style={{ color: mutedInk }}>
                    {invoice.sender.tagline}
                  </p>
                )}
                <p className="text-[11px] pt-1" style={{ color: mutedInk }}>
                  {[invoice.sender.address, invoice.sender.email, invoice.sender.websiteOrSocial].filter(Boolean).join('  ·  ')}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
                <div className="sm:col-span-7">{renderBillToBlock()}</div>
                <div className="sm:col-span-5 sm:text-right space-y-2 text-xs">
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.2em]" style={{ color: mutedInk }}>
                      Date Issued
                    </span>
                    <span className="font-mono tabular-nums" style={{ color: titleInk }}>{invoice.issueDate || '—'}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.2em]" style={{ color: palette.primaryHex }}>
                      Payment Due
                    </span>
                    <span className="font-mono tabular-nums font-semibold" style={{ color: titleInk }}>{invoice.dueDate || '—'}</span>
                  </div>
                </div>
              </div>

              {invoice.projectTitle.trim() && (
                <div className="text-center py-3 border-y" style={{ borderColor: borderCol }}>
                  <p className="font-serif text-sm italic" style={{ color: titleInk }}>
                    {invoice.projectTitle}
                  </p>
                </div>
              )}

              {renderDeliverablesTable()}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
                <div className="md:col-span-7">{renderBankCard(false)}</div>
                <div className="md:col-span-5">{renderTotalsBlock()}</div>
              </div>
            </div>
            {renderFooterNotes()}
          </div>
        </div>
      </article>
    );
  }

  // --- TEMPLATE: AGENCY POSTER ---
  if (isBoldPoster) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={sheetStyle}
        className={`${sheetFrameClass} flex flex-col justify-between`}
      >
        <div>
          <div
            onClick={() => !forExport && onJumpToStep?.(1)}
            className={`px-4 sm:px-10 pt-6 sm:pt-8 pb-5 sm:pb-6 flex flex-wrap items-end justify-between gap-4 border-b-4 ${interactiveBoxClass}`}
            style={{ borderColor: palette.primaryHex }}
          >
            <div>
              <p
                className="text-4xl sm:text-6xl font-extrabold leading-[0.88] tracking-[-0.04em]"
                style={{ color: palette.primaryHex }}
              >
                INVOICE
              </p>
              <p className="mt-2 font-mono text-xs uppercase tracking-[0.2em]" style={{ color: mutedInk }}>
                #{invoice.invoiceNumber || 'INV-001'} · Due {invoice.dueDate || '—'}
              </p>
            </div>
            <div className="text-left sm:text-right space-y-1 min-w-0 break-all">
              <p className="text-lg font-bold tracking-tight" style={{ color: titleInk }}>
                {senderTitle}
              </p>
              {invoice.sender.websiteOrSocial && (
                <p className="text-xs font-medium" style={{ color: palette.primaryHex }}>
                  {invoice.sender.websiteOrSocial}
                </p>
              )}
              {invoice.sender.email && (
                <p className="text-xs" style={{ color: mutedInk }}>{invoice.sender.email}</p>
              )}
            </div>
          </div>

          <div
            className="px-4 sm:px-10 py-4 flex flex-wrap items-center justify-between gap-4"
            style={{ backgroundColor: palette.primaryHex, color: palette.textOnPrimary }}
          >
            <div>
              <span className="block text-[10px] uppercase tracking-[0.2em] opacity-80">
                {hasTds ? 'Net Payable' : 'Total Balance Due'}
              </span>
              <span className="text-2xl font-mono font-bold tabular-nums">{formattedPayable}</span>
            </div>
            <div className="text-left sm:text-right text-xs opacity-90">
              <p className="font-semibold">{invoice.projectTitle || 'Creative Services & Deliverables'}</p>
              <p className="font-mono">Issued {invoice.issueDate || '—'}</p>
            </div>
          </div>

          <div className={forExport ? 'p-10 space-y-7' : 'p-4 sm:p-10 space-y-6 sm:space-y-7'}>
            {renderBillToBlock()}
            {renderDeliverablesTable()}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
              <div className="md:col-span-7">{renderBankCard(false)}</div>
              <div className="md:col-span-5">{renderTotalsBlock()}</div>
            </div>
          </div>
        </div>
        {renderFooterNotes()}
      </article>
    );
  }

  // --- TEMPLATE: DUAL-TONE SPLIT HEADER ---
  if (isSplitHeader) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={sheetStyle}
        className={`${sheetFrameClass} flex flex-col justify-between`}
      >
        <div>
          <div className={`grid ${forExport ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
            <div
              onClick={() => !forExport && onJumpToStep?.(1)}
              className={`p-5 sm:p-9 space-y-3 border-b sm:border-r min-w-0 break-words ${interactiveBoxClass}`}
              style={{ backgroundColor: palette.softBgHex, borderColor: borderCol }}
            >
              {renderLogo('w-12 h-12', false)}
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: titleInk }}>
                  {senderTitle}
                </h2>
                {invoice.sender.tagline && (
                  <p className="text-xs mt-0.5" style={{ color: palette.primaryHex }}>
                    {invoice.sender.tagline}
                  </p>
                )}
              </div>
              <div className="text-xs space-y-0.5 break-all" style={{ color: mutedInk }}>
                {invoice.sender.address && <p>{invoice.sender.address}</p>}
                {invoice.sender.email && <p>{invoice.sender.email}</p>}
                {invoice.sender.phone && <p>{invoice.sender.phone}</p>}
              </div>
            </div>

            <div
              onClick={() => !forExport && onJumpToStep?.(3)}
              className={`p-5 sm:p-9 flex flex-col justify-between gap-4 min-w-0 ${interactiveBoxClass}`}
              style={{ backgroundColor: palette.primaryHex, color: palette.textOnPrimary }}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] uppercase tracking-[0.22em] opacity-85">Invoice</span>
                <span className="font-mono font-bold text-sm">{invoice.invoiceNumber || 'INV-001'}</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-[0.2em] opacity-80">
                  {hasTds ? 'Net Payable' : 'Amount Due'}
                </span>
                <p className="text-2xl sm:text-3xl font-mono font-bold tabular-nums mt-0.5">{formattedPayable}</p>
              </div>
              <div className="flex items-center justify-between text-xs opacity-90 pt-3 border-t border-white/25 font-mono">
                <span>Issued {invoice.issueDate || '—'}</span>
                <span>Due {invoice.dueDate || '—'}</span>
              </div>
            </div>
          </div>

          <div className={forExport ? 'p-10 space-y-7' : 'p-4 sm:p-10 space-y-6 sm:space-y-7'}>
            <div className="flex flex-wrap items-start justify-between gap-6">
              {renderBillToBlock()}
              {invoice.projectTitle.trim() && (
                <div className="text-right max-w-xs">
                  <p className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: mutedInk }}>
                    Project Scope
                  </p>
                  <p className="text-sm font-semibold mt-0.5" style={{ color: titleInk }}>
                    {invoice.projectTitle}
                  </p>
                </div>
              )}
            </div>

            {renderDeliverablesTable()}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
              <div className="md:col-span-7">{renderBankCard(false)}</div>
              <div className="md:col-span-5">{renderTotalsBlock()}</div>
            </div>
          </div>
        </div>
        {renderFooterNotes()}
      </article>
    );
  }

  // --- TEMPLATE: BLUEPRINT MONO (ARCHITECT) ---
  if (isArchitect) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={{ ...sheetStyle, borderColor: palette.primaryHex }}
        className={`${sheetFrameClass} flex flex-col justify-between border-2`}
      >
        <div>
          <div
            className="grid grid-cols-2 sm:grid-cols-4 border-b text-[10px] uppercase tracking-wider"
            style={{ borderColor: palette.primaryHex, backgroundColor: palette.softBgHex }}
          >
            <div className="px-4 py-2.5 border-r" style={{ borderColor: borderCol }}>
              <span style={{ color: mutedInk }}>DOC</span>
              <p className="font-bold text-xs mt-0.5" style={{ color: palette.primaryHex }}>
                {invoice.invoiceNumber || 'INV-001'}
              </p>
            </div>
            <div className="px-4 py-2.5 sm:border-r" style={{ borderColor: borderCol }}>
              <span style={{ color: mutedInk }}>ISSUED</span>
              <p className="font-semibold text-xs mt-0.5 tabular-nums">{invoice.issueDate || '—'}</p>
            </div>
            <div className="px-4 py-2.5 border-t sm:border-t-0 border-r" style={{ borderColor: borderCol }}>
              <span style={{ color: mutedInk }}>DUE</span>
              <p className="font-bold text-xs mt-0.5 tabular-nums" style={{ color: palette.primaryHex }}>
                {invoice.dueDate || '—'}
              </p>
            </div>
            <div className="px-4 py-2.5 border-t sm:border-t-0">
              <span style={{ color: mutedInk }}>BALANCE</span>
              <p className="font-bold text-xs mt-0.5 tabular-nums">{formattedPayable}</p>
            </div>
          </div>

          <div className={forExport ? 'p-10 space-y-7' : 'p-4 sm:p-10 space-y-6 sm:space-y-7'}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-6 border-b" style={{ borderColor: borderCol }}>
              <div onClick={() => !forExport && onJumpToStep?.(1)} className={`space-y-1 ${interactiveBoxClass}`}>
                <p className="text-[10px] uppercase tracking-widest" style={{ color: palette.primaryHex }}>
                  01 // FROM
                </p>
                <h2 className="text-lg font-bold">{senderTitle}</h2>
                <p className="text-[11px]" style={{ color: mutedInk }}>
                  {[invoice.sender.address, invoice.sender.email, invoice.sender.taxId].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div>{renderBillToBlock()}</div>
            </div>

            {invoice.projectTitle.trim() && (
              <div className="text-xs px-3 py-2 border" style={{ borderColor: borderCol }}>
                <span style={{ color: palette.primaryHex }}>SPEC // </span>
                <span className="font-semibold">{invoice.projectTitle}</span>
              </div>
            )}

            {renderDeliverablesTable({ showIndex: true })}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 items-start">
              <div className="md:col-span-7">{renderBankCard(false)}</div>
              <div className="md:col-span-5">{renderTotalsBlock()}</div>
            </div>
          </div>
        </div>
        {renderFooterNotes()}
      </article>
    );
  }

  // --- REMAINING TEMPLATES: EDITORIAL, CREATOR, SWISS, PASTEL, CLASSIC, NOCTURNE, MINIMAL, EXECUTIVE, LEDGER-PRO, HERITAGE ---
  return (
    <article
      aria-label={forExport ? undefined : 'Live invoice document preview'}
      data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
      data-template={invoice.templateId}
      style={sheetStyle}
      className={`${sheetFrameClass} flex flex-col justify-between`}
    >
      <div>
        {/* TOP ACCENT BAR FOR SWISS / EXECUTIVE / HERITAGE */}
        {(isSwiss || isExecutive) && (
          <div
            className={isExecutive ? 'h-2.5 w-full' : 'h-3 w-full'}
            style={{ backgroundColor: palette.primaryHex }}
          />
        )}

        {/* HERITAGE CREST TOP BANNER */}
        {isHeritage && (
          <div
            onClick={() => !forExport && onJumpToStep?.(1)}
            className={`px-9 py-7 border-b-2 text-center space-y-2 ${interactiveBoxClass}`}
            style={{
              backgroundColor: palette.softBgHex,
              borderColor: palette.primaryHex,
            }}
          >
            <div className="flex justify-center">{renderLogo('w-14 h-14', false)}</div>
            <h2 className="font-serif text-3xl font-semibold tracking-tight" style={{ color: titleInk }}>
              {senderTitle}
            </h2>
            {invoice.sender.tagline && (
              <p className="text-xs uppercase tracking-[0.2em]" style={{ color: palette.primaryHex }}>
                {invoice.sender.tagline}
              </p>
            )}
            <p className="text-[11px]" style={{ color: mutedInk }}>
              {[invoice.sender.address, invoice.sender.email, invoice.sender.phone, invoice.sender.taxId]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        )}

        {/* CREATOR FULL-BLEED COLOR BANNER HEADER */}
        {isCreator && (
          <div
            onClick={() => !forExport && onJumpToStep?.(1)}
            title={!forExport && onJumpToStep ? 'Click to edit your brand or template' : undefined}
            className={`px-5 sm:px-9 py-6 sm:py-8 flex flex-wrap items-start justify-between gap-4 sm:gap-6 ${
              !forExport && onJumpToStep ? 'cursor-pointer' : ''
            }`}
            style={{
              backgroundColor: palette.primaryHex,
              color: palette.textOnPrimary,
            }}
          >
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              {renderLogo('w-12 h-12 sm:w-14 sm:h-14', true)}
              <div className="min-w-0">
                <h2 className={`text-xl sm:text-2xl font-bold tracking-tight break-words ${isSenderPlaceholder ? 'opacity-80' : ''}`}>
                  {senderTitle}
                </h2>
                {invoice.sender.tagline && (
                  <p className="text-xs opacity-90 mt-1">{invoice.sender.tagline}</p>
                )}
              </div>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <span className="block text-[11px] uppercase tracking-[0.2em] opacity-85">Invoice</span>
              <p className="mt-1 text-lg sm:text-xl font-mono font-bold tabular-nums">
                {invoice.invoiceNumber || 'INV-001'}
              </p>
            </div>
          </div>
        )}

        <div className={forExport ? 'p-10 space-y-7' : 'p-4 sm:p-10 space-y-6 sm:space-y-7'}>
          {/* PASTEL SOFT CARD HEADER */}
          {isPastel && (
            <div
              onClick={() => !forExport && onJumpToStep?.(1)}
              className={`p-4 sm:p-6 rounded-xl border flex flex-wrap items-start justify-between gap-4 sm:gap-6 ${interactiveBoxClass}`}
              style={{
                backgroundColor: palette.softBgHex,
                borderColor: palette.borderHex,
              }}
            >
              <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                {renderLogo('w-12 h-12 sm:w-14 sm:h-14', false)}
                <div className="min-w-0">
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight break-words" style={{ color: titleInk }}>
                    {senderTitle}
                  </h2>
                  {invoice.sender.tagline && (
                    <p className="text-xs mt-1" style={{ color: palette.primaryHex }}>
                      {invoice.sender.tagline}
                    </p>
                  )}
                  <div className="mt-2 space-y-0.5 text-xs break-all" style={{ color: mutedInk }}>
                    {invoice.sender.address && <p>{invoice.sender.address}</p>}
                    {(invoice.sender.email || invoice.sender.phone || invoice.sender.websiteOrSocial) && (
                      <p className="flex flex-wrap gap-x-2.5">
                        {invoice.sender.email && <span>{invoice.sender.email}</span>}
                        {invoice.sender.phone && <span>{invoice.sender.phone}</span>}
                        {invoice.sender.websiteOrSocial && <span>{invoice.sender.websiteOrSocial}</span>}
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <span
                  className="inline-block px-3 py-1 rounded text-[11px] font-bold uppercase tracking-wider"
                  style={{ backgroundColor: palette.primaryHex, color: palette.textOnPrimary }}
                >
                  Invoice
                </span>
                <p className="mt-2 text-lg font-mono font-bold tabular-nums" style={{ color: titleInk }}>
                  {invoice.invoiceNumber || 'INV-001'}
                </p>
              </div>
            </div>
          )}

          {/* STANDARD / EDITORIAL / SWISS / CLASSIC / NOCTURNE / MINIMAL / EXECUTIVE / LEDGER-PRO HEADER */}
          {!isCreator && !isPastel && !isHeritage && (
            <div
              onClick={() => !forExport && onJumpToStep?.(1)}
              title={!forExport && onJumpToStep ? 'Click to edit your business details' : undefined}
              className={`flex flex-wrap items-start justify-between gap-4 sm:gap-6 pb-6 ${
                isClassic ? 'border-b-4 border-double' : isSwiss || isExecutive ? 'border-b-2' : 'border-b'
              } ${interactiveBoxClass}`}
              style={{
                borderColor: isClassic || isSwiss || isExecutive || isDark ? palette.primaryHex : borderCol,
              }}
            >
              <div className="flex items-start gap-3 sm:gap-4 max-w-md min-w-0">
                {renderLogo('w-12 h-12 sm:w-14 sm:h-14', false)}
                <div className="min-w-0">
                  <h2
                    className={`text-xl sm:text-2xl leading-tight tracking-tight break-words ${
                      isEditorial
                        ? 'font-serif font-semibold'
                        : isClassic || isExecutive
                        ? 'font-serif font-bold'
                        : isSwiss
                        ? 'font-sans font-extrabold uppercase tracking-normal'
                        : 'font-sans font-bold'
                    }`}
                    style={{ color: isSenderPlaceholder ? mutedInk : titleInk }}
                  >
                    {senderTitle}
                  </h2>
                  {invoice.sender.tagline && (
                    <p className="mt-1 text-xs font-medium" style={{ color: palette.primaryHex }}>
                      {invoice.sender.tagline}
                    </p>
                  )}
                  <div className="mt-2 space-y-0.5 text-xs break-all" style={{ color: mutedInk }}>
                    {invoice.sender.address && <p>{invoice.sender.address}</p>}
                    {(invoice.sender.email || invoice.sender.phone || invoice.sender.websiteOrSocial) && (
                      <p className="flex flex-wrap gap-x-2.5">
                        {invoice.sender.email && <span>{invoice.sender.email}</span>}
                        {invoice.sender.phone && <span>{invoice.sender.phone}</span>}
                        {invoice.sender.websiteOrSocial && <span>{invoice.sender.websiteOrSocial}</span>}
                      </p>
                    )}
                    {invoice.sender.taxId && <p className="font-mono">{invoice.sender.taxId}</p>}
                  </div>
                </div>
              </div>

              <div className="text-left sm:text-right sm:ml-auto shrink-0">
                <p
                  className="text-xs font-bold uppercase tracking-[0.2em]"
                  style={{ color: palette.primaryHex }}
                >
                  {isExecutive ? 'Tax Invoice' : isLedgerPro ? 'GST / Ledger' : 'Invoice'}
                </p>
                <p className="mt-1 text-xl font-mono font-bold tabular-nums" style={{ color: titleInk }}>
                  {invoice.invoiceNumber || 'INV-001'}
                </p>
                {(isClassic || isSwiss || isExecutive || isLedgerPro) && (
                  <div
                    className="mt-2.5 inline-block px-3 py-1 border text-xs font-mono font-semibold tabular-nums rounded-sm"
                    style={{
                      backgroundColor: palette.softBgHex,
                      borderColor: palette.primaryHex,
                      color: palette.primaryHex,
                    }}
                  >
                    {hasTds ? 'Net Payable' : 'Amount'}: {formattedPayable}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Creator contact sub-bar */}
          {isCreator &&
            (invoice.sender.email ||
              invoice.sender.phone ||
              invoice.sender.websiteOrSocial ||
              invoice.sender.address ||
              invoice.sender.taxId) && (
              <div
                className="flex flex-wrap items-center justify-between gap-4 px-4 py-2.5 rounded-lg border text-xs"
                style={{ backgroundColor: palette.softBgHex, borderColor: palette.borderHex, color: bodyInk }}
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {invoice.sender.email && <span>{invoice.sender.email}</span>}
                  {invoice.sender.phone && <span>{invoice.sender.phone}</span>}
                  {invoice.sender.websiteOrSocial && (
                    <span className="font-semibold" style={{ color: palette.primaryHex }}>
                      {invoice.sender.websiteOrSocial}
                    </span>
                  )}
                  {invoice.sender.address && <span>{invoice.sender.address}</span>}
                </div>
                {invoice.sender.taxId && (
                  <span className="font-mono" style={{ color: mutedInk }}>
                    {invoice.sender.taxId}
                  </span>
                )}
              </div>
            )}

          {/* Metadata / Bill To */}
          {isSwiss || isLedgerPro ? (
            <div
              className={`grid ${forExport ? 'grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'} border`}
              style={{ borderColor: palette.primaryHex }}
            >
              <div
                className={`${forExport ? 'col-span-8' : 'sm:col-span-8'} p-4 border-b sm:border-b-0 sm:border-r`}
                style={{ borderColor: palette.borderHex }}
              >
                {renderBillToBlock()}
              </div>
              <div
                onClick={() => !forExport && onJumpToStep?.(3)}
                className={`${forExport ? 'col-span-4' : 'sm:col-span-4'} p-4 space-y-2.5 ${interactiveBoxClass}`}
                style={{ backgroundColor: palette.softBgHex }}
              >
                {isLedgerPro && (
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider" style={{ color: mutedInk }}>
                      Invoice No.
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold" style={{ color: titleInk }}>
                      {invoice.invoiceNumber || 'INV-001'}
                    </span>
                  </div>
                )}
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider" style={{ color: mutedInk }}>
                    Issue Date
                  </span>
                  <span className="text-xs font-mono tabular-nums font-medium" style={{ color: titleInk }}>
                    {invoice.issueDate || '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider" style={{ color: palette.primaryHex }}>
                    Due Date
                  </span>
                  <span className="text-xs font-mono tabular-nums font-bold" style={{ color: titleInk }}>
                    {invoice.dueDate || '—'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`grid ${forExport ? 'grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'} gap-6 ${
                tpl === 'minimal' || isPastel || isDark ? 'p-5 rounded-lg border' : ''
              }`}
              style={
                tpl === 'minimal' || isPastel || isDark
                  ? { backgroundColor: isPastel ? cardBg : palette.softBgHex, borderColor: palette.borderHex }
                  : undefined
              }
            >
              <div className={forExport ? 'col-span-7' : 'sm:col-span-7'}>
                {renderBillToBlock()}
              </div>
              <div
                onClick={() => !forExport && onJumpToStep?.(3)}
                title={!forExport && onJumpToStep ? 'Click to edit dates' : undefined}
                className={`${forExport ? 'col-span-5 text-right' : 'sm:col-span-5 sm:text-right'} space-y-2.5 ${interactiveBoxClass}`}
              >
                {isHeritage && (
                  <div>
                    <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: mutedInk }}>
                      Invoice Reference
                    </span>
                    <span className="text-sm font-serif font-semibold tabular-nums" style={{ color: titleInk }}>
                      {invoice.invoiceNumber || 'INV-001'}
                    </span>
                  </div>
                )}
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: mutedInk }}>
                    Issue Date
                  </span>
                  <span className="text-sm font-mono tabular-nums" style={{ color: titleInk }}>
                    {invoice.issueDate || '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: palette.primaryHex }}>
                    Due Date
                  </span>
                  <span className="text-sm font-mono tabular-nums font-semibold" style={{ color: titleInk }}>
                    {invoice.dueDate || '—'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Project Title */}
          {invoice.projectTitle.trim() && (
            <div
              onClick={() => !forExport && onJumpToStep?.(3)}
              className={`px-4 py-3 ${sharpCorners ? 'rounded-sm' : 'rounded-lg'} border ${interactiveBoxClass}`}
              style={{ backgroundColor: palette.softBgHex, borderColor: palette.borderHex }}
            >
              <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: palette.primaryHex }}>
                Project / Campaign
              </span>
              <p
                className={`mt-0.5 text-sm font-semibold ${isEditorial || isHeritage ? 'font-serif text-base' : ''}`}
                style={{ color: titleInk }}
              >
                {invoice.projectTitle}
              </p>
            </div>
          )}

          {renderDeliverablesTable({
            showIndex: isLedgerPro,
            fullBorders: isLedgerPro,
          })}

          {/* Bank Details + Totals */}
          <div
            className={`invoice-no-break grid ${forExport ? 'grid-cols-12' : 'grid-cols-1 md:grid-cols-12'} gap-6 pt-2 items-start`}
          >
            <div className={forExport ? 'col-span-7' : 'md:col-span-7'}>
              {renderBankCard(false)}
            </div>
            <div className={forExport ? 'col-span-5' : 'md:col-span-5'}>
              {renderTotalsBlock()}
            </div>
          </div>
        </div>
      </div>

      {renderFooterNotes(isExecutive)}
    </article>
  );
}
