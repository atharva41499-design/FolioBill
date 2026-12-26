import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  FileSpreadsheet,
  LogIn,
  Mail,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useMemo, useState, type ChangeEvent } from 'react';
import { motion } from 'motion/react';
import { configuredDatabaseId, firebaseProjectId } from '../lib/firebase';
import type {
  AutomationCapabilities,
  AutomationConfig,
  CurrencyCode,
  DispatchLogEntry,
  InvoiceData,
  InvoiceStatus,
  ScheduledServerJobSummary,
} from '../types/invoice';
import { getInvoiceDaysDelta, type DueReminderCandidate } from '../utils/automation';
import { calculateInvoiceTotalsFor, formatCurrency } from '../utils/invoiceMath';
import { getInvoicePaymentSummary } from '../utils/payments';
import { InvoicePreview } from './InvoicePreview';

export type ReminderAttachmentChannel =
  | 'gmail-pdf'
  | 'email-api-pdf'
  | 'whatsapp-api-pdf'
  | 'share-pdf'
  | 'whatsapp-manual'
  | 'sms-manual';

export type BatchDispatchChannel = 'email-auto' | 'whatsapp-api' | 'both';

export interface BatchDispatchProgress {
  active: boolean;
  total: number;
  completed: number;
  sentCount: number;
  failedCount: number;
  currentLabel: string;
}

interface SavedInvoicesPanelProps {
  user: User | null;
  onSignIn: () => void;
  invoices: InvoiceData[];
  unsyncedIds: string[];
  activeInvoiceId: string;
  defaultCountryCode: string;
  isExportingPdf: boolean;
  automationConfig: AutomationConfig;
  automationCapabilities: AutomationCapabilities;
  dispatchLogs: DispatchLogEntry[];
  dueCandidates: DueReminderCandidate[];
  scheduledServerJobs: ScheduledServerJobSummary[];
  batchProgress: BatchDispatchProgress | null;
  syncWarning?: string | null;
  onUpdateAutomationConfig: (next: AutomationConfig) => void;
  onSyncBackgroundSchedule: (invoices: InvoiceData[]) => Promise<void>;
  onCancelScheduledJob: (jobId: string) => Promise<void>;
  onRunBatchAutomatedDispatch: (
    targets: InvoiceData[],
    channel: BatchDispatchChannel,
    customNote: string,
    triggerKey?: string
  ) => Promise<void>;
  onRetryCloudSync: () => Promise<void>;
  onExportDeviceBackup: () => Promise<void>;
  onImportDeviceBackup: (file: File) => Promise<void>;
  onDispatchReminderWithAttachment: (
    invoice: InvoiceData,
    channel: ReminderAttachmentChannel,
    customNote: string
  ) => Promise<void>;
  onSaveInvoicePdfToDevice: (invoice: InvoiceData) => Promise<void>;
  onLoadInvoice: (invoice: InvoiceData) => void;
  onDuplicateInvoice: (invoice: InvoiceData) => void;
  onDeleteInvoice: (id: string) => void;
  onUpdateStatus: (id: string, status: InvoiceStatus) => void;
  onBulkUpdateStatus?: (ids: string[], status: InvoiceStatus) => void;
  onBulkDelete?: (ids: string[]) => void;
  onNewInvoiceForClient?: (client: InvoiceData['client'], currency: CurrencyCode) => void;
  onCreateBlank: () => void;
  onOpenIntegrations: () => void;
  onOpenFollowUps?: () => void;
  onOpenPayments?: (invoice: InvoiceData) => void;
  onOpenStatements?: () => void;
}

