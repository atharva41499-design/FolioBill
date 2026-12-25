import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Link2,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type {
  InvoiceData,
  PaymentProvider,
  PaymentRecord,
} from '../types/invoice';
import { formatCurrency } from '../utils/invoiceMath';
import {
  PAYMENT_METHOD_LABELS,
  formatPaymentReceiptText,
  getInvoicePaymentSummary,
  isValidPaymentLinkInput,
  sanitizePaymentLinkUrl,
} from '../utils/payments';

interface PaymentManagerModalProps {
  open: boolean;
  invoice: InvoiceData | null;
  onClose: () => void;
  onUpdatePaymentLink: (invoiceId: string, link: string) => void;
  onRecordPayment: (
    invoiceId: string,
    input: {
      amount: number;
      method: PaymentProvider;
      paidAtDate: string;
      reference: string;
      note: string;
      markPaidIfSettled: boolean;
    }
  ) => Promise<void>;
  onDeletePayment: (invoiceId: string, paymentId: string) => Promise<void>;
}

const METHOD_OPTIONS: PaymentProvider[] = [
  'bank',
  'upi',
  'paypal',
  'cash',
  'other',
];

export function PaymentManagerModal({
  open,
  invoice,
  onClose,
  onUpdatePaymentLink,
  onRecordPayment,
  onDeletePayment,
}: PaymentManagerModalProps) {
  const [manualLink, setManualLink] = useState('');
  const [linkSavedMsg, setLinkSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState<PaymentProvider>('bank');
  const [paidAtDate, setPaidAtDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [markPaidIfSettled, setMarkPaidIfSettled] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !invoice) return;
    setManualLink(invoice.paymentLink || '');
    const summary = getInvoicePaymentSummary(invoice);
    setAmountInput(summary.balanceDue > 0 ? summary.balanceDue.toFixed(2) : '');
    setMethod(invoice.currency === 'INR' ? 'upi' : 'bank');
    setPaidAtDate(new Date().toISOString().slice(0, 10));
    setReference('');
    setNote('');
    setErrorMsg(null);
    setLinkSavedMsg(null);
  }, [open, invoice?.id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !invoice) return null;

  const summary = getInvoicePaymentSummary(invoice);
  const progressPct =
    summary.payableTotal > 0
      ? Math.min(100, Math.round((summary.amountPaid / summary.payableTotal) * 100))
      : 0;
  const safeManualLink = sanitizePaymentLinkUrl(manualLink);
  const manualLinkValid = isValidPaymentLinkInput(manualLink);
  const payments: PaymentRecord[] = Array.isArray(invoice.payments)
    ? invoice.payments
    : [];

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === key ? null : cur));
      }, 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSaveManualLink = () => {
    setErrorMsg(null);
    if (!manualLinkValid) {
      setErrorMsg('Please enter a valid https:// payment link URL.');
      return;
    }
    const clean = sanitizePaymentLinkUrl(manualLink);
    onUpdatePaymentLink(invoice.id, clean);
    setLinkSavedMsg(clean ? 'Payment link saved to invoice.' : 'Payment link cleared.');
    window.setTimeout(() => setLinkSavedMsg(null), 2500);
  };

  const handleSubmitPayment = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsedAmount = Number(amountInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Enter a payment amount greater than zero.');
      return;
    }
    setBusyAction('record');
    try {
      await onRecordPayment(invoice.id, {
        amount: Math.round((parsedAmount + Number.EPSILON) * 100) / 100,
        method,
        paidAtDate,
        reference: reference.trim(),
        note: note.trim(),
        markPaidIfSettled,
      });
      const nextRemaining = Math.max(0, summary.balanceDue - parsedAmount);
      setAmountInput(nextRemaining > 0.01 ? nextRemaining.toFixed(2) : '');
      setReference('');
      setNote('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not record payment.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DDD9CC] dark:border-[#20302A] flex items-start justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#0F3D34] dark:text-[#F2F4F1]" aria-hidden="true" />
              <h2
                id="payment-modal-title"
                className="text-base font-semibold text-[#0F3D34] dark:text-[#F2F4F1]"
              >
                Payments &amp; Receipts — {invoice.invoiceNumber || 'Invoice'}
              </h2>
            </div>
            <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3]">
              {invoice.client.company || invoice.client.name || 'Client'} · Attach your own payment link, record received payments, and copy receipts.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payments dialog"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          {/* Balance Strip */}
          <div className="p-4 rounded-md bg-zinc-50 dark:bg-[#182621]/60 border border-[#DDD9CC] dark:border-[#20302A] space-y-3">
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <span className="block text-[#5C6761] dark:text-[#9CA9A3]">Invoice Total</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
                  {formatCurrency(summary.payableTotal, invoice.currency)}
                </span>
              </div>
              <div>
                <span className="block text-[#5C6761] dark:text-[#9CA9A3]">Amount Paid</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(summary.amountPaid, invoice.currency)}
                </span>
              </div>
              <div>
                <span className="block text-[#5C6761] dark:text-[#9CA9A3]">Balance Due</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
                  {formatCurrency(summary.balanceDue, invoice.currency)}
                </span>
              </div>
            </div>
            <div className="h-2 rounded-full bg-zinc-200 dark:bg-[#182621] overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Section 1: Direct Payment Link */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1] flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-zinc-500" aria-hidden="true" />
                Direct Payment Link (Optional)
              </h3>
            </div>
            <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3]">
              Paste any PayPal, Wise, or bank payment link so it appears on your invoice and reminder messages.
            </p>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={manualLink}
                onChange={(e) => setManualLink(e.target.value)}
                placeholder="https://paypal.me/yourstudio or https://wise.com/pay/..."
                aria-label="Direct payment link URL"
                className="flex-1 min-h-[38px] px-3 py-1.5 text-sm bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1] focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleSaveManualLink}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] cursor-pointer"
                >
                  Save Link
                </button>
                {safeManualLink && (
                  <>
                    <button
                      type="button"
                      onClick={() => void copyText('manual_link', safeManualLink)}
                      title="Copy payment link"
                      aria-label="Copy payment link"
                      className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                    >
                      {copiedId === 'manual_link' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <a
                      href={safeManualLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open payment link"
                      aria-label="Open payment link"
                      className="min-h-[38px] inline-flex items-center px-2.5 py-1.5 text-xs rounded-lg border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </>
                )}
              </div>
            </div>

            {linkSavedMsg && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {linkSavedMsg}
              </p>
            )}
          </section>

          <hr className="border-[#DDD9CC] dark:border-[#20302A]" />

          {/* Section 2: Record Full or Partial Payment */}
          <form onSubmit={(e) => void handleSubmitPayment(e)} className="space-y-3">
            <h3 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
              Record a Payment
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="pay-amount"
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
                >
                  Amount ({invoice.currency})
                </label>
                <input
                  id="pay-amount"
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => {
                    let cleaned = e.target.value.replace(/[^0-9.]/g, '');
                    const firstDot = cleaned.indexOf('.');
                    if (firstDot !== -1) {
                      cleaned =
                        cleaned.slice(0, firstDot + 1) +
                        cleaned.slice(firstDot + 1).replace(/\./g, '');
                    }
                    cleaned = cleaned.replace(/^0+(?=\d)/, '');
                    if (cleaned.startsWith('.')) cleaned = `0${cleaned}`;
                    setAmountInput(cleaned);
                  }}
                  placeholder="0.00"
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm font-mono tabular-nums bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1]"
                />
              </div>
              <div>
                <label
                  htmlFor="pay-method"
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
                >
                  Method
                </label>
                <select
                  id="pay-method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentProvider)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 text-sm bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1]"
                >
                  {METHOD_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="pay-date"
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
                >
                  Date Received
                </label>
                <input
                  id="pay-date"
                  type="date"
                  value={paidAtDate}
                  onChange={(e) => setPaidAtDate(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm font-mono bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pay-ref"
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
                >
                  Transaction / UTR / Reference (Optional)
                </label>
                <input
                  id="pay-ref"
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. UTR4298123 or WIRE-104"
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1]"
                />
              </div>
              <div>
                <label
                  htmlFor="pay-note"
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
                >
                  Note (Optional)
                </label>
                <input
                  id="pay-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. 50% project deposit"
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markPaidIfSettled}
                  onChange={(e) => setMarkPaidIfSettled(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-zinc-300"
                />
                Automatically mark invoice Paid when balance reaches zero
              </label>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-40 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                {busyAction === 'record' ? 'Recording...' : 'Record Payment'}
              </button>
            </div>
          </form>

          {/* Section 3: Recorded Payments & Receipts */}
          {payments.length > 0 && (
            <section className="space-y-2.5 pt-2 border-t border-[#DDD9CC] dark:border-[#20302A]">
              <h3 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1] flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-zinc-500" aria-hidden="true" />
                Recorded Payments ({payments.length})
              </h3>
              <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800 rounded-md border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden">
                {payments.map((pay) => (
                  <div
                    key={pay.id}
                    className="p-3 bg-white dark:bg-[#111B18] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(pay.amount, pay.currency)}
                        </span>
                        <span className="text-[#2E3834] dark:text-[#E5EBE7] font-medium">
                          {PAYMENT_METHOD_LABELS[pay.method] || pay.method}
                        </span>
                        <span className="text-zinc-400 font-mono">
                          {pay.paidAtDate || pay.createdAtIso.slice(0, 10)}
                        </span>
                      </div>
                      {(pay.reference || pay.note) && (
                        <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                          {pay.reference && <span className="font-mono">{pay.reference}</span>}
                          {pay.reference && pay.note ? ' · ' : ''}
                          {pay.note}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            `receipt_${pay.id}`,
                            formatPaymentReceiptText(
                              invoice,
                              pay,
                              summary.balanceDue
                            )
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                      >
                        {copiedId === `receipt_${pay.id}` ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                            Copied Receipt
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            Copy Receipt
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeletePayment(invoice.id, pay.id)}
                        aria-label={`Delete payment ${pay.reference || pay.id}`}
                        className="p-1 rounded text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
