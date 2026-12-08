import type { User } from 'firebase/auth';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FilePlus2,
  LogIn,
  Mail,
  MessageCircle,
  Plug,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Share2,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import type {
  AutomationCapabilities,
  AutomationConfig,
  DispatchLogEntry,
  InvoiceData,
  InvoiceStatus,
  ScheduledServerJobSummary,
} from '../types/invoice';
import type { DueReminderCandidate } from '../utils/automation';
import { buildOpenInvoiceReminderPayloads } from '../utils/contactExtractor';
import { calculateInvoiceTotalsFor, formatCurrency } from '../utils/invoiceMath';

export type ReminderAttachmentChannel =
  | 'gmail-pdf'
  | 'email-api-pdf'
  | 'whatsapp-api-pdf'
  | 'share-pdf'
  | 'whatsapp-manual';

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
  onCreateBlank: () => void;
  onOpenIntegrations: () => void;
}

const STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  paid: 'Paid',
};

const CHANNEL_LABELS: Record<string, string> = {
  gmail: 'Gmail',
  'email-api': 'Email API',
  'whatsapp-api': 'WhatsApp API',
  share: 'Share Sheet',
};

type FilterTab = 'all' | 'open' | 'paid' | 'draft' | 'sent';

export function SavedInvoicesPanel({
  user,
  onSignIn,
  invoices,
  unsyncedIds,
  activeInvoiceId,
  defaultCountryCode,
  isExportingPdf,
  automationConfig,
  automationCapabilities,
  dispatchLogs,
  dueCandidates,
  scheduledServerJobs,
  batchProgress,
  onUpdateAutomationConfig,
  onSyncBackgroundSchedule,
  onCancelScheduledJob,
  onRunBatchAutomatedDispatch,
  onRetryCloudSync,
  onExportDeviceBackup,
  onImportDeviceBackup,
  onDispatchReminderWithAttachment,
  onSaveInvoicePdfToDevice,
  onLoadInvoice,
  onDuplicateInvoice,
  onDeleteInvoice,
  onUpdateStatus,
  onCreateBlank,
  onOpenIntegrations,
}: SavedInvoicesPanelProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterTab>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showAutomationPanel, setShowAutomationPanel] = useState(false);
  const [showScheduleRules, setShowScheduleRules] = useState(false);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [batchChannel, setBatchChannel] =
    useState<BatchDispatchChannel>('email-auto');
  const [customReminderNote, setCustomReminderNote] = useState(
    automationConfig.customFollowUpNote
  );
  const [isSyncingSchedule, setIsSyncingSchedule] = useState(false);

  const unsyncedSet = new Set(unsyncedIds);
  const openInvoices = invoices.filter((inv) => inv.status !== 'paid');
  const isBusy = Boolean(isExportingPdf || batchProgress?.active || isSyncingSchedule);

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void onImportDeviceBackup(file);
  };

  const filtered = invoices.filter((inv) => {
    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'open'
        ? inv.status !== 'paid'
        : inv.status === statusFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      inv.invoiceNumber.toLowerCase().includes(q) ||
      inv.client.name.toLowerCase().includes(q) ||
      inv.client.company.toLowerCase().includes(q) ||
      inv.client.email.toLowerCase().includes(q) ||
      inv.projectTitle.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const selectedOpenInvoices = selectedIds
    .map((id) => invoices.find((inv) => inv.id === id))
    .filter((inv): inv is InvoiceData => Boolean(inv && inv.status !== 'paid'));

  const notificationTargets =
    selectedOpenInvoices.length > 0 ? selectedOpenInvoices : openInvoices;

  const activeScheduledJobs = scheduledServerJobs.filter(
    (job) => job.status === 'scheduled'
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllOpen = () => {
    const openIds = openInvoices.map((inv) => inv.id);
    const allSelected =
      openIds.length > 0 && openIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(openIds);
    }
  };

  const getLatestSentLog = (invoiceId: string): DispatchLogEntry | undefined =>
    dispatchLogs.find(
      (entry) => entry.invoiceId === invoiceId && entry.status === 'sent'
    );

  const handleCustomNoteBlur = () => {
    if (customReminderNote !== automationConfig.customFollowUpNote) {
      onUpdateAutomationConfig({
        ...automationConfig,
        customFollowUpNote: customReminderNote.slice(0, 500),
      });
    }
  };

  const handleSyncScheduleClick = async () => {
    setIsSyncingSchedule(true);
    try {
      await onSyncBackgroundSchedule(openInvoices);
    } finally {
      setIsSyncingSchedule(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Saved Invoices
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {user
              ? unsyncedIds.length > 0
                ? `Saved on this device (${unsyncedIds.length} awaiting cloud sync to ${user.email || 'account'}).`
                : `Synced to ${user.email || 'your account'} & cached on this device.`
              : 'Saved on this device. Sign in with Gmail, Apple, or email to sync across devices, or export a backup file anytime.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {user && unsyncedIds.length > 0 && (
            <button
              type="button"
              onClick={() => void onRetryCloudSync()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Retry Sync
            </button>
          )}
          <button
            type="button"
            onClick={onCreateBlank}
            className="min-h-[38px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" aria-hidden="true" />
            New Blank
          </button>
        </div>
      </div>

      {/* Portable Device & Apple Files Storage Bar */}
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Device Storage &amp; Portable Backup (Apple Files / JSON)
          </span>
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
            >
              <LogIn className="w-3 h-3" aria-hidden="true" />
              Sign In / Sync
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={invoices.length === 0}
            onClick={() => void onExportDeviceBackup()}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Save Backup to Device / iCloud
          </button>
          <label className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import Backup
            <input
              type="file"
              aria-label="Import Settled backup file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search saved invoices"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by invoice #, client, or email..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Filter invoices by status"
            className="inline-flex flex-wrap items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'open', label: `Open (${openInvoices.length})` },
                { id: 'paid', label: 'Paid' },
                { id: 'draft', label: 'Draft' },
                { id: 'sent', label: 'Sent' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[30px] px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {openInvoices.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAllOpen}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {openInvoices.every((inv) => selectedIds.includes(inv.id))
                ? 'Clear selection'
                : 'Select all open'}
            </button>
          )}
        </div>
      </div>

      {/* Automation & Batch Dispatch Entry Bar */}
      {openInvoices.length > 0 && (
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs text-slate-700 dark:text-slate-300">
            <div>
              <span className="font-semibold">
                {selectedOpenInvoices.length > 0
                  ? `${selectedOpenInvoices.length} selected open`
                  : `${openInvoices.length} open`}
              </span>{' '}
              {notificationTargets.length === 1 ? 'invoice' : 'invoices'} awaiting payment
            </div>
            {(dueCandidates.length > 0 || activeScheduledJobs.length > 0) && (
              <div className="text-[11px] text-blue-700 dark:text-blue-300 font-medium">
                {dueCandidates.length > 0
                  ? `${dueCandidates.length} due for automated follow-up now`
                  : `${activeScheduledJobs.length} background reminders scheduled`}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                void onRunBatchAutomatedDispatch(
                  notificationTargets,
                  'email-auto',
                  customReminderNote,
                  'manual-batch'
                )
              }
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Auto-Send All ({notificationTargets.length})
            </button>
            <button
              type="button"
              onClick={() => setShowAutomationPanel((v) => !v)}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              {showAutomationPanel ? 'Hide Automation' : 'Automate & Rules'}
            </button>
          </div>
        </div>
      )}

      {/* Live Batch Progress Bar */}
      {batchProgress?.active && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-medium text-blue-950 dark:text-blue-100">
            <span>
              Sending automatically ({batchProgress.completed}/{batchProgress.total}):{' '}
              {batchProgress.currentLabel}
            </span>
            <span className="font-mono tabular-nums">
              {batchProgress.sentCount} sent
              {batchProgress.failedCount > 0
                ? ` · ${batchProgress.failedCount} failed`
                : ''}
            </span>
          </div>
          <div className="w-full h-1.5 bg-blue-200 dark:bg-blue-900 rounded overflow-hidden">
            <div
              className="h-full bg-blue-700 dark:bg-blue-400 transition-all"
              style={{
                width: `${Math.round(
                  ((batchProgress.completed || 0) / Math.max(1, batchProgress.total)) * 100
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Automated Dispatch & Scheduling Hub */}
      {showAutomationPanel && notificationTargets.length > 0 && (
        <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                Automated Invoice &amp; Reminder Dispatch ({notificationTargets.length})
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Generates every invoice PDF automatically and sends directly through Gmail, Email API, or WhatsApp Business API—no manual attaching or chat sending.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAutomationPanel(false)}
              aria-label="Close automation panel"
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* 1-Click Automated Batch Runner */}
          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                1. Instant Automated Batch Send
              </span>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Gmail Direct: Ready
                </span>
                <span
                  className={`px-2 py-0.5 rounded border ${
                    automationCapabilities.whatsappCloudConfigured
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  WhatsApp API:{' '}
                  {automationCapabilities.whatsappCloudConfigured ? 'Connected' : 'Optional Setup'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded border ${
                    automationCapabilities.emailApiConfigured
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Unattended Email API:{' '}
                  {automationCapabilities.emailApiConfigured ? 'Connected' : 'Optional'}
                </span>
                <button
                  type="button"
                  onClick={onOpenIntegrations}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 font-medium cursor-pointer"
                >
                  <Plug className="w-3 h-3" aria-hidden="true" />
                  Connect APIs
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Automated batch channel"
                className="inline-flex flex-wrap p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
              >
                {(
                  [
                    { id: 'email-auto', label: 'Email (Auto PDF)' },
                    { id: 'whatsapp-api', label: 'WhatsApp API (Auto PDF)' },
                    { id: 'both', label: 'Both Channels' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setBatchChannel(mode.id)}
                    className={`min-h-[30px] px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      batchChannel === mode.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void onRunBatchAutomatedDispatch(
                    notificationTargets,
                    batchChannel,
                    customReminderNote,
                    'manual-batch'
                  )
                }
                className="min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer ml-auto"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Auto-Send {notificationTargets.length}{' '}
                {notificationTargets.length === 1 ? 'Invoice' : 'Invoices'} Now
              </button>
            </div>

            <input
              type="text"
              value={customReminderNote}
              onChange={(e) => setCustomReminderNote(e.target.value)}
              onBlur={handleCustomNoteBlur}
              placeholder="Optional follow-up note appended to automated reminders..."
              className="w-full min-h-[36px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />

            {(!automationCapabilities.whatsappCloudConfigured ||
              !automationCapabilities.emailApiConfigured) && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowSetupGuide((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {showSetupGuide ? (
                    <ChevronUp className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3 h-3" aria-hidden="true" />
                  )}
                  Why browser WhatsApp links require manual clicks &amp; how to unlock unattended sending
                </button>
                {showSetupGuide && (
                  <div className="mt-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5">
                    <p>
                      Standard browser <code className="font-mono">wa.me</code> and <code className="font-mono">mailto:</code> links are restricted by Apple/Android/browser security from attaching PDFs or auto-sending in chat.
                    </p>
                    <p>
                      <strong>Email already auto-sends now:</strong> Click <strong>Auto-Send All</strong> above to render every PDF and dispatch directly via Gmail with zero manual steps.
                    </p>
                    <p>
                      <strong>For zero-touch WhatsApp PDFs:</strong> Add <code className="font-mono">WHATSAPP_ACCESS_TOKEN</code> and <code className="font-mono">WHATSAPP_PHONE_NUMBER_ID</code> (from Meta WhatsApp Cloud API) in Secrets.
                    </p>
                    <p>
                      <strong>For 24/7 unattended scheduled emails (even when browser closes):</strong> Add <code className="font-mono">RESEND_API_KEY</code> and <code className="font-mono">RESEND_FROM_EMAIL</code> in Secrets.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Automated Schedule Rules */}
          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowScheduleRules((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                2. Auto-Reminder Schedule Rules
                {showScheduleRules ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={automationConfig.enableScheduledReminders}
                    onChange={(e) =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        enableScheduledReminders: e.target.checked,
                      })
                    }
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-700"
                  />
                  Enable rules
                </label>

                {(automationCapabilities.emailApiConfigured ||
                  automationCapabilities.whatsappCloudConfigured) && (
                  <button
                    type="button"
                    disabled={isBusy || !user?.emailVerified}
                    onClick={() => void handleSyncScheduleClick()}
                    className="min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-white bg-slate-900 dark:bg-white dark:text-slate-900 rounded-md hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    <CalendarClock className="w-3 h-3" aria-hidden="true" />
                    {isSyncingSchedule ? 'Syncing...' : 'Sync Background Schedule'}
                  </button>
                )}
              </div>
            </div>

            {showScheduleRules && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={automationConfig.remindOnDueDate}
                      onChange={(e) =>
                        onUpdateAutomationConfig({
                          ...automationConfig,
                          remindOnDueDate: e.target.checked,
                        })
                      }
                      className="w-3.5 h-3.5 rounded border-slate-300"
                    />
                    <span className="text-slate-800 dark:text-slate-200">On due date</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={automationConfig.remind3DaysOverdue}
                      onChange={(e) =>
                        onUpdateAutomationConfig({
                          ...automationConfig,
                          remind3DaysOverdue: e.target.checked,
                        })
                      }
                      className="w-3.5 h-3.5 rounded border-slate-300"
                    />
                    <span className="text-slate-800 dark:text-slate-200">3 days overdue</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={automationConfig.remind7DaysOverdue}
                      onChange={(e) =>
                        onUpdateAutomationConfig({
                          ...automationConfig,
                          remind7DaysOverdue: e.target.checked,
                        })
                      }
                      className="w-3.5 h-3.5 rounded border-slate-300"
                    />
                    <span className="text-slate-800 dark:text-slate-200">7 days overdue</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="auto-email-engine"
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Preferred Automated Email Engine
                    </label>
                    <select
                      id="auto-email-engine"
                      value={automationConfig.preferredEmailEngine}
                      onChange={(e) =>
                        onUpdateAutomationConfig({
                          ...automationConfig,
                          preferredEmailEngine:
                            e.target.value === 'email-api' ? 'email-api' : 'gmail',
                        })
                      }
                      className="w-full min-h-[34px] px-2.5 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      <option value="gmail">Gmail Direct Send (OAuth)</option>
                      <option
                        value="email-api"
                        disabled={!automationCapabilities.emailApiConfigured}
                      >
                        Server Email API (Resend — Unattended)
                        {!automationCapabilities.emailApiConfigured ? ' [Not configured]' : ''}
                      </option>
                    </select>
                  </div>

                  <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer self-end min-h-[34px]">
                    <input
                      type="checkbox"
                      checked={automationConfig.autoSendOnFinalize}
                      onChange={(e) =>
                        onUpdateAutomationConfig({
                          ...automationConfig,
                          autoSendOnFinalize: e.target.checked,
                        })
                      }
                      className="w-3.5 h-3.5 rounded border-slate-300"
                    />
                    <span className="text-xs text-slate-800 dark:text-slate-200">
                      Prompt auto-send immediately on PDF save
                    </span>
                  </label>
                </div>

                {activeScheduledJobs.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Active Background Queue ({activeScheduledJobs.length})
                    </span>
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {activeScheduledJobs.map((job) => (
                        <div
                          key={job.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px]"
                        >
                          <span className="truncate text-slate-700 dark:text-slate-200">
                            <span className="font-mono font-semibold">{job.invoiceNumber}</span> ·{' '}
                            {job.channel === 'whatsapp-api' ? 'WhatsApp' : 'Email'} ·{' '}
                            {job.sendAtIso.slice(0, 10)} ({job.triggerKey})
                          </span>
                          <button
                            type="button"
                            onClick={() => void onCancelScheduledJob(job.id)}
                            className="text-red-600 dark:text-red-400 hover:underline shrink-0 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Target Queue with Per-Row Auto Actions & Honest Fallbacks */}
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {notificationTargets.map((inv) => {
              const totals = calculateInvoiceTotalsFor(inv);
              const payable =
                inv.tdsEnabled && totals.tdsAmount > 0
                  ? totals.netPayable
                  : totals.total;
              const payloads = buildOpenInvoiceReminderPayloads(
                inv,
                defaultCountryCode,
                customReminderNote
              );
              const clientLabel =
                inv.client.company.trim() ||
                inv.client.name.trim() ||
                'Client';
              const sentLog = getLatestSentLog(inv.id);
              const dueMatch = dueCandidates.find((d) => d.invoice.id === inv.id);

              return (
                <div
                  key={inv.id}
                  className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono">{inv.invoiceNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{clientLabel}</span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        ({formatCurrency(payable, inv.currency)})
                      </span>
                      {dueMatch && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200">
                          {dueMatch.triggerLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {payloads.recipientEmail || 'No email'} ·{' '}
                      {payloads.recipientPhone?.formatted || 'No WhatsApp'}
                    </p>
                    {sentLog && (
                      <p className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <Check className="w-3 h-3" aria-hidden="true" />
                        Sent automatically via {CHANNEL_LABELS[sentLog.channel] || sentLog.channel} (
                        {sentLog.dispatchedAtIso.slice(0, 10)})
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!payloads.recipientEmail || isBusy}
                      onClick={() =>
                        void onDispatchReminderWithAttachment(
                          inv,
                          automationConfig.preferredEmailEngine === 'email-api' &&
                            automationCapabilities.emailApiConfigured
                            ? 'email-api-pdf'
                            : 'gmail-pdf',
                          customReminderNote
                        )
                      }
                      className={`min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border ${
                        payloads.recipientEmail
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent hover:opacity-90 cursor-pointer'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      <Mail className="w-3 h-3" aria-hidden="true" />
                      Auto-Send Email
                    </button>

                    {automationCapabilities.whatsappCloudConfigured ? (
                      <button
                        type="button"
                        disabled={!payloads.recipientPhone || isBusy}
                        onClick={() =>
                          void onDispatchReminderWithAttachment(
                            inv,
                            'whatsapp-api-pdf',
                            customReminderNote
                          )
                        }
                        className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white cursor-pointer"
                      >
                        <MessageCircle className="w-3 h-3" aria-hidden="true" />
                        Auto-Send WhatsApp
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        title="WhatsApp Cloud API not configured — opens manual browser fallback"
                        onClick={() =>
                          void onDispatchReminderWithAttachment(
                            inv,
                            'whatsapp-manual',
                            customReminderNote
                          )
                        }
                        className="min-h-[30px] inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        <MessageCircle className="w-3 h-3" aria-hidden="true" />
                        Manual WA
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!payloads.recipientEmail || isBusy}
                      title="Manual OS Share Sheet / Email app fallback"
                      onClick={() =>
                        void onDispatchReminderWithAttachment(
                          inv,
                          'share-pdf',
                          customReminderNote
                        )
                      }
                      className="min-h-[30px] inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      <Share2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Invoice List */}
      {filtered.length === 0 ? (
        <div className="py-12 px-4 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50/50 dark:bg-slate-800/30">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {invoices.length === 0
              ? 'No saved invoices yet'
              : 'No invoices match your filter'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            {invoices.length === 0
              ? 'Every invoice you download or send is automatically saved here for tracking.'
              : 'Try clearing your search or switching status filters.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          {filtered.map((inv) => {
            const totals = calculateInvoiceTotalsFor(inv);
            const hasTds = inv.tdsEnabled && totals.tdsAmount > 0;
            const displayAmount = hasTds ? totals.netPayable : totals.total;
            const isCurrent = inv.id === activeInvoiceId;
            const isPaid = inv.status === 'paid';
            const isSelected = selectedIds.includes(inv.id);
            const clientDisplay =
              inv.client.company.trim() ||
              inv.client.name.trim() ||
              'Unnamed Client';
            const sentLog = getLatestSentLog(inv.id);

            return (
              <div
                key={inv.id}
                className={`p-4 flex flex-col gap-3 transition-colors ${
                  isCurrent
                    ? 'bg-blue-50/40 dark:bg-blue-950/20'
                    : 'bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-start justify-between gap-3 min-w-0">
                  <div className="flex items-start gap-3 min-w-0">
                    {!isPaid ? (
                      <input
                        type="checkbox"
                        aria-label={`Select ${inv.invoiceNumber} for automated dispatch`}
                        checked={isSelected}
                        onChange={() => toggleSelect(inv.id)}
                        className="mt-1 w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-slate-900 cursor-pointer shrink-0"
                      />
                    ) : (
                      <CheckCircle2
                        className="mt-0.5 w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-label="Paid"
                      />
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                        <span className="font-mono tabular-nums">
                          {inv.invoiceNumber || 'Untitled'}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="truncate">{clientDisplay}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          {isPaid
                            ? 'Paid'
                            : `${STATUS_LABELS[inv.status]} · Due ${inv.dueDate || '—'}`}
                        </span>
                        {sentLog && (
                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            · Sent via {CHANNEL_LABELS[sentLog.channel] || sentLog.channel}
                          </span>
                        )}
                        {unsyncedSet.has(inv.id) && (
                          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                            · Saved on device (Sync pending)
                          </span>
                        )}
                        {inv.client.email && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[240px]">
                              {inv.client.email}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="block text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(displayAmount, inv.currency)}
                    </span>
                    {hasTds && (
                      <span className="block text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        Net after TDS
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 pl-7">
                  {!isPaid && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(inv.id, 'paid')}
                      title="Tag invoice as Paid"
                      className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Tag Paid
                    </button>
                  )}

                  {!isPaid && (
                    <select
                      aria-label={`Status for ${inv.invoiceNumber}`}
                      value={inv.status}
                      onChange={(e) =>
                        onUpdateStatus(inv.id, e.target.value as InvoiceStatus)
                      }
                      className="min-h-[32px] px-2 py-1 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-600"
                    >
                      <option value="draft">Draft</option>
                      <option value="sent">Sent</option>
                      <option value="paid">Paid</option>
                    </select>
                  )}

                  <button
                    type="button"
                    disabled={isExportingPdf}
                    onClick={() => void onSaveInvoicePdfToDevice(inv)}
                    aria-label={`Save ${inv.invoiceNumber} PDF to device`}
                    title="Save PDF to device storage"
                    className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    PDF
                  </button>

                  <button
                    type="button"
                    onClick={() => onLoadInvoice(inv)}
                    className="min-h-[32px] px-3 py-1 text-xs font-medium text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    {isCurrent ? 'Editing' : 'Open'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDuplicateInvoice(inv)}
                    aria-label={`Duplicate ${inv.invoiceNumber}`}
                    title="Duplicate with next invoice number"
                    className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteInvoice(inv.id)}
                    aria-label={`Delete ${inv.invoiceNumber}`}
                    title="Delete invoice"
                    className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
