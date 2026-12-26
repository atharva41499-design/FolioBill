import {
  Download,
  FileSpreadsheet,
  FileText,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import type { CurrencyCode, InvoiceData } from '../types/invoice';
import { saveBlobToDeviceStorage } from '../utils/deviceFiles';
import { formatCurrency } from '../utils/invoiceMath';
import {
  buildMonthlyStatement,
  buildStatementCsv,
  buildStatementFilename,
  buildStatementPdfBlob,
  getAvailableStatementClients,
  getAvailableStatementCurrencies,
  getAvailableStatementMonths,
} from '../utils/statements';

interface StatementExportModalProps {
  open: boolean;
  invoices: InvoiceData[];
  initialClientKey?: string;
  businessName?: string;
  onClose: () => void;
  onNotice?: (message: string) => void;
}

export function StatementExportModal({
  open,
  invoices,
  initialClientKey = 'all',
  businessName,
  onClose,
  onNotice,
}: StatementExportModalProps) {
  const { t } = useLanguage();
  const prefersReduced = useReducedMotion() ?? false;
  const monthOptions = useMemo(() => getAvailableStatementMonths(invoices), [invoices]);
  const clientOptions = useMemo(() => getAvailableStatementClients(invoices), [invoices]);
  const currencyOptions = useMemo(() => getAvailableStatementCurrencies(invoices), [invoices]);

  const [monthKey, setMonthKey] = useState<string>(() => monthOptions[0]?.key || 'all');
  const [clientKey, setClientKey] = useState<string>(initialClientKey || 'all');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyCode | 'all'>('all');
  const [previewTab, setPreviewTab] = useState<'clients' | 'ledger'>('clients');
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (open) {
      setClientKey(initialClientKey || 'all');
      if (monthOptions.length > 0 && monthKey !== 'all' && !monthOptions.some((m) => m.key === monthKey)) {
        setMonthKey(monthOptions[0].key);
      }
    }
  }, [open, initialClientKey, monthOptions, monthKey]);

  const statement = useMemo(
    () =>
      buildMonthlyStatement(invoices, {
        monthKey,
        clientKey,
        currencyFilter,
      }),
    [invoices, monthKey, clientKey, currencyFilter]
  );

  const primarySummary = statement.currencySummaries[0] || null;

  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      const csv = buildStatementCsv(statement);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const filename = buildStatementFilename(statement, 'csv');
      const result = await saveBlobToDeviceStorage(blob, filename, {
        description: 'Monthly Invoice Statement (CSV)',
        mimeType: 'text/csv',
        extension: '.csv',
      });
      if (result.method !== 'cancelled') {
        onNotice?.(`Saved CSV statement (${filename}).`);
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      const { blob, filename } = buildStatementPdfBlob(statement, businessName);
      const result = await saveBlobToDeviceStorage(blob, filename, {
        description: 'Monthly Invoice Statement (PDF)',
        mimeType: 'application/pdf',
        extension: '.pdf',
      });
      if (result.method !== 'cancelled') {
        onNotice?.(`Saved PDF statement (${filename}).`);
      }
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Export monthly statement"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0A110F]/55 backdrop-blur-[2px]"
          />

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full sm:max-w-3xl max-h-[92svh] flex flex-col bg-[#F7F5EF] dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-t-2xl sm:rounded-xl shadow-tint-lg overflow-hidden overlap-fade-group"
          >
            {/* Header */}
            <div className="px-5 py-4 bg-white dark:bg-[#0D1613] border-b border-[#DDD9CC] dark:border-[#20302A] flex items-start justify-between gap-4 shrink-0">
              <div>
                <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#0F3D34] dark:text-[#F2F4F1] leading-tight">
                  {t.statements.title}
                </h2>
                <p className="mt-0.5 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                  {t.statements.subtitle}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close statement dialog"
                onClick={onClose}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md border border-[#DDD9CC] dark:border-[#20302A] text-[#49544F] dark:text-[#9CA9A3] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {/* Filter Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#5C6761] dark:text-[#9CA9A3]">
                    Month
                  </span>
                  <select
                    value={monthKey}
                    onChange={(e) => setMonthKey(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#141917] dark:text-[#F2F4F1] focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                  >
                    <option value="all">All Months</option>
                    {monthOptions.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#5C6761] dark:text-[#9CA9A3]">
                    Client
                  </span>
                  <select
                    value={clientKey}
                    onChange={(e) => setClientKey(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#141917] dark:text-[#F2F4F1] focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                  >
                    <option value="all">All Clients</option>
                    {clientOptions.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#5C6761] dark:text-[#9CA9A3]">
                    Currency
                  </span>
                  <select
                    value={currencyFilter}
                    onChange={(e) => setCurrencyFilter(e.target.value as CurrencyCode | 'all')}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#141917] dark:text-[#F2F4F1] focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                  >
                    <option value="all">All Currencies</option>
                    {currencyOptions.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 bg-white dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#DDD9CC] dark:divide-[#20302A]">
                <div className="p-3.5">
                  <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">Generated</p>
                  <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
                    {statement.totalsAcrossAll.generatedCount}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#6F7A74] dark:text-[#72807A] tabular-nums">
                    {statement.totalsAcrossAll.overdueCount} overdue · {statement.totalsAcrossAll.draftCount} draft
                  </p>
                </div>

                <div className="p-3.5">
                  <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">Paid in Period</p>
                  <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-[#34D399]">
                    {statement.totalsAcrossAll.paidInMonthCount}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#6F7A74] dark:text-[#72807A] tabular-nums">
                    {statement.totalsAcrossAll.fullyPaidInMonthCount} fully settled
                  </p>
                </div>

                <div className="p-3.5">
                  <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                    {primarySummary ? `Billed (${primarySummary.currency})` : 'Total Billed'}
                  </p>
                  <p className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1] truncate">
                    {primarySummary
                      ? formatCurrency(primarySummary.totalBilled, primarySummary.currency)
                      : '0.00'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#6F7A74] dark:text-[#72807A] tabular-nums">
                    {statement.currencySummaries.length > 1
                      ? `+${statement.currencySummaries.length - 1} more currency`
                      : primarySummary && primarySummary.totalTax > 0
                      ? `Tax ${formatCurrency(primarySummary.totalTax, primarySummary.currency)}`
                      : 'Net target'}
                  </p>
                </div>

                <div className="p-3.5">
                  <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                    {primarySummary ? `Collected (${primarySummary.currency})` : 'Collected'}
                  </p>
                  <p className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-emerald-700 dark:text-[#34D399] truncate">
                    {primarySummary
                      ? formatCurrency(primarySummary.totalCollectedInMonth, primarySummary.currency)
                      : '0.00'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#B48232] dark:text-[#D8A857] tabular-nums">
                    {primarySummary
                      ? `Due ${formatCurrency(primarySummary.generatedBalanceDue, primarySummary.currency)}`
                      : 'No dues'}
                  </p>
                </div>
              </div>

              {/* Preview Table Tabs */}
              <div className="space-y-3">
                <div className="flex items-center gap-1 p-1 rounded-md bg-[#EBE7DC] dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] w-fit">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('clients')}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      previewTab === 'clients'
                        ? 'bg-white dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1] shadow-sm'
                        : 'text-[#5C6761] dark:text-[#9CA9A3]'
                    }`}
                  >
                    Client Summary ({statement.clientBreakdown.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('ledger')}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      previewTab === 'ledger'
                        ? 'bg-white dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1] shadow-sm'
                        : 'text-[#5C6761] dark:text-[#9CA9A3]'
                    }`}
                  >
                    Invoice Ledger ({statement.rows.length})
                  </button>
                </div>

                <div className="bg-white dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg overflow-hidden">
                  {statement.rows.length === 0 ? (
                    <div className="px-5 py-10 text-center space-y-1">
                      <p className="text-sm font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
                        No invoices or payments in {statement.monthLabel}
                      </p>
                      <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                        Choose another month or switch client filter to inspect earlier billing activity.
                      </p>
                    </div>
                  ) : previewTab === 'clients' ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F8F6F0] dark:bg-[#111B18] border-b border-[#DDD9CC] dark:border-[#20302A] text-[#5C6761] dark:text-[#9CA9A3]">
                          <tr>
                            <th className="py-2.5 px-4 font-medium">Client</th>
                            <th className="py-2.5 px-3 font-medium text-right">Generated</th>
                            <th className="py-2.5 px-3 font-medium text-right">Paid</th>
                            <th className="py-2.5 px-3 font-medium text-right">Billed</th>
                            <th className="py-2.5 px-3 font-medium text-right">Collected</th>
                            <th className="py-2.5 px-4 font-medium text-right">Balance Due</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EBE7DC] dark:divide-[#20302A]">
                          {statement.clientBreakdown.map((c) => (
                            <tr key={`${c.clientKey}-${c.currency}`}>
                              <td className="py-2.5 px-4">
                                <p className="font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
                                  {c.clientLabel}
                                </p>
                                {c.clientEmail && (
                                  <p className="text-[10px] text-[#6F7A74] dark:text-[#72807A] truncate max-w-[180px]">
                                    {c.clientEmail}
                                  </p>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#2E3834] dark:text-[#C9D3CE]">
                                {c.generatedCount}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-[#34D399]">
                                {c.paidInMonthCount}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
                                {formatCurrency(c.totalBilled, c.currency)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-[#34D399]">
                                {formatCurrency(c.collectedInMonth, c.currency)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#B48232] dark:text-[#D8A857]">
                                {c.balanceDue > 0 ? formatCurrency(c.balanceDue, c.currency) : 'Settled'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F8F6F0] dark:bg-[#111B18] border-b border-[#DDD9CC] dark:border-[#20302A] text-[#5C6761] dark:text-[#9CA9A3]">
                          <tr>
                            <th className="py-2.5 px-4 font-medium">Invoice #</th>
                            <th className="py-2.5 px-3 font-medium">Client</th>
                            <th className="py-2.5 px-3 font-medium">Issued</th>
                            <th className="py-2.5 px-3 font-medium">Status</th>
                            <th className="py-2.5 px-3 font-medium text-right">Billed</th>
                            <th className="py-2.5 px-3 font-medium text-right">Collected</th>
                            <th className="py-2.5 px-4 font-medium text-right">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EBE7DC] dark:divide-[#20302A]">
                          {statement.rows.map((r) => (
                            <tr key={r.invoiceId}>
                              <td className="py-2.5 px-4 font-mono font-medium text-[#0F3D34] dark:text-[#F2F4F1] whitespace-nowrap">
                                {r.invoiceNumber}
                              </td>
                              <td className="py-2.5 px-3 text-[#2E3834] dark:text-[#E5EBE7] truncate max-w-[150px]">
                                {r.clientLabel}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] tabular-nums text-[#5C6761] dark:text-[#9CA9A3] whitespace-nowrap">
                                {r.issueDate || '-'}
                              </td>
                              <td className="py-2.5 px-3 capitalize text-[11px] font-medium whitespace-nowrap">
                                <span
                                  className={
                                    r.statusLabel === 'paid'
                                      ? 'text-emerald-700 dark:text-[#34D399]'
                                      : r.statusLabel === 'overdue'
                                      ? 'text-rose-700 dark:text-rose-400'
                                      : r.statusLabel === 'partial'
                                      ? 'text-[#B48232] dark:text-[#D8A857]'
                                      : 'text-[#49544F] dark:text-[#9CA9A3]'
                                  }
                                >
                                  {r.statusLabel}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F3D34] dark:text-[#F2F4F1] whitespace-nowrap">
                                {formatCurrency(r.billedAmount, r.currency)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-[#34D399] whitespace-nowrap">
                                {formatCurrency(r.collectedInMonth, r.currency)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#B48232] dark:text-[#D8A857] whitespace-nowrap">
                                {r.balanceDue > 0 ? formatCurrency(r.balanceDue, r.currency) : 'Settled'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Export Actions */}
            <div className="px-5 py-3.5 bg-white dark:bg-[#0D1613] border-t border-[#DDD9CC] dark:border-[#20302A] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <p className="text-[11px] text-[#6F7A74] dark:text-[#72807A] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                {statement.monthLabel} · {statement.clientLabel}
              </p>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExportCsv()}
                  className="flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#C9C4B4] dark:border-[#2B4038] bg-[#F7F5EF] dark:bg-[#111B18] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Export CSV
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExportPdf()}
                  className="flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {isExporting ? 'Generating...' : 'Download PDF Statement'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
