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
  const autoUpi = resolveAutoUpiUri(invoice, totals.netPayable);
  const autoUpiUri = autoUpi?.uri || '';

  const [qrState, setQrState] = useState<{ uri: string; dataUrl: string } | null>(() => {
    if (!autoUpiUri) return null;
    const cached = getCachedQrDataUrl(autoUpiUri);
    return cached ? { uri: autoUpiUri, dataUrl: cached } : null;
  });

  useEffect(() => {
    if (!autoUpiUri) return;
    const cached = getCachedQrDataUrl(autoUpiUri);
    if (cached) {
      setQrState({ uri: autoUpiUri, dataUrl: cached });
      return;
    }
    let cancelled = false;
    void generateUpiQrDataUrl(autoUpiUri)
      .then((dataUrl) => {
        if (!cancelled) {
          setQrState({ uri: autoUpiUri, dataUrl });
        }
      })
      .catch(() => {
        // ignore QR render errors on malformed input
      });
    return () => {
      cancelled = true;
    };
  }, [autoUpiUri]);

  const activeAutoQr = autoUpiUri
    ? qrState?.uri === autoUpiUri
      ? qrState.dataUrl
      : getCachedQrDataUrl(autoUpiUri)
    : null;

  const activeQrSrc =
    invoice.bank.qrMode === 'upload'
      ? invoice.bank.qrCodeDataUrl || null
      : invoice.bank.qrMode === 'auto'
      ? activeAutoQr
      : null;

  const hasBank = hasAnyBankDetails(invoice.bank) || Boolean(activeQrSrc);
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

  const monogram = (senderTitle || 'FB')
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

  const sheetBg = isDark ? '#0B1120' : '#FFFFFF';
  const cardBg = isDark ? '#111827' : '#F8FAFC';
  const borderCol = isDark ? '#1E293B' : '#E2E8F0';
  const titleInk = isDark ? '#F8FAFC' : '#0F172A';
  const bodyInk = isDark ? '#CBD5E1' : '#334155';
  const mutedInk = isDark ? '#94A3B8' : '#64748B';

  const interactiveBoxClass =
    !forExport && onJumpToStep
      ? 'cursor-pointer rounded-lg transition-shadow hover:ring-1 hover:ring-blue-400/70'
      : '';

  const renderLogo = (sizeClass = 'w-14 h-14', onColoredBg = false) => {
    if (invoice.sender.logoDataUrl) {
      return (
        <div
          className={`${sizeClass} rounded-xl overflow-hidden flex items-center justify-center shrink-0 p-1.5 border`}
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

    if (tpl === 'minimal' && !onColoredBg) {
      return null;
    }

    return (
      <div
        className={`${sizeClass} rounded-xl flex items-center justify-center text-sm font-bold tracking-wide shrink-0 border`}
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
        {monogram || 'FB'}
      </div>
    );
  };

  const renderDeliverablesTable = () => {
    const useColoredHeader = isCreator || isSwiss || isPastel || isSidebar || isDark;
    const headerBg = isPastel
      ? palette.highlightBgHex
      : useColoredHeader
      ? palette.tableHeaderBgHex
      : isClassic
      ? palette.softBgHex
      : 'transparent';
    const headerText = isPastel
      ? palette.primaryHex
      : useColoredHeader
      ? palette.tableHeaderTextHex
      : mutedInk;

    return (
      <div
        onClick={() => !forExport && onJumpToStep?.(3)}
        title={!forExport && onJumpToStep ? 'Click to edit deliverables' : undefined}
        className={`overflow-x-auto ${interactiveBoxClass}`}
      >
        <table
          className={`w-full border-collapse text-left ${
            isClassic ? 'border' : ''
          }`}
          style={isClassic ? { borderColor: palette.borderHex } : undefined}
        >
          <thead>
            <tr
              style={{
                backgroundColor: headerBg,
                color: headerText,
                borderBottom: `2px solid ${
                  isSwiss || isClassic ? palette.primaryHex : palette.borderHex
                }`,
              }}
            >
              <th
                className={`py-2.5 ${
                  useColoredHeader || isClassic ? 'px-3.5' : 'pr-4'
                } text-[11px] font-semibold uppercase tracking-wider ${
                  isPastel ? 'rounded-l-lg' : ''
                }`}
              >
                Description
              </th>
              <th className="py-2.5 px-3 text-right text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap">
                Qty
              </th>
              <th className="py-2.5 px-3 text-right text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap">
                Rate
              </th>
              <th
                className={`py-2.5 ${
                  useColoredHeader || isClassic ? 'px-3.5' : 'pl-3'
                } text-right text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap ${
                  isPastel ? 'rounded-r-lg' : ''
                }`}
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
                isSwiss && idx % 2 === 1
                  ? palette.softBgHex
                  : 'transparent';

              return (
                <tr
                  key={item.id}
                  className="invoice-no-break"
                  style={{
                    backgroundColor: zebraBg,
                    borderBottom: `1px solid ${borderCol}`,
                  }}
                >
                  <td
                    className={`py-3.5 ${
                      useColoredHeader || isClassic ? 'px-3.5' : 'pr-4'
                    } align-top`}
                  >
                    <p
                      className="text-sm font-medium"
                      style={{
                        color: isBlankRow ? mutedInk : titleInk,
                      }}
                    >
                      {item.description.trim() ||
                        (forExport ? '' : `Deliverable / Item ${idx + 1}`)}
                    </p>
                    {item.details.trim() && (
                      <p
                        className="mt-0.5 text-xs leading-relaxed"
                        style={{ color: mutedInk }}
                      >
                        {item.details}
                      </p>
                    )}
                  </td>
                  <td
                    className="py-3.5 px-3 text-right text-sm font-mono tabular-nums align-top whitespace-nowrap"
                    style={{ color: bodyInk }}
                  >
                    {item.quantity}
                  </td>
                  <td
                    className="py-3.5 px-3 text-right text-sm font-mono tabular-nums align-top whitespace-nowrap"
                    style={{ color: bodyInk }}
                  >
                    {formatCurrency(item.rate, invoice.currency)}
                  </td>
                  <td
                    className={`py-3.5 ${
                      useColoredHeader || isClassic ? 'px-3.5' : 'pl-3'
                    } text-right text-sm font-mono tabular-nums font-semibold align-top whitespace-nowrap`}
                    style={{ color: titleInk }}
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
        className={`p-4 rounded-xl border ${compact ? '' : ''}`}
        style={{
          backgroundColor: isClassic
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
          className="text-[11px] font-semibold uppercase tracking-wider mb-2.5"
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
                  : 'flex items-start justify-between gap-4'
                : undefined
            }
          >
            <dl
              className={`flex-1 grid ${compact ? 'grid-cols-1' : 'grid-cols-2'} gap-x-4 gap-y-2 text-xs`}
            >
              {invoice.bank.accountHolder && (
                <div>
                  <dt
                    style={{
                      color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk,
                    }}
                  >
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
                  <dt
                    style={{
                      color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk,
                    }}
                  >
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
                  <dt
                    style={{
                      color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk,
                    }}
                  >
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
                  <dt
                    style={{
                      color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk,
                    }}
                  >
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
                  <dt
                    style={{
                      color: isSidebar ? 'rgba(255,255,255,0.72)' : mutedInk,
                    }}
                  >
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
                  } rounded-lg bg-white p-1.5 border flex items-center justify-center`}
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
                  {autoUpi ? 'Scan to Pay via UPI' : 'Scan to Pay'}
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
    const hasTds = invoice.tdsEnabled && totals.tdsAmount > 0;
    const showTaxableLine =
      totals.discountAmount > 0 && (invoice.taxRate > 0 || hasTds);

    return (
      <div className="space-y-2.5">
        <div
          className="flex items-center justify-between text-sm"
          style={{ color: bodyInk }}
        >
          <span>Subtotal</span>
          <span className="font-mono tabular-nums">
            {formatCurrency(totals.subtotal, invoice.currency)}
          </span>
        </div>

        {totals.discountAmount > 0 && (
          <div
            className="flex items-center justify-between text-sm"
            style={{ color: bodyInk }}
          >
            <span>
              Discount
              {invoice.discountType === 'percent'
                ? ` (${invoice.discountValue}%)`
                : ''}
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
              <div
                className="flex items-center justify-between text-sm"
                style={{ color: bodyInk }}
              >
                <span>CGST ({halfGstRate}%)</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.cgstAmount, invoice.currency)}
                </span>
              </div>
              <div
                className="flex items-center justify-between text-sm"
                style={{ color: bodyInk }}
              >
                <span>SGST ({halfGstRate}%)</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(totals.sgstAmount, invoice.currency)}
                </span>
              </div>
            </>
          ) : (
            <div
              className="flex items-center justify-between text-sm"
              style={{ color: bodyInk }}
            >
              <span>IGST ({invoice.taxRate}%)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(totals.igstAmount, invoice.currency)}
              </span>
            </div>
          )
        ) : (
          invoice.taxRate > 0 && (
            <div
              className="flex items-center justify-between text-sm"
              style={{ color: bodyInk }}
            >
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
            <div
              className="flex items-center justify-between text-sm"
              style={{ color: bodyInk }}
            >
              <span>Less: TDS ({invoice.tdsRate}% on base)</span>
              <span className="font-mono tabular-nums">
                -{formatCurrency(totals.tdsAmount, invoice.currency)}
              </span>
            </div>
          </>
        )}

        <div
          className="mt-3 p-3.5 rounded-xl flex items-baseline justify-between border"
          style={{
            backgroundColor:
              isSwiss || isCreator ? palette.primaryHex : palette.highlightBgHex,
            borderColor: palette.primaryHex,
            color: isSwiss || isCreator ? palette.textOnPrimary : titleInk,
          }}
        >
          <span className="text-xs font-semibold uppercase tracking-wider">
            {hasTds ? 'Net Payable' : 'Total Due'}
          </span>
          <span
            className="text-2xl font-bold font-mono tabular-nums"
            style={{
              color:
                isSwiss || isCreator
                  ? palette.textOnPrimary
                  : isDark
                  ? titleInk
                  : palette.primaryHex,
            }}
          >
            {formatCurrency(hasTds ? totals.netPayable : totals.total, invoice.currency)}
          </span>
        </div>
      </div>
    );
  };

  const renderFooterNotes = () => {
    if (!invoice.paymentTerms.trim() && !invoice.notes.trim()) return null;
    return (
      <div
        className={`${
          forExport ? 'px-10 pb-9' : 'px-7 sm:px-10 pb-8'
        } pt-4 border-t space-y-1.5 text-xs`}
        style={{ borderColor: borderCol, color: mutedInk }}
      >
        {invoice.paymentTerms.trim() && (
          <p>
            <span className="font-semibold" style={{ color: titleInk }}>
              Terms:{' '}
            </span>
            {invoice.paymentTerms}
          </p>
        )}
        {invoice.notes.trim() && (
          <p className="leading-relaxed">{invoice.notes}</p>
        )}
      </div>
    );
  };

  // --- TEMPLATE 3: SPLIT SIDEBAR ARCHITECTURE ---
  if (isSidebar) {
    return (
      <article
        aria-label={forExport ? undefined : 'Live invoice document preview'}
        data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
        data-template={invoice.templateId}
        style={{ backgroundColor: sheetBg, color: titleInk, borderColor: borderCol }}
        className={
          forExport
            ? 'w-[794px] min-h-[1123px] flex flex-row'
            : 'invoice-paper border rounded-2xl shadow-xs overflow-hidden flex flex-col md:flex-row'
        }
      >
        {/* Colored Vertical Left Sidebar */}
        <aside
          className={`${
            forExport ? 'w-[275px] shrink-0' : 'md:w-[35%] shrink-0'
          } p-7 flex flex-col justify-between gap-8`}
          style={{
            backgroundColor: palette.primaryHex,
            color: palette.textOnPrimary,
          }}
        >
          <div className="space-y-6">
            <div
              onClick={() => !forExport && onJumpToStep?.(1)}
              className={`space-y-3 ${!forExport && onJumpToStep ? 'cursor-pointer' : ''}`}
            >
              {renderLogo('w-16 h-16', true)}
              <div>
                <h2 className="text-xl font-bold leading-snug tracking-tight">
                  {senderTitle}
                </h2>
                {invoice.sender.tagline && (
                  <p className="mt-1 text-xs opacity-85">
                    {invoice.sender.tagline}
                  </p>
                )}
              </div>
              <div className="space-y-1 text-xs opacity-85 pt-2 border-t border-white/20">
                {invoice.sender.email && <p>{invoice.sender.email}</p>}
                {invoice.sender.phone && <p>{invoice.sender.phone}</p>}
                {invoice.sender.websiteOrSocial && (
                  <p>{invoice.sender.websiteOrSocial}</p>
                )}
                {invoice.sender.address && <p>{invoice.sender.address}</p>}
                {invoice.sender.taxId && (
                  <p className="font-mono">{invoice.sender.taxId}</p>
                )}
              </div>
            </div>

            {renderBankCard(true)}
          </div>

          <div className="text-[11px] opacity-80 space-y-1 pt-4 border-t border-white/20">
            <p className="uppercase tracking-wider font-semibold">Invoice Ref</p>
            <p className="font-mono font-bold text-sm">
              {invoice.invoiceNumber || 'INV-001'}
            </p>
          </div>
        </aside>

        {/* Right Main Content Sheet */}
        <div className="flex-1 flex flex-col justify-between">
          <div className={forExport ? 'p-10 space-y-8' : 'p-7 sm:p-9 space-y-8'}>
            <div className="flex items-start justify-between gap-4 pb-5 border-b" style={{ borderColor: borderCol }}>
              <div
                onClick={() => !forExport && onJumpToStep?.(2)}
                className={`space-y-1 ${interactiveBoxClass}`}
              >
                <p
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: palette.primaryHex }}
                >
                  Bill To
                </p>
                <p
                  className="text-lg font-bold"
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
                  <p className="text-xs pt-1 flex flex-wrap gap-x-3" style={{ color: bodyInk }}>
                    {invoice.client.email && <span>{invoice.client.email}</span>}
                    {invoice.client.phone && <span>{invoice.client.phone}</span>}
                  </p>
                )}
              </div>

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

  // --- ALL OTHER 7 DISTINCT ARCHITECTURAL TEMPLATES ---
  return (
    <article
      aria-label={forExport ? undefined : 'Live invoice document preview'}
      data-testid={forExport ? 'invoice-export-sheet' : 'invoice-preview-sheet'}
      data-template={invoice.templateId}
      style={{ backgroundColor: sheetBg, color: titleInk, borderColor: borderCol }}
      className={
        forExport
          ? 'w-[794px] min-h-[1123px] flex flex-col justify-between'
          : 'invoice-paper border rounded-2xl shadow-xs overflow-hidden'
      }
    >
      <div>
        {/* SWISS TOP GEOMETRIC ACCENT BAR */}
        {isSwiss && (
          <div className="h-3 w-full" style={{ backgroundColor: palette.primaryHex }} />
        )}

        {/* CREATOR FULL-BLEED COLOR BANNER HEADER */}
        {isCreator && (
          <div
            onClick={() => !forExport && onJumpToStep?.(1)}
            title={!forExport && onJumpToStep ? 'Click to edit your brand or template' : undefined}
            className={`px-9 py-8 flex items-start justify-between gap-6 ${
              !forExport && onJumpToStep ? 'cursor-pointer' : ''
            }`}
            style={{
              backgroundColor: palette.primaryHex,
              color: palette.textOnPrimary,
            }}
          >
            <div className="flex items-center gap-4">
              {renderLogo('w-14 h-14', true)}
              <div>
                <h2
                  className={`text-2xl font-bold tracking-tight ${
                    isSenderPlaceholder ? 'opacity-80' : ''
                  }`}
                >
                  {senderTitle}
                </h2>
                {invoice.sender.tagline && (
                  <p className="text-xs opacity-90 mt-1">
                    {invoice.sender.tagline}
                  </p>
                )}
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="block text-[11px] uppercase tracking-[0.2em] opacity-85">
                Invoice
              </span>
              <p className="mt-1 text-xl font-mono font-bold tabular-nums">
                {invoice.invoiceNumber || 'INV-001'}
              </p>
            </div>
          </div>
        )}

        <div className={forExport ? 'p-10 space-y-7' : 'p-7 sm:p-10 space-y-7'}>
          {/* PASTEL SOFT CARD HEADER */}
          {isPastel && (
            <div
              onClick={() => !forExport && onJumpToStep?.(1)}
              className={`p-6 rounded-2xl border flex items-start justify-between gap-6 ${interactiveBoxClass}`}
              style={{
                backgroundColor: palette.softBgHex,
                borderColor: palette.borderHex,
              }}
            >
              <div className="flex items-start gap-4">
                {renderLogo('w-14 h-14', false)}
                <div>
                  <h2 className="text-2xl font-bold tracking-tight" style={{ color: titleInk }}>
                    {senderTitle}
                  </h2>
                  {invoice.sender.tagline && (
                    <p className="text-xs mt-1" style={{ color: palette.primaryHex }}>
                      {invoice.sender.tagline}
                    </p>
                  )}
                  <div className="mt-2 space-y-0.5 text-xs" style={{ color: mutedInk }}>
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
              <div className="text-right shrink-0">
                <span
                  className="inline-block px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider"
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

          {/* STANDARD / EDITORIAL / SWISS / CLASSIC / NOCTURNE / MINIMAL HEADER */}
          {!isCreator && !isPastel && (
            <div
              onClick={() => !forExport && onJumpToStep?.(1)}
              title={!forExport && onJumpToStep ? 'Click to edit your business details' : undefined}
              className={`flex items-start justify-between gap-6 pb-6 ${
                isClassic ? 'border-b-4 border-double' : isSwiss ? 'border-b-2' : 'border-b'
              } ${interactiveBoxClass}`}
              style={{
                borderColor: isClassic || isSwiss || isDark ? palette.primaryHex : borderCol,
              }}
            >
              <div className="flex items-start gap-4 max-w-md">
                {renderLogo('w-14 h-14', false)}
                <div>
                  <h2
                    className={`text-2xl leading-tight tracking-tight ${
                      isEditorial
                        ? 'font-serif font-semibold'
                        : isClassic
                        ? 'font-serif font-bold'
                        : isSwiss
                        ? 'font-sans font-extrabold uppercase tracking-normal'
                        : 'font-sans font-bold'
                    }`}
                    style={{
                      color: isSenderPlaceholder ? mutedInk : titleInk,
                    }}
                  >
                    {senderTitle}
                  </h2>
                  {invoice.sender.tagline && (
                    <p className="mt-1 text-xs font-medium" style={{ color: palette.primaryHex }}>
                      {invoice.sender.tagline}
                    </p>
                  )}
                  <div className="mt-2 space-y-0.5 text-xs" style={{ color: mutedInk }}>
                    {invoice.sender.address && <p>{invoice.sender.address}</p>}
                    {(invoice.sender.email ||
                      invoice.sender.phone ||
                      invoice.sender.websiteOrSocial) && (
                      <p className="flex flex-wrap gap-x-2.5">
                        {invoice.sender.email && <span>{invoice.sender.email}</span>}
                        {invoice.sender.phone && <span>{invoice.sender.phone}</span>}
                        {invoice.sender.websiteOrSocial && (
                          <span>{invoice.sender.websiteOrSocial}</span>
                        )}
                      </p>
                    )}
                    {invoice.sender.taxId && (
                      <p className="font-mono">{invoice.sender.taxId}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-right ml-auto shrink-0">
                <p
                  className="text-xs font-bold uppercase tracking-[0.2em]"
                  style={{ color: palette.primaryHex }}
                >
                  Invoice
                </p>
                <p
                  className="mt-1 text-xl font-mono font-bold tabular-nums"
                  style={{ color: titleInk }}
                >
                  {invoice.invoiceNumber || 'INV-001'}
                </p>
                {(isClassic || isSwiss) && (
                  <div
                    className="mt-2.5 inline-block px-3 py-1 border text-xs font-mono font-semibold tabular-nums rounded"
                    style={{
                      backgroundColor: palette.softBgHex,
                      borderColor: palette.primaryHex,
                      color: palette.primaryHex,
                    }}
                  >
                    {invoice.tdsEnabled && totals.tdsAmount > 0
                      ? 'Net Payable'
                      : 'Amount'}
                    :{' '}
                    {formatCurrency(
                      invoice.tdsEnabled && totals.tdsAmount > 0
                        ? totals.netPayable
                        : totals.total,
                      invoice.currency
                    )}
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
                style={{
                  backgroundColor: palette.softBgHex,
                  borderColor: palette.borderHex,
                  color: bodyInk,
                }}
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

          {/* SWISS BOXED METADATA BAR */}
          {isSwiss ? (
            <div
              className={`grid ${
                forExport ? 'grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'
              } border`}
              style={{ borderColor: palette.primaryHex }}
            >
              <div
                onClick={() => !forExport && onJumpToStep?.(2)}
                className={`${
                  forExport ? 'col-span-8' : 'sm:col-span-8'
                } p-4 border-b sm:border-b-0 sm:border-r ${interactiveBoxClass}`}
                style={{ borderColor: palette.borderHex }}
              >
                <p
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: palette.primaryHex }}
                >
                  Bill To
                </p>
                <p className="mt-1 text-base font-bold" style={{ color: isClientPlaceholder ? mutedInk : titleInk }}>
                  {clientPrimary}
                </p>
                {invoice.client.company && invoice.client.name && (
                  <p className="text-xs" style={{ color: bodyInk }}>Attn: {invoice.client.name}</p>
                )}
                {invoice.client.address && (
                  <p className="text-xs mt-1" style={{ color: mutedInk }}>{invoice.client.address}</p>
                )}
                {(invoice.client.email || invoice.client.phone) && (
                  <p className="text-xs mt-1 flex flex-wrap gap-x-3" style={{ color: bodyInk }}>
                    {invoice.client.email && <span>{invoice.client.email}</span>}
                    {invoice.client.phone && <span>{invoice.client.phone}</span>}
                  </p>
                )}
              </div>
              <div
                onClick={() => !forExport && onJumpToStep?.(3)}
                className={`${forExport ? 'col-span-4' : 'sm:col-span-4'} p-4 space-y-2.5 ${interactiveBoxClass}`}
                style={{ backgroundColor: palette.softBgHex }}
              >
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
            /* Bill To & Dates for Editorial / Minimal / Creator / Classic / Pastel / Nocturne */
            <div
              className={`grid ${
                forExport ? 'grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'
              } gap-6 ${
                tpl === 'minimal' || isPastel || isDark
                  ? 'p-5 rounded-xl border'
                  : ''
              }`}
              style={
                tpl === 'minimal' || isPastel || isDark
                  ? {
                      backgroundColor: isPastel ? cardBg : palette.softBgHex,
                      borderColor: palette.borderHex,
                    }
                  : undefined
              }
            >
              <div
                onClick={() => !forExport && onJumpToStep?.(2)}
                title={!forExport && onJumpToStep ? 'Click to edit client details' : undefined}
                className={`${
                  forExport ? 'col-span-7' : 'sm:col-span-7'
                } space-y-1 ${interactiveBoxClass}`}
              >
                <p
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: palette.primaryHex }}
                >
                  Bill To
                </p>
                <p
                  className="text-base font-semibold"
                  style={{
                    color: isClientPlaceholder ? mutedInk : titleInk,
                  }}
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
                  <div
                    className="pt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs"
                    style={{ color: bodyInk }}
                  >
                    {invoice.client.email && <span>{invoice.client.email}</span>}
                    {invoice.client.phone && <span>{invoice.client.phone}</span>}
                  </div>
                )}
              </div>

              <div
                onClick={() => !forExport && onJumpToStep?.(3)}
                title={!forExport && onJumpToStep ? 'Click to edit dates' : undefined}
                className={`${
                  forExport ? 'col-span-5 text-right' : 'sm:col-span-5 sm:text-right'
                } space-y-2.5 ${interactiveBoxClass}`}
              >
                <div>
                  <span
                    className="block text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: mutedInk }}
                  >
                    Issue Date
                  </span>
                  <span
                    className="text-sm font-mono tabular-nums"
                    style={{ color: titleInk }}
                  >
                    {invoice.issueDate || '—'}
                  </span>
                </div>
                <div>
                  <span
                    className="block text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: palette.primaryHex }}
                  >
                    Due Date
                  </span>
                  <span
                    className="text-sm font-mono tabular-nums font-semibold"
                    style={{ color: titleInk }}
                  >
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
              className={`px-4 py-3 rounded-xl border ${interactiveBoxClass}`}
              style={{
                backgroundColor: palette.softBgHex,
                borderColor: palette.borderHex,
              }}
            >
              <span
                className="block text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: palette.primaryHex }}
              >
                Project / Campaign
              </span>
              <p
                className={`mt-0.5 text-sm font-semibold ${
                  isEditorial ? 'font-serif text-base' : ''
                }`}
                style={{ color: titleInk }}
              >
                {invoice.projectTitle}
              </p>
            </div>
          )}

          {renderDeliverablesTable()}

          {/* Bank Details + Totals */}
          <div
            className={`invoice-no-break grid ${
              forExport ? 'grid-cols-12' : 'grid-cols-1 md:grid-cols-12'
            } gap-6 pt-2 items-start`}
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

      {renderFooterNotes()}
    </article>
  );
}