type FilterTab = 'all' | 'draft' | 'sent' | 'overdue' | 'paid';
type SortKey = 'newest' | 'due' | 'amount' | 'number';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function exportInvoicesCsv(invoices: InvoiceData[]) {
  const headers = [
    'Invoice #',
    'Status',
    'Client Name',
    'Company',
    'Email',
    'Phone',
    'Issue Date',
    'Due Date',
    'Currency',
    'Subtotal',
    'Tax',
    'TDS',
    'Net Payable',
    'Project',
  ];
  const rows = invoices.map((inv) => {
    const totals = calculateInvoiceTotalsFor(inv);
    return [
      inv.invoiceNumber,
      isInvoiceOverdue(inv) ? 'overdue' : inv.status,
      inv.client.name,
      inv.client.company,
      inv.client.email,
      inv.client.phone,
      inv.issueDate,
      inv.dueDate,
      inv.currency,
      totals.subtotal.toFixed(2),
      totals.taxAmount.toFixed(2),
      totals.tdsAmount.toFixed(2),
      totals.netPayable.toFixed(2),
      inv.projectTitle,
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  const csv = [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `settled-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function isInvoiceOverdue(inv: InvoiceData): boolean {
  if (inv.status === 'paid') return false;
  const delta = getInvoiceDaysDelta(inv.dueDate);
  return delta !== null && delta > 0;
}

function formatDueRelative(inv: InvoiceData): string {
  if (inv.status === 'paid') return inv.dueDate || 'Settled';
  if (!inv.dueDate) return 'No due date';
  const delta = getInvoiceDaysDelta(inv.dueDate);
  if (delta === null) return inv.dueDate;
  if (delta > 0) return `${delta}d overdue`;
  if (delta === 0) return 'Due today';
  return `In ${Math.abs(delta)}d`;
}

function getReminderStatusLabel(
  inv: InvoiceData,
  autoEnabled: boolean,
  isDueNow: boolean
): string {
  if (inv.status === 'paid') return '';
  if (isDueNow) return 'Reminder due now';
  if (!autoEnabled) return 'Manual follow-up';
  if (!inv.dueDate) return 'Auto on · set due date';
  const delta = getInvoiceDaysDelta(inv.dueDate);
  if (delta === null) return 'Auto-reminder on';
  if (delta < 0) return `Auto check in ${Math.abs(delta)}d`;
  if (delta === 0) return 'Auto check today';
  return `Auto active · ${delta}d late`;
}

export function SavedInvoicesPanel({
  user,
  onSignIn,
  invoices,
  unsyncedIds,
  activeInvoiceId,
  isExportingPdf,
  automationConfig,
  automationCapabilities,
  dispatchLogs,
  dueCandidates,
  batchProgress,
  syncWarning,
  onRetryCloudSync,
  onExportDeviceBackup,
  onImportDeviceBackup,
  onRunBatchAutomatedDispatch,
  onDispatchReminderWithAttachment,
  onSaveInvoicePdfToDevice,
  onLoadInvoice,
  onDuplicateInvoice,
  onDeleteInvoice,
  onUpdateStatus,
  onBulkUpdateStatus,
  onBulkDelete,
  onNewInvoiceForClient,
  onCreateBlank,
  onOpenFollowUps,
  onOpenPayments,
  onOpenStatements,
}: SavedInvoicesPanelProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterTab>('all');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceData | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const unsyncedSet = useMemo(() => new Set(unsyncedIds), [unsyncedIds]);
  const dueCandidateIds = useMemo(
    () => new Set(dueCandidates.map((d) => d.invoice.id)),
    [dueCandidates]
  );
  const isBusy = Boolean(isExportingPdf || batchProgress?.active);

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void onImportDeviceBackup(file);
  };

  // KPI calculations grouped by currency (primary = most frequent)
  const kpis = useMemo(() => {
    const currencyTotals: Record<
      string,
      { total: number; paid: number; outstanding: number; overdue: number; count: number }
    > = {};
    let totalCount = 0;
    let paidCount = 0;
    let outstandingCount = 0;
    let overdueCount = 0;

    for (const inv of invoices) {
      const cur = inv.currency || 'USD';
      if (!currencyTotals[cur]) {
        currencyTotals[cur] = { total: 0, paid: 0, outstanding: 0, overdue: 0, count: 0 };
      }
      const amt = calculateInvoiceTotalsFor(inv).netPayable;
      const bucket = currencyTotals[cur];
      bucket.total += amt;
      bucket.count += 1;
      totalCount += 1;

      if (inv.status === 'paid') {
        bucket.paid += amt;
        paidCount += 1;
      } else {
        bucket.outstanding += amt;
        outstandingCount += 1;
        if (isInvoiceOverdue(inv)) {
          bucket.overdue += amt;
          overdueCount += 1;
        }
      }
    }

    const currencies = Object.keys(currencyTotals).sort(
      (a, b) => currencyTotals[b].count - currencyTotals[a].count
    );
    const primary = (currencies[0] || 'INR') as CurrencyCode;
    const primaryTotals = currencyTotals[primary] || {
      total: 0,
      paid: 0,
      outstanding: 0,
      overdue: 0,
      count: 0,
    };

    const extraTotals = currencies.slice(1).map((c) => ({
      currency: c as CurrencyCode,
      ...currencyTotals[c],
    }));

    return {
      primary,
      primaryTotals,
      extraTotals,
      counts: {
        all: totalCount,
        draft: invoices.filter((i) => i.status === 'draft').length,
        sent: invoices.filter((i) => i.status === 'sent').length,
        overdue: overdueCount,
        paid: paidCount,
        outstanding: outstandingCount,
      },
    };
  }, [invoices]);

  // Unique returning clients derived from saved invoices
  const returningClients = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        client: InvoiceData['client'];
        currency: CurrencyCode;
        count: number;
        totalBilled: number;
        lastUsed: string;
      }
    >();
    for (const inv of invoices) {
      const label = (inv.client.company || inv.client.name || '').trim();
      if (!label) continue;
      const key = `${label.toLowerCase()}|${(inv.client.email || '').trim().toLowerCase()}`;
      const amt = calculateInvoiceTotalsFor(inv).netPayable;
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
        prev.totalBilled += amt;
        if ((inv.updatedAt || inv.issueDate) > prev.lastUsed) {
          prev.lastUsed = inv.updatedAt || inv.issueDate;
          prev.client = inv.client;
          prev.currency = inv.currency;
        }
      } else {
        map.set(key, {
          key,
          client: inv.client,
          currency: inv.currency,
          count: 1,
          totalBilled: amt,
          lastUsed: inv.updatedAt || inv.issueDate || '',
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.lastUsed.localeCompare(a.lastUsed))
      .slice(0, 6);
  }, [invoices]);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = invoices.filter((inv) => {
      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'overdue'
          ? isInvoiceOverdue(inv)
          : inv.status === statusFilter;
      const matchesQuery =
        !q ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.client.name.toLowerCase().includes(q) ||
        inv.client.company.toLowerCase().includes(q) ||
        inv.client.email.toLowerCase().includes(q) ||
        inv.client.phone.toLowerCase().includes(q) ||
        inv.projectTitle.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });

    return list.sort((a, b) => {
      if (sortBy === 'amount') {
        return calculateInvoiceTotalsFor(b).netPayable - calculateInvoiceTotalsFor(a).netPayable;
      }
      if (sortBy === 'due') {
        const da = a.dueDate || '9999-12-31';
        const db = b.dueDate || '9999-12-31';
        return da.localeCompare(db);
      }
      if (sortBy === 'number') {
        return b.invoiceNumber.localeCompare(a.invoiceNumber, undefined, { numeric: true });
      }
      return (b.updatedAt || b.issueDate || '').localeCompare(a.updatedAt || a.issueDate || '');
    });
  }, [invoices, query, statusFilter, sortBy]);

  const visibleIds = filteredAndSorted.map((i) => i.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const selectedInvoices = useMemo(
    () => invoices.filter((inv) => selectedIds.includes(inv.id)),
    [invoices, selectedIds]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const getLatestSentLog = (invoiceId: string): DispatchLogEntry | undefined =>
    dispatchLogs.find((e) => e.invoiceId === invoiceId && e.status === 'sent');

  const handleBulkStatus = (status: InvoiceStatus) => {
    if (selectedIds.length === 0) return;
    if (onBulkUpdateStatus) {
      onBulkUpdateStatus(selectedIds, status);
    } else {
      for (const id of selectedIds) {
        onUpdateStatus(id, status);
      }
    }
    setSelectedIds([]);
  };

  const handleBulkDeleteConfirm = () => {
    if (selectedIds.length === 0) return;
    if (onBulkDelete) {
      onBulkDelete(selectedIds);
    } else {
      for (const id of selectedIds) {
        onDeleteInvoice(id);
      }
    }
    setSelectedIds([]);
    setConfirmBulkDelete(false);
  };

  const statusTabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: kpis.counts.all },
    { id: 'draft', label: 'Draft', count: kpis.counts.draft },
    { id: 'sent', label: 'Sent', count: kpis.counts.sent },
    { id: 'overdue', label: 'Overdue', count: kpis.counts.overdue },
    { id: 'paid', label: 'Paid', count: kpis.counts.paid },
  ];

  const hasSyncAlert = Boolean(unsyncedIds.length > 0 || syncWarning);
  const dbRulesUrl =
    firebaseProjectId && configuredDatabaseId
      ? `https://console.firebase.google.com/project/${firebaseProjectId}/firestore/databases/${encodeURIComponent(
          configuredDatabaseId
        )}/rules`
      : null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-[34px] font-normal tracking-[-0.02em] text-[#0F3D34] dark:text-[#F2F4F1] leading-tight">
            Saved Invoices
          </h1>
          <p className="mt-1 text-sm text-[#5C6761] dark:text-[#9CA9A3]">
            {user
              ? unsyncedIds.length > 0
                ? `Cached on this device · ${unsyncedIds.length} waiting to sync to ${user.email || 'your account'}`
                : `Synced with ${user.email || 'your account'} · ${invoices.length} total records`
              : `Stored locally on this device · Sign in anytime to sync across devices`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] rounded-lg cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              Sign in to sync
            </button>
          )}
          {onOpenStatements && (
            <button
              type="button"
              onClick={onOpenStatements}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F3D34] dark:text-[#34D399] bg-white dark:bg-[#111B18] border border-[#C9C4B4] dark:border-[#2B4038] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              Export Statement
            </button>
          )}
          <button
            type="button"
            disabled={invoices.length === 0}
            onClick={() => exportInvoicesCsv(filteredAndSorted)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] disabled:opacity-40 rounded-lg cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={invoices.length === 0}
            onClick={() => void onExportDeviceBackup()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] disabled:opacity-40 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Backup JSON
          </button>
          <label className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] rounded-lg cursor-pointer">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={handleImportFile}
            />
          </label>
          <button
            type="button"
            onClick={onCreateBlank}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#F7F5EF] dark:text-[#06130F] bg-[#0F3D34] dark:bg-[#34D399] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] rounded-lg cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
            New Invoice
          </button>
        </div>
      </div>

      {/* Inline Sync Warning Banner */}
      {hasSyncAlert && user && (
        <div className="px-4 py-3 rounded-md border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950 dark:text-amber-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>
              {unsyncedIds.length > 0
                ? `${unsyncedIds.length} invoice${unsyncedIds.length === 1 ? '' : 's'} saved safely on this device awaiting cloud sync.`
                : syncWarning}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {dbRulesUrl && (
              <a
                href={dbRulesUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 font-medium rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#111B18] hover:bg-amber-50"
              >
                Open DB Rules
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={() => void onRetryCloudSync()}
              className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              Retry Sync
            </button>
          </div>
        </div>
      )}

      {/* 4-Column Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#DDD9CC] dark:divide-[#20302A]">
        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">
            Total Invoiced
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1] tracking-tight">
            {formatCurrency(kpis.primaryTotals.total, kpis.primary)}
          </p>
          <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3] tabular-nums">
            {kpis.counts.all} {kpis.counts.all === 1 ? 'invoice' : 'invoices'}
            {kpis.extraTotals.length > 0 &&
              ` · +${kpis.extraTotals
                .map((e) => formatCurrency(e.total, e.currency))
                .join(' · ')}`}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">
            Collected
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 tracking-tight">
            {formatCurrency(kpis.primaryTotals.paid, kpis.primary)}
          </p>
          <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3] tabular-nums">
            {kpis.counts.paid} marked paid
            {kpis.extraTotals.some((e) => e.paid > 0) &&
              ` · +${kpis.extraTotals
                .filter((e) => e.paid > 0)
                .map((e) => formatCurrency(e.paid, e.currency))
                .join(' · ')}`}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">
            Outstanding
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1] tracking-tight">
            {formatCurrency(kpis.primaryTotals.outstanding, kpis.primary)}
          </p>
          <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3] tabular-nums">
            {kpis.counts.outstanding} open invoices
            {kpis.extraTotals.some((e) => e.outstanding > 0) &&
              ` · +${kpis.extraTotals
                .filter((e) => e.outstanding > 0)
                .map((e) => formatCurrency(e.outstanding, e.currency))
                .join(' · ')}`}
          </p>
        </div>

        <div className="p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">
              Overdue
            </p>
            <p
              className={`mt-2 font-mono text-2xl font-semibold tabular-nums tracking-tight ${
                kpis.counts.overdue > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-[#0F3D34] dark:text-[#F2F4F1]'
              }`}
            >
              {formatCurrency(kpis.primaryTotals.overdue, kpis.primary)}
            </p>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#5C6761] dark:text-[#9CA9A3] tabular-nums">
              {kpis.counts.overdue} past due
              {dueCandidates.length > 0 ? ` · ${dueCandidates.length} reminders due` : ''}
            </span>
            {onOpenFollowUps && dueCandidates.length > 0 && (
              <button
                type="button"
                onClick={onOpenFollowUps}
                className="font-medium text-[#0F3D34] dark:text-[#F2F4F1] underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-2 hover:underline whitespace-nowrap cursor-pointer"
              >
                Follow-ups
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Animated Cashflow Distribution Visual */}
      {kpis.primaryTotals.total > 0 && (() => {
        const totalAmt = Math.max(kpis.primaryTotals.total, 0.01);
        const paidPct = Math.min(100, Math.round((kpis.primaryTotals.paid / totalAmt) * 100));
        const overduePct = Math.min(100 - paidPct, Math.round((kpis.primaryTotals.overdue / totalAmt) * 100));
        const pendingPct = Math.max(0, 100 - paidPct - overduePct);
        return (
          <div className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg px-5 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                Cashflow Collection Breakdown ({kpis.primary})
              </span>
              <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] tabular-nums text-[#49544F] dark:text-[#9CA9A3]">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-[#0F3D34] dark:bg-[#34D399]" />
                  Collected {paidPct}%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-[#B48232] dark:bg-[#D8A857]" />
                  Pending {pendingPct}%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-[#B84242] dark:bg-rose-400" />
                  Overdue {overduePct}%
                </span>
              </div>
            </div>
            <div
              role="img"
              aria-label={`Collection breakdown: ${paidPct}% collected, ${pendingPct}% pending, ${overduePct}% overdue`}
              className="h-3 w-full rounded-full overflow-hidden bg-[#EBE7DC] dark:bg-[#182621] flex"
            >
              {paidPct > 0 && (
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  style={{ width: `${paidPct}%`, transformOrigin: '0% 50%' }}
                  className="h-full bg-[#0F3D34] dark:bg-[#34D399]"
                />
              )}
              {pendingPct > 0 && (
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                  style={{ width: `${pendingPct}%`, transformOrigin: '0% 50%' }}
                  className="h-full bg-[#B48232] dark:bg-[#D8A857]"
                />
              )}
              {overduePct > 0 && (
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.65, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  style={{ width: `${overduePct}%`, transformOrigin: '0% 50%' }}
                  className="h-full bg-[#B84242] dark:bg-rose-400"
                />
              )}
            </div>
          </div>
        );
      })()}

      {/* Returning Clients Quick-Fill Strip */}
      {returningClients.length > 0 && onNewInvoiceForClient && (
        <div className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg px-5 py-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
              Returning Clients
            </h2>
            <span className="text-xs text-[#6F7A74] dark:text-[#72807A]">
              Click to start a prefilled invoice
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {returningClients.map((entry) => (
              <button
                key={entry.key}
                type="button"
                onClick={() => onNewInvoiceForClient(entry.client, entry.currency)}
                className="group min-h-[38px] inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50/60 dark:bg-[#182621]/40 hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-white dark:hover:bg-zinc-800 transition-colors cursor-pointer text-left"
              >
                <span className="text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
                  {entry.client.company || entry.client.name}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#6F7A74] dark:text-[#72807A]">
                  {entry.count}x · {formatCurrency(entry.totalBilled, entry.currency)}
                </span>
                <span className="text-[11px] font-medium text-[#0F3D34] dark:text-[#F2F4F1] underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-2 opacity-80 group-hover:opacity-100">
                  + New
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Batch Progress Notice */}
      {batchProgress?.active && (
        <div className="px-4 py-3 rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#111B18] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#9A744B]" aria-hidden="true" />
            <span className="font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
              Sending {batchProgress.completed + 1} of {batchProgress.total}:{' '}
              {batchProgress.currentLabel}
            </span>
          </div>
          <span className="font-mono tabular-nums text-[#5C6761] dark:text-[#9CA9A3]">
            {batchProgress.sentCount} sent · {batchProgress.failedCount} failed
          </span>
        </div>
      )}

      {/* Main Ledger Surface */}
      <div className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg overflow-hidden">
        {/* Filter Tabs + Search + Sort Toolbar */}
        <div className="px-5 pt-4 pb-3 border-b border-[#DDD9CC] dark:border-[#20302A] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-6 overflow-x-auto" role="tablist" aria-label="Filter invoices by status">
            {statusTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`relative pb-3 -mb-[13px] text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#0F3D34] dark:text-[#F2F4F1]'
                      : 'text-[#5C6761] dark:text-[#9CA9A3] hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[#6F7A74] dark:text-[#72807A]">
                    {tab.count}
                  </span>
                  {active && (
                    <motion.span
                      layoutId="saved-status-active-rail"
                      transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[#0F3D34] dark:bg-[#34D399]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-none sm:w-64">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#65706A] dark:text-[#7C8A84]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search invoice, client, email..."
                aria-label="Search saved invoices"
                className="w-full min-h-[36px] pl-8 pr-3 py-1.5 text-xs bg-[#F7F5EF] dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1] placeholder:text-[#65706A] dark:placeholder:text-[#7C8A84] focus:border-[#0F3D34] dark:focus:border-[#34D399]"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort invoices"
              className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium bg-[#F7F5EF] dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#2E3834] dark:text-[#E5EBE7] focus:border-[#0F3D34] dark:focus:border-[#34D399]"
            >
              <option value="newest">Sort: Newest</option>
              <option value="due">Sort: Due Soonest</option>
              <option value="amount">Sort: Highest Amount</option>
              <option value="number">Sort: Invoice #</option>
            </select>
          </div>
        </div>

        {/* Contextual Bulk Actions Bar */}
        {selectedIds.length > 0 && (
          <div className="px-5 py-2.5 bg-zinc-50 dark:bg-[#182621]/70 border-b border-[#DDD9CC] dark:border-[#20302A] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-[#0F3D34] dark:text-[#F2F4F1] tabular-nums">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void onRunBatchAutomatedDispatch(
                    selectedInvoices.filter((i) => i.status !== 'paid'),
                    'email-auto',
                    automationConfig.customFollowUpNote
                  )
                }
                className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 font-medium rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] text-[#141917] dark:text-[#F2F4F1] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] disabled:opacity-40 cursor-pointer"
              >
                <Mail className="w-3 h-3" aria-hidden="true" />
                Auto-Send Email
              </button>
              {automationCapabilities.whatsappCloudConfigured && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void onRunBatchAutomatedDispatch(
                      selectedInvoices.filter((i) => i.status !== 'paid'),
                      'whatsapp-api',
                      automationConfig.customFollowUpNote
                    )
                  }
                  className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 font-medium rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] text-[#141917] dark:text-[#F2F4F1] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] disabled:opacity-40 cursor-pointer"
                >
                  <MessageCircle className="w-3 h-3" aria-hidden="true" />
                  Auto-Send WhatsApp
                </button>
              )}
              <button
                type="button"
                onClick={() => handleBulkStatus('sent')}
                className="min-h-[30px] px-2.5 py-1 font-medium rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer"
              >
                Mark Sent
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus('paid')}
                className="min-h-[30px] px-2.5 py-1 font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
              >
                Mark Paid
              </button>
              <button
                type="button"
                onClick={() => exportInvoicesCsv(selectedInvoices)}
                className="min-h-[30px] px-2.5 py-1 font-medium rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer"
              >
                Export CSV
              </button>
              {confirmBulkDelete ? (
                <button
                  type="button"
                  onClick={handleBulkDeleteConfirm}
                  className="min-h-[30px] px-2.5 py-1 font-semibold rounded-md bg-rose-700 text-white hover:bg-rose-800 cursor-pointer"
                >
                  Confirm Delete ({selectedIds.length})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(true)}
                  className="min-h-[30px] px-2.5 py-1 font-medium rounded-md text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        )}

        {/* Empty State */}
        {filteredAndSorted.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
              {invoices.length === 0
                ? 'No saved invoices yet'
                : 'No invoices match your filter'}
            </p>
            <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3] max-w-md mx-auto">
              {invoices.length === 0
                ? 'Create an invoice in the builder and save or export it as a PDF to track payments and automate follow-ups here.'
                : 'Try clearing your search term or switching status tabs.'}
            </p>
            {invoices.length === 0 ? (
              <button
                type="button"
                onClick={onCreateBlank}
                className="mt-2 min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F7F5EF] dark:text-[#06130F] bg-[#0F3D34] dark:bg-[#34D399] rounded-lg cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                Create First Invoice
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setStatusFilter('all');
                }}
                className="mt-2 text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1] underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-2 hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DDD9CC] dark:border-[#20302A] text-[11px] font-medium uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                    <th className="py-3 pl-5 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Select all visible invoices"
                        className="w-4 h-4 rounded border-[#C9C4B4] dark:border-[#2B4038] cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-3">Invoice</th>
                    <th className="py-3 px-3">Client</th>
                    <th className="py-3 px-3">Due</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80 text-sm">
                  {filteredAndSorted.map((inv) => {
                    const totals = calculateInvoiceTotalsFor(inv);
                    const overdue = isInvoiceOverdue(inv);
                    const isActive = inv.id === activeInvoiceId;
                    const isSelected = selectedIds.includes(inv.id);
                    const latestSent = getLatestSentLog(inv.id);
                    const isUnsynced = unsyncedSet.has(inv.id);
                    const clientName =
                      inv.client.company || inv.client.name || 'Unnamed Client';

                    return (
                      <tr
                        key={inv.id}
                        className={`transition-colors ${
                          isSelected
                            ? 'bg-zinc-50 dark:bg-[#182621]/60'
                            : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-800/35'
                        }`}
                      >
                        <td className="py-3.5 pl-5 pr-2 align-middle">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(inv.id)}
                            aria-label={`Select invoice ${inv.invoiceNumber}`}
                            className="w-4 h-4 rounded border-[#C9C4B4] dark:border-[#2B4038] cursor-pointer"
                          />
                        </td>

                        <td className="py-3.5 px-3 align-middle">
                          <button
                            type="button"
                            onClick={() => onLoadInvoice(inv)}
                            className="font-mono text-xs font-semibold text-[#0F3D34] dark:text-[#F2F4F1] hover:underline cursor-pointer tabular-nums"
                          >
                            {inv.invoiceNumber || 'Untitled'}
                          </button>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                            <span className="truncate max-w-[170px]">
                              {inv.projectTitle || inv.issueDate || 'No project title'}
                            </span>
                            {isActive && <span>· editing</span>}
                            {isUnsynced && (
                              <span className="text-amber-600 dark:text-amber-400">
                                · local
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-middle">
                          <div className="text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1] truncate max-w-[200px]">
                            {clientName}
                          </div>
                          <div className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3] truncate max-w-[200px]">
                            {inv.client.email || inv.client.phone || 'No contact info'}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                          <div className="font-mono text-xs tabular-nums text-[#2E3834] dark:text-[#C9D3CE]">
                            {inv.dueDate || '—'}
                          </div>
                          <div
                            className={`text-[11px] tabular-nums ${
                              overdue
                                ? 'text-rose-700 dark:text-rose-400 font-medium'
                                : 'text-[#5C6761] dark:text-[#9CA9A3]'
                            }`}
                          >
                            {formatDueRelative(inv)}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                          <div className="flex flex-col">
                            <span
                              className={`text-xs font-medium ${
                                inv.status === 'paid'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : overdue
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : inv.status === 'sent'
                                  ? 'text-[#0F3D34] dark:text-[#F2F4F1]'
                                  : 'text-[#49544F] dark:text-[#9CA9A3]'
                              }`}
                            >
                              {inv.status === 'paid'
                                ? 'Paid'
                                : overdue
                                ? 'Overdue'
                                : inv.status === 'sent'
                                ? 'Sent'
                                : 'Draft'}
                            </span>
                            {latestSent ? (
                              <span className="text-[11px] text-[#6F7A74] dark:text-[#72807A] tabular-nums">
                                Last sent {latestSent.dispatchedAtIso.slice(0, 10)}
                              </span>
                            ) : inv.status !== 'paid' ? (
                              <span
                                className={`text-[11px] tabular-nums ${
                                  dueCandidateIds.has(inv.id)
                                    ? 'font-medium text-[#B48232] dark:text-[#D8A857]'
                                    : 'text-[#6F7A74] dark:text-[#72807A]'
                                }`}
                              >
                                {getReminderStatusLabel(
                                  inv,
                                  automationConfig.enableScheduledReminders,
                                  dueCandidateIds.has(inv.id)
                                )}
                              </span>
                            ) : null}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap">
                          {(() => {
                            const paySummary = getInvoicePaymentSummary(inv);
                            return (
                              <>
                                <div className="font-mono text-xs font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
                                  {formatCurrency(totals.netPayable, inv.currency)}
                                </div>
                                {paySummary.isPartiallyPaid ? (
                                  <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                                    Due {formatCurrency(paySummary.balanceDue, inv.currency)}
                                  </div>
                                ) : inv.tdsEnabled && totals.tdsAmount > 0 ? (
                                  <div className="text-[11px] text-[#6F7A74] dark:text-[#72807A] tabular-nums">
                                    net of {inv.tdsRate}% TDS
                                  </div>
                                ) : null}
                              </>
                            );
                          })()}
                        </td>

                        <td className="py-3.5 pl-3 pr-5 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1 relative">
                            <button
                              type="button"
                              onClick={() => setPreviewInvoice(inv)}
                              title="Preview invoice"
                              aria-label={`Preview ${inv.invoiceNumber}`}
                              className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            {onOpenPayments && (
                              <button
                                type="button"
                                onClick={() => onOpenPayments(inv)}
                                title="Payments & checkout links"
                                aria-label={`Payments for ${inv.invoiceNumber}`}
                                className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer"
                              >
                                <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void onSaveInvoicePdfToDevice(inv)}
                              title="Download PDF"
                              aria-label={`Download PDF ${inv.invoiceNumber}`}
                              className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-[#EBE7DC] dark:hover:bg-[#182621] disabled:opacity-40 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            {inv.status !== 'paid' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void onDispatchReminderWithAttachment(
                                    inv,
                                    automationConfig.preferredEmailEngine === 'email-api' &&
                                      automationCapabilities.emailApiConfigured
                                      ? 'email-api-pdf'
                                      : 'gmail-pdf',
                                    automationConfig.customFollowUpNote
                                  )
                                }
                                title="Send reminder now with PDF attached"
                                aria-label={`Send reminder for ${inv.invoiceNumber}`}
                                className={`min-h-[28px] inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border transition-colors disabled:opacity-40 cursor-pointer ${
                                  dueCandidateIds.has(inv.id)
                                    ? 'border-[#B48232]/50 bg-[#FBF7EE] dark:bg-[#1E1C14] text-[#8E6420] dark:text-[#D8A857]'
                                    : 'border-[#DDD9CC] dark:border-[#2B4038] text-[#0F3D34] dark:text-[#E5EBE7] hover:bg-[#EBE7DC] dark:hover:bg-[#182621]'
                                }`}
                              >
                                <Send className="w-3 h-3" aria-hidden="true" />
                                Remind
                              </button>
                            )}
                            {inv.status !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => onUpdateStatus(inv.id, 'paid')}
                                title="Mark as paid"
                                aria-label={`Mark ${inv.invoiceNumber} paid`}
                                className="p-1.5 rounded-md text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setOpenMenuId((cur) => (cur === inv.id ? null : inv.id));
                              }}
                              aria-label={`More actions for ${inv.invoiceNumber}`}
                              className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer"
                            >
                              <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                            </button>

                            {openMenuId === inv.id && (
                              <div
                                role="menu"
                                className="absolute right-0 top-9 z-20 w-52 rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] shadow-lg py-1.5 text-left text-xs"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onLoadInvoice(inv);
                                  }}
                                  className="w-full px-3 py-2 text-left text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                                >
                                  Open in Builder
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onDuplicateInvoice(inv);
                                  }}
                                  className="w-full px-3 py-2 flex items-center gap-2 text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  Duplicate
                                </button>
                                {onOpenPayments && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onOpenPayments(inv);
                                    }}
                                    className="w-full px-3 py-2 flex items-center gap-2 text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                                  >
                                    <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                                    Payments &amp; Links
                                  </button>
                                )}
                                {inv.status !== 'paid' && (
                                  <>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        void onDispatchReminderWithAttachment(
                                          inv,
                                          automationCapabilities.whatsappCloudConfigured
                                            ? 'whatsapp-api-pdf'
                                            : 'whatsapp-manual',
                                          automationConfig.customFollowUpNote
                                        );
                                      }}
                                      className="w-full px-3 py-2 flex items-center gap-2 text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                      {automationCapabilities.whatsappCloudConfigured
                                        ? 'WhatsApp Cloud PDF'
                                        : 'WhatsApp Follow-up'}
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        void onDispatchReminderWithAttachment(
                                          inv,
                                          'sms-manual',
                                          automationConfig.customFollowUpNote
                                        );
                                      }}
                                      className="w-full px-3 py-2 flex items-center gap-2 text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                                      Messages (SMS)
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        onUpdateStatus(inv.id, inv.status === 'sent' ? 'draft' : 'sent');
                                      }}
                                      className="w-full px-3 py-2 text-left text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                                    >
                                      {inv.status === 'sent' ? 'Move to Draft' : 'Mark as Sent'}
                                    </button>
                                  </>
                                )}
                                {inv.status === 'paid' && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onUpdateStatus(inv.id, 'sent');
                                    }}
                                    className="w-full px-3 py-2 text-left text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                                  >
                                    Reopen as Sent
                                  </button>
                                )}
                                <div className="my-1 border-t border-zinc-200/70 dark:border-[#20302A]" />
                                {confirmDeleteId === inv.id ? (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setConfirmDeleteId(null);
                                      onDeleteInvoice(inv.id);
                                    }}
                                    className="w-full px-3 py-2 flex items-center gap-2 font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Confirm Delete
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => setConfirmDeleteId(inv.id)}
                                    className="w-full px-3 py-2 flex items-center gap-2 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Delete Invoice
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Responsive Mobile Cards */}
            <div className="md:hidden divide-y divide-zinc-200/70 dark:divide-zinc-800">
              {filteredAndSorted.map((inv) => {
                const totals = calculateInvoiceTotalsFor(inv);
                const overdue = isInvoiceOverdue(inv);
                return (
                  <div key={inv.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onLoadInvoice(inv)}
                          className="font-mono text-xs font-semibold text-[#0F3D34] dark:text-[#F2F4F1] cursor-pointer"
                        >
                          {inv.invoiceNumber || 'Untitled'}
                        </button>
                        <p className="text-sm font-medium text-[#0F3D34] dark:text-[#F2F4F1] truncate">
                          {inv.client.company || inv.client.name || 'Unnamed Client'}
                        </p>
                        <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3] tabular-nums">
                          {inv.status === 'paid'
                            ? 'Paid'
                            : overdue
                            ? `Overdue · ${inv.dueDate}`
                            : `${inv.status === 'sent' ? 'Sent' : 'Draft'} · Due ${inv.dueDate || '—'}`}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1] shrink-0">
                        {formatCurrency(totals.netPayable, inv.currency)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onLoadInvoice(inv)}
                        className="min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-md border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#E5EBE7] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewInvoice(inv)}
                        className="min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-md border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#E5EBE7] cursor-pointer"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => void onSaveInvoicePdfToDevice(inv)}
                        className="min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-md border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#E5EBE7] cursor-pointer"
                      >
                        PDF
                      </button>
                      {onOpenPayments && (
                        <button
                          type="button"
                          onClick={() => onOpenPayments(inv)}
                          className="min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-md border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#E5EBE7] cursor-pointer"
                        >
                          Payments
                        </button>
                      )}
                      {inv.status !== 'paid' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void onDispatchReminderWithAttachment(
                                inv,
                                automationConfig.preferredEmailEngine === 'email-api' &&
                                  automationCapabilities.emailApiConfigured
                                  ? 'email-api-pdf'
                                  : 'gmail-pdf',
                                automationConfig.customFollowUpNote
                              )
                            }
                            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-[#B48232]/40 bg-[#FBF7EE] dark:bg-[#1E1C14] text-[#8E6420] dark:text-[#D8A857] cursor-pointer"
                          >
                            <Send className="w-3 h-3" aria-hidden="true" />
                            Email
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void onDispatchReminderWithAttachment(
                                inv,
                                automationCapabilities.whatsappCloudConfigured
                                  ? 'whatsapp-api-pdf'
                                  : 'whatsapp-manual',
                                automationConfig.customFollowUpNote
                              )
                            }
                            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 cursor-pointer"
                          >
                            <MessageCircle className="w-3 h-3" aria-hidden="true" />
                            WhatsApp
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void onDispatchReminderWithAttachment(
                                inv,
                                'sms-manual',
                                automationConfig.customFollowUpNote
                              )
                            }
                            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-[#DDD9CC] dark:border-[#2B4038] bg-[#F7F5EF] dark:bg-[#182621] text-[#0F3D34] dark:text-[#E5EBE7] cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" aria-hidden="true" />
                            Messages
                          </button>
                        </>
                      )}
                      {inv.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(inv.id, 'paid')}
                          className="min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-700 text-white cursor-pointer"
                        >
                          Mark Paid
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteInvoice(inv.id)}
                        className="min-h-[32px] px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-400 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Live Preview Modal */}
      {previewInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview invoice ${previewInvoice.invoiceNumber}`}
          className="fixed inset-0 z-50 bg-zinc-950/55 backdrop-blur-xs flex items-center justify-center p-4 backdrop-enter"
          onClick={() => setPreviewInvoice(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[92vh] bg-zinc-100 dark:bg-[#0A110F] rounded-lg border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden flex flex-col modal-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-white dark:bg-[#111B18] border-b border-[#DDD9CC] dark:border-[#20302A] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1] font-mono">
                  {previewInvoice.invoiceNumber || 'Invoice Preview'}
                </h2>
                <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                  {previewInvoice.client.company || previewInvoice.client.name || 'Client'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onOpenPayments && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = previewInvoice;
                      setPreviewInvoice(null);
                      onOpenPayments(target);
                    }}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#182621] text-[#141917] dark:text-[#F2F4F1] cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                    Payments
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = previewInvoice;
                    setPreviewInvoice(null);
                    onLoadInvoice(target);
                  }}
                  className="min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#182621] text-[#141917] dark:text-[#F2F4F1] cursor-pointer"
                >
                  Open in Builder
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void onSaveInvoicePdfToDevice(previewInvoice)}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  aria-label="Close preview"
                  className="p-1.5 rounded-lg text-zinc-500 hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="max-w-[794px] mx-auto">
                <InvoicePreview invoice={previewInvoice} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
