import type { User } from 'firebase/auth';
import {
  CalendarClock,
  Eye,
  Mail,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings2,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { createInfluencerSampleInvoice } from '../data/presets';
import { LanguageSwitcher } from './LanguageSwitcher';
import type {
  AutomationCapabilities,
  AutomationConfig,
  DispatchLogEntry,
  InvoiceData,
  ScheduledServerJobSummary,
} from '../types/invoice';
import {
  DEFAULT_EMAIL_BODY_TEMPLATE,
  DEFAULT_EMAIL_SUBJECT_TEMPLATE,
  DEFAULT_WHATSAPP_BODY_TEMPLATE,
  TEMPLATE_TOKENS,
  getInvoiceDaysDelta,
  resolveFollowUpMessages,
  type DueReminderCandidate,
} from '../utils/automation';
import { calculateInvoiceTotalsFor, formatCurrency } from '../utils/invoiceMath';
import type {
  BatchDispatchChannel,
  BatchDispatchProgress,
  ReminderAttachmentChannel,
} from './SavedInvoicesPanel';

interface FollowUpsHubProps {
  user: User | null;
  invoices: InvoiceData[];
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
  onRetryScheduledJob?: (jobId: string) => Promise<void>;
  onScheduleSingleFollowUp?: (
    invoice: InvoiceData,
    channel: 'email-api' | 'whatsapp-api',
    sendAtIso: string
  ) => Promise<void>;
  onRunBatchAutomatedDispatch: (
    targets: InvoiceData[],
    channel: BatchDispatchChannel,
    customNote: string,
    triggerKey?: string | Record<string, string>
  ) => Promise<void>;
  onDispatchReminderWithAttachment: (
    invoice: InvoiceData,
    channel: ReminderAttachmentChannel,
    customNote: string
  ) => Promise<void>;
  onOpenIntegrations: () => void;
  onRefreshCapabilities: () => Promise<void>;
  onOpenSignIn: () => void;
}

type HubTab = 'queue' | 'sequences' | 'history' | 'channels';

export function FollowUpsHub({
  user,
  invoices,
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
  onRetryScheduledJob,
  onScheduleSingleFollowUp,
  onRunBatchAutomatedDispatch,
  onDispatchReminderWithAttachment,
  onOpenIntegrations,
  onRefreshCapabilities,
  onOpenSignIn,
}: FollowUpsHubProps) {
  const { language, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<HubTab>('queue');
  const [previewCandidate, setPreviewCandidate] = useState<InvoiceData | null>(null);
  const [schedulingInvoiceId, setSchedulingInvoiceId] = useState<string | null>(null);
  const [scheduleDateTime, setScheduleDateTime] = useState<string>(() => {
    const d = new Date(Date.now() + 86_400_000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [scheduleChannel, setScheduleChannel] = useState<'email-api' | 'whatsapp-api'>('email-api');
  const [isSyncing, setIsSyncing] = useState(false);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string>('sample');
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyChannel, setHistoryChannel] = useState<string>('all');

  const openInvoices = useMemo(
    () => invoices.filter((inv) => inv.status !== 'paid'),
    [invoices]
  );

  const upcomingInvoices = useMemo(() => {
    const dueIds = new Set(dueCandidates.map((c) => c.invoice.id));
    return openInvoices
      .filter((inv) => !dueIds.has(inv.id))
      .map((inv) => ({ inv, delta: getInvoiceDaysDelta(inv.dueDate) }))
      .sort((a, b) => (a.inv.dueDate || '9999').localeCompare(b.inv.dueDate || '9999'));
  }, [openInvoices, dueCandidates]);

  const activeJobs = useMemo(
    () => scheduledServerJobs.filter((j) => j.status === 'scheduled'),
    [scheduledServerJobs]
  );

  const sentLast30Days = useMemo(() => {
    const cutoff = Date.now() - 30 * 86_400_000;
    return dispatchLogs.filter(
      (l) => l.status === 'sent' && Date.parse(l.dispatchedAtIso || '') >= cutoff
    ).length;
  }, [dispatchLogs]);

  const templatePreviewInvoice = useMemo(() => {
    if (previewInvoiceId === 'sample') return createInfluencerSampleInvoice();
    return (
      invoices.find((i) => i.id === previewInvoiceId) ||
      openInvoices[0] ||
      createInfluencerSampleInvoice()
    );
  }, [previewInvoiceId, invoices, openInvoices]);

  const liveRendered = useMemo(
    () =>
      resolveFollowUpMessages(
        templatePreviewInvoice,
        automationConfig,
        defaultCountryCode,
        language
      ),
    [templatePreviewInvoice, automationConfig, defaultCountryCode, language]
  );

  const filteredLogs = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return dispatchLogs.filter((entry) => {
      const matchChannel = historyChannel === 'all' || entry.channel === historyChannel;
      const matchQuery =
        !q ||
        entry.invoiceNumber.toLowerCase().includes(q) ||
        entry.recipient.toLowerCase().includes(q) ||
        entry.triggerKey.toLowerCase().includes(q);
      return matchChannel && matchQuery;
    });
  }, [dispatchLogs, historyQuery, historyChannel]);

  const isBusy = Boolean(isExportingPdf || batchProgress?.active || isSyncing);

  const handleSyncSchedule = async () => {
    setIsSyncing(true);
    try {
      await onSyncBackgroundSchedule(openInvoices);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConfirmSingleSchedule = async (inv: InvoiceData) => {
    if (!onScheduleSingleFollowUp) return;
    const parsed = new Date(scheduleDateTime);
    if (Number.isNaN(parsed.getTime())) return;
    setIsSyncing(true);
    try {
      await onScheduleSingleFollowUp(inv, scheduleChannel, parsed.toISOString());
      setSchedulingInvoiceId(null);
    } finally {
      setIsSyncing(false);
    }
  };

  const insertToken = (
    field: 'emailSubjectTemplate' | 'emailBodyTemplate' | 'whatsappBodyTemplate',
    token: string
  ) => {
    const fallback =
      field === 'emailSubjectTemplate'
        ? DEFAULT_EMAIL_SUBJECT_TEMPLATE
        : field === 'emailBodyTemplate'
        ? DEFAULT_EMAIL_BODY_TEMPLATE
        : DEFAULT_WHATSAPP_BODY_TEMPLATE;
    const current = automationConfig[field] || fallback;
    onUpdateAutomationConfig({
      ...automationConfig,
      [field]: `${current}${current.endsWith(' ') || !current ? '' : ' '}${token}`,
    });
  };

  const tabs: Array<{ id: HubTab; label: string; count?: number }> = [
    { id: 'queue', label: t.followups.tabQueue, count: dueCandidates.length },
    { id: 'sequences', label: t.followups.tabSequences },
    {
      id: 'history',
      label: t.followups.tabHistory,
      count: activeJobs.length > 0 ? activeJobs.length : undefined,
    },
    { id: 'channels', label: t.followups.tabChannels },
  ];

  const previewModalResolved = previewCandidate
    ? resolveFollowUpMessages(previewCandidate, automationConfig, defaultCountryCode, language)
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-[34px] font-normal tracking-[-0.02em] text-[#0F3D34] dark:text-[#F2F4F1] leading-tight">
            Automated Follow-ups
          </h1>
          <p className="mt-1 text-sm text-[#5C6761] dark:text-[#9CA9A3]">
            Schedule reminders, customize Email and WhatsApp templates, and track every dispatched PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isBusy || openInvoices.length === 0}
            onClick={() => void handleSyncSchedule()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] disabled:opacity-40 rounded-lg cursor-pointer"
          >
            <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
            Sync 24/7 Schedule
          </button>
          <button
            type="button"
            disabled={isBusy || dueCandidates.length === 0}
            onClick={() => {
              const triggerMap: Record<string, string> = {};
              for (const item of dueCandidates) {
                triggerMap[item.invoice.id] = item.triggerKey;
              }
              const mode: BatchDispatchChannel =
                automationCapabilities.whatsappCloudConfigured &&
                automationConfig.preferredWhatsAppEngine === 'whatsapp-api'
                  ? 'both'
                  : 'email-auto';
              void onRunBatchAutomatedDispatch(
                dueCandidates.map((d) => d.invoice),
                mode,
                automationConfig.customFollowUpNote,
                triggerMap
              );
            }}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#F7F5EF] dark:text-[#06130F] bg-[#0F3D34] dark:bg-[#34D399] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] disabled:opacity-40 rounded-lg cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            Auto-Send All Due ({dueCandidates.length})
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#DDD9CC] dark:divide-[#20302A]">
        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">Due Now</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
            {dueCandidates.length}
          </p>
          <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
            Ready to send with PDF
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">Upcoming Open</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
            {upcomingInvoices.length}
          </p>
          <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
            Waiting for trigger window
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">Active Server Jobs</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
            {activeJobs.length}
          </p>
          <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
            Queued for background send
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">Sent (30d)</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {sentLast30Days}
          </p>
          <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
            Logged follow-up dispatches
          </p>
        </div>
      </div>

      {/* Unboxed Channel Readiness Line */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-[#49544F] dark:text-[#9CA9A3]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span>
            Gmail Direct:{' '}
            <strong className="text-[#0F3D34] dark:text-[#F2F4F1] font-medium">Available</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
          <span>
            Auto WhatsApp:{' '}
            <strong
              className={`font-medium ${
                automationCapabilities.whatsappCloudConfigured
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-[#5C6761] dark:text-[#9CA9A3]'
              }`}
            >
              {automationCapabilities.whatsappCloudConfigured ? 'Active' : 'Needs owner setup'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
          <span>
            Scheduled Email:{' '}
            <strong
              className={`font-medium ${
                automationCapabilities.emailApiConfigured
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-[#5C6761] dark:text-[#9CA9A3]'
              }`}
            >
              {automationCapabilities.emailApiConfigured ? 'Active' : 'Needs owner setup'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
          <span>
            CRM Sync:{' '}
            <strong
              className={`font-medium ${
                automationCapabilities.webhookConfigured
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-[#5C6761] dark:text-[#9CA9A3]'
              }`}
            >
              {automationCapabilities.webhookConfigured ? 'Active' : 'Optional'}
            </strong>
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenIntegrations}
          className="inline-flex items-center gap-1 font-medium text-[#0F3D34] dark:text-[#F2F4F1] underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-2 hover:underline cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
          Messaging Setup
        </button>
      </div>

      {/* Outbound Message Language Picker */}
      <div className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg px-5 py-4">
        <LanguageSwitcher variant="inline" />
      </div>

      {/* Live Animated Automation Sequence Timeline */}
      <div className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="text-xs font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
            Live Follow-up Cadence
          </span>
          <span className="font-mono text-[11px] text-[#5C6761] dark:text-[#9CA9A3] tabular-nums">
            {automationConfig.enableScheduledReminders ? 'Schedule active' : 'Schedule paused'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            {
              label: 'Pre-due',
              timing: `−${automationConfig.remindBeforeDueDays ?? 2}d`,
              on: Boolean(
                automationConfig.enableScheduledReminders &&
                  (automationConfig.remindBeforeDueDays ?? 0) > 0
              ),
            },
            {
              label: 'Due date',
              timing: 'Day 0',
              on: Boolean(
                automationConfig.enableScheduledReminders && automationConfig.remindOnDueDate
              ),
            },
            {
              label: 'Gentle nudge',
              timing: '+3d',
              on: Boolean(
                automationConfig.enableScheduledReminders && automationConfig.remind3DaysOverdue
              ),
            },
            {
              label: 'Follow-up',
              timing: '+7d',
              on: Boolean(
                automationConfig.enableScheduledReminders && automationConfig.remind7DaysOverdue
              ),
            },
            {
              label: 'Final notice',
              timing: '+14d',
              on: Boolean(
                automationConfig.enableScheduledReminders && automationConfig.remind14DaysOverdue
              ),
            },
          ].map((stage, idx) => (
            <motion.div
              key={stage.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-1.5"
            >
              <div
                aria-hidden="true"
                className={`h-[3px] w-full rounded-full transition-colors ${
                  stage.on
                    ? idx < 2
                      ? 'bg-[#0F3D34] dark:bg-[#34D399]'
                      : 'bg-[#B48232] dark:bg-[#D8A857]'
                    : 'bg-[#DDD9CC] dark:bg-[#20302A]'
                }`}
              />
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`text-xs font-medium ${
                    stage.on
                      ? 'text-[#0F3D34] dark:text-[#F2F4F1]'
                      : 'text-[#6F7A74] dark:text-[#72807A]'
                  }`}
                >
                  {stage.label}
                </span>
                <span className="font-mono text-[10px] text-[#6F7A74] dark:text-[#72807A] tabular-nums">
                  {stage.timing}
                </span>
              </div>
              <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                {stage.on ? 'Auto-triggered' : 'Off'}
              </p>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Main 4-Tab Surface */}
      <div className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg overflow-hidden">
        <div
          role="tablist"
          aria-label="Follow-ups workspace tabs"
          className="px-5 border-b border-[#DDD9CC] dark:border-[#20302A] flex items-center gap-7 overflow-x-auto"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-4 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'text-[#0F3D34] dark:text-[#F2F4F1]'
                    : 'text-[#5C6761] dark:text-[#9CA9A3] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1]'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && tab.count > 0 && (
                  <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[#B48232] dark:text-[#D8A857]">
                    {tab.count}
                  </span>
                )}
                {active && (
                  <motion.span
                    layoutId="followups-active-tab-rail"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#0F3D34] dark:bg-[#34D399]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: ACTION QUEUE */}
        {activeTab === 'queue' && (
          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                  Due &amp; Overdue Queue ({dueCandidates.length})
                </h2>
                {batchProgress?.active && (
                  <span className="text-xs font-mono text-[#9A744B] tabular-nums">
                    Sending {batchProgress.completed + 1}/{batchProgress.total}:{' '}
                    {batchProgress.currentLabel}
                  </span>
                )}
              </div>

              {dueCandidates.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#5C6761] dark:text-[#9CA9A3]">
                  You are all caught up — no open invoices have pending reminders right now.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800 border border-[#DDD9CC] dark:border-[#20302A] rounded-md">
                  {dueCandidates.map((item) => {
                    const totals = calculateInvoiceTotalsFor(item.invoice);
                    const isScheduling = schedulingInvoiceId === item.invoice.id;
                    return (
                      <div key={`${item.invoice.id}-${item.triggerKey}`} className="p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="font-mono text-xs font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                                {item.invoice.invoiceNumber}
                              </span>
                              <span className="text-sm font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
                                {item.invoice.client.company || item.invoice.client.name}
                              </span>
                              <span
                                className={`text-xs font-medium ${
                                  item.daysOverdue > 0
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {item.triggerLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                              {[item.recipientEmail, item.recipientPhoneFormatted]
                                .filter(Boolean)
                                .join(' · ')}{' '}
                              · {formatCurrency(totals.netPayable, item.invoice.currency)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewCandidate(item.invoice)}
                              className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              Preview
                            </button>
                            {item.recipientEmail && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void onDispatchReminderWithAttachment(
                                    item.invoice,
                                    automationConfig.preferredEmailEngine === 'email-api' &&
                                      automationCapabilities.emailApiConfigured
                                      ? 'email-api-pdf'
                                      : 'gmail-pdf',
                                    automationConfig.customFollowUpNote
                                  )
                                }
                                className="min-h-[32px] inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-lg bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] disabled:opacity-40 cursor-pointer"
                              >
                                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                                Email PDF
                              </button>
                            )}
                            {item.recipientPhoneDigits && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void onDispatchReminderWithAttachment(
                                      item.invoice,
                                      automationCapabilities.whatsappCloudConfigured
                                        ? 'whatsapp-api-pdf'
                                        : 'whatsapp-manual',
                                      automationConfig.customFollowUpNote
                                    )
                                  }
                                  className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-lg border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 disabled:opacity-40 cursor-pointer"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  {automationCapabilities.whatsappCloudConfigured
                                    ? 'WhatsApp API'
                                    : 'WhatsApp'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void onDispatchReminderWithAttachment(
                                      item.invoice,
                                      'sms-manual',
                                      automationConfig.customFollowUpNote
                                    )
                                  }
                                  className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-lg border border-[#DDD9CC] dark:border-[#2B4038] bg-[#F7F5EF] dark:bg-[#182621] text-[#0F3D34] dark:text-[#E5EBE7] hover:bg-[#EBE7DC] dark:hover:bg-[#20302A] disabled:opacity-40 cursor-pointer"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                                  Messages
                                </button>
                              </>
                            )}
                            {onScheduleSingleFollowUp &&
                              (automationCapabilities.emailApiConfigured ||
                                automationCapabilities.whatsappCloudConfigured) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSchedulingInvoiceId(isScheduling ? null : item.invoice.id)
                                  }
                                  className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-[#DDD9CC] dark:border-[#20302A] text-zinc-600 dark:text-zinc-300 hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                                >
                                  <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                                  Schedule
                                </button>
                              )}
                          </div>
                        </div>

                        {isScheduling && onScheduleSingleFollowUp && (
                          <div className="pt-3 border-t border-zinc-200/70 dark:border-[#20302A] flex flex-wrap items-center gap-2.5 text-xs">
                            <input
                              type="datetime-local"
                              value={scheduleDateTime}
                              onChange={(e) => setScheduleDateTime(e.target.value)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]"
                            />
                            <select
                              value={scheduleChannel}
                              onChange={(e) =>
                                setScheduleChannel(
                                  e.target.value as 'email-api' | 'whatsapp-api'
                                )
                              }
                              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]"
                            >
                              {automationCapabilities.emailApiConfigured && (
                                <option value="email-api">Email API (Resend)</option>
                              )}
                              {automationCapabilities.whatsappCloudConfigured && (
                                <option value="whatsapp-api">WhatsApp Cloud API</option>
                              )}
                            </select>
                            <button
                              type="button"
                              disabled={isSyncing}
                              onClick={() => void handleConfirmSingleSchedule(item.invoice)}
                              className="min-h-[34px] px-3 py-1 font-semibold rounded-lg bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] cursor-pointer"
                            >
                              Queue Job
                            </button>
                            <button
                              type="button"
                              onClick={() => setSchedulingInvoiceId(null)}
                              className="text-zinc-500 hover:text-zinc-900 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {upcomingInvoices.length > 0 && (
              <div className="p-5 space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                  Upcoming Open Invoices ({upcomingInvoices.length})
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
                      {upcomingInvoices.map(({ inv, delta }) => {
                        const totals = calculateInvoiceTotalsFor(inv);
                        return (
                          <tr key={inv.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30">
                            <td className="py-2.5 pr-3 font-mono font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                              {inv.invoiceNumber}
                            </td>
                            <td className="py-2.5 px-3 text-[#2E3834] dark:text-[#E5EBE7]">
                              {inv.client.company || inv.client.name || 'Unnamed Client'}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-[#5C6761] dark:text-[#9CA9A3]">
                              {inv.dueDate || '—'}
                              {delta !== null && delta < 0 ? ` (in ${Math.abs(delta)}d)` : ''}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
                              {formatCurrency(totals.netPayable, inv.currency)}
                            </td>
                            <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setPreviewCandidate(inv)}
                                className="text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1] underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-2 hover:underline cursor-pointer"
                              >
                                Preview message
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SEQUENCES & TEMPLATES */}
        {activeTab === 'sequences' && (
          <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-6">
              {/* Cadence Rules */}
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1] flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-zinc-500" aria-hidden="true" />
                  Reminder Cadence
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="flex items-start gap-2.5 p-3 rounded-md border border-[#DDD9CC] dark:border-[#20302A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={automationConfig.autoSendOnFinalize}
                      onChange={(e) =>
                        onUpdateAutomationConfig({
                          ...automationConfig,
                          autoSendOnFinalize: e.target.checked,
                        })
                      }
                      className="mt-0.5 w-4 h-4 rounded"
                    />
                    <span>
                      <strong className="block text-[#0F3D34] dark:text-[#F2F4F1]">Auto-send on finalize</strong>
                      <span className="text-[#5C6761] dark:text-[#9CA9A3]">
                        Offer immediate dispatch right after creating an invoice
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 p-3 rounded-md border border-[#DDD9CC] dark:border-[#20302A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={automationConfig.enableScheduledReminders}
                      onChange={(e) =>
                        onUpdateAutomationConfig({
                          ...automationConfig,
                          enableScheduledReminders: e.target.checked,
                        })
                      }
                      className="mt-0.5 w-4 h-4 rounded"
                    />
                    <span>
                      <strong className="block text-[#0F3D34] dark:text-[#F2F4F1]">Enable scheduled follow-ups</strong>
                      <span className="text-[#5C6761] dark:text-[#9CA9A3]">
                        Automatically flag and schedule unpaid reminders
                      </span>
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs pt-1">
                  <div className="p-3 rounded-md border border-[#DDD9CC] dark:border-[#20302A] space-y-1">
                    <span className="block text-[#5C6761] dark:text-[#9CA9A3]">Before due</span>
                    <select
                      value={automationConfig.remindBeforeDueDays ?? 0}
                      onChange={(e) =>
                        onUpdateAutomationConfig({
                          ...automationConfig,
                          remindBeforeDueDays: Number(e.target.value),
                        })
                      }
                      className="w-full min-h-[32px] px-2 py-1 rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]"
                    >
                      <option value={0}>Off</option>
                      <option value={1}>1 day before</option>
                      <option value={2}>2 days before</option>
                      <option value={3}>3 days before</option>
                      <option value={5}>5 days before</option>
                      <option value={7}>7 days before</option>
                    </select>
                  </div>

                  {(
                    [
                      { key: 'remindOnDueDate', label: 'On due date' },
                      { key: 'remind3DaysOverdue', label: '3 days overdue' },
                      { key: 'remind7DaysOverdue', label: '7 days overdue' },
                      { key: 'remind14DaysOverdue', label: '14 days overdue' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2 p-3 rounded-md border border-[#DDD9CC] dark:border-[#20302A] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(automationConfig[item.key])}
                        onChange={(e) =>
                          onUpdateAutomationConfig({
                            ...automationConfig,
                            [item.key]: e.target.checked,
                          })
                        }
                        className="w-4 h-4 rounded"
                      />
                      <span className="font-medium text-[#141917] dark:text-[#E5EBE7]">
                        {item.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Preferred Engines */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1">
                    Preferred Email Engine
                  </label>
                  <select
                    value={automationConfig.preferredEmailEngine}
                    onChange={(e) =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        preferredEmailEngine: e.target.value as 'gmail' | 'email-api',
                      })
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]"
                  >
                    <option value="gmail">Gmail Direct (OAuth + PDF)</option>
                    <option value="email-api">Server Email API (Resend + PDF)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1">
                    Preferred WhatsApp Engine
                  </label>
                  <select
                    value={automationConfig.preferredWhatsAppEngine}
                    onChange={(e) =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        preferredWhatsAppEngine: e.target.value as 'whatsapp-api' | 'manual',
                      })
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]"
                  >
                    <option value="whatsapp-api">WhatsApp Business Cloud API</option>
                    <option value="manual">1-Click WhatsApp Web Fallback</option>
                  </select>
                </div>
              </div>

              {/* Message Templates */}
              <div className="space-y-4 pt-2 border-t border-zinc-200/70 dark:border-[#20302A]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                    Message Templates
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        emailSubjectTemplate: '',
                        emailBodyTemplate: '',
                        whatsappBodyTemplate: '',
                      })
                    }
                    className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                  >
                    Reset to defaults
                  </button>
                </div>

                {/* Clickable token insert bar */}
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className="text-zinc-400 mr-1 self-center">Insert variable:</span>
                  {TEMPLATE_TOKENS.map((t) => (
                    <button
                      key={t.token}
                      type="button"
                      title={t.description}
                      onClick={() => insertToken('emailBodyTemplate', t.token)}
                      className="px-2 py-0.5 font-mono rounded border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#182621] text-[#2E3834] dark:text-[#C9D3CE] hover:border-zinc-400 cursor-pointer"
                    >
                      {t.token}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1">
                    Email Subject
                  </label>
                  <input
                    type="text"
                    value={automationConfig.emailSubjectTemplate ?? ''}
                    placeholder={DEFAULT_EMAIL_SUBJECT_TEMPLATE}
                    onChange={(e) =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        emailSubjectTemplate: e.target.value,
                      })
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1">
                    Email Body
                  </label>
                  <textarea
                    rows={5}
                    value={automationConfig.emailBodyTemplate ?? ''}
                    placeholder={DEFAULT_EMAIL_BODY_TEMPLATE}
                    onChange={(e) =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        emailBodyTemplate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1] font-sans"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1">
                    WhatsApp Caption
                  </label>
                  <textarea
                    rows={3}
                    value={automationConfig.whatsappBodyTemplate ?? ''}
                    placeholder={DEFAULT_WHATSAPP_BODY_TEMPLATE}
                    onChange={(e) =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        whatsappBodyTemplate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1] font-sans"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1">
                    Shared Follow-up Note (appended via {'{{note}}'})
                  </label>
                  <input
                    type="text"
                    value={automationConfig.customFollowUpNote}
                    placeholder="e.g. You can scan the UPI QR code on the PDF to pay instantly."
                    onChange={(e) =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        customFollowUpNote: e.target.value.slice(0, 500),
                      })
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]"
                  />
                </div>
              </div>
            </div>

            {/* Live Message Preview Column */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                  Live Preview
                </span>
                <select
                  value={previewInvoiceId}
                  onChange={(e) => setPreviewInvoiceId(e.target.value)}
                  className="min-h-[32px] px-2.5 py-1 text-xs rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#182621] text-[#141917] dark:text-[#E5EBE7] max-w-[200px]"
                >
                  <option value="sample">Sample Invoice</option>
                  {invoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber || 'Invoice'} — {inv.client.company || inv.client.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50/70 dark:bg-[#182621]/40 p-4 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#2E3834] dark:text-[#E5EBE7]">
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  Email Preview
                </div>
                <p className="font-medium text-[#0F3D34] dark:text-[#F2F4F1] border-b border-[#DDD9CC] dark:border-[#20302A] pb-2">
                  {liveRendered.subject}
                </p>
                <pre className="whitespace-pre-wrap font-sans text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {liveRendered.emailBody}
                </pre>
              </div>

              <div className="rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  WhatsApp Preview
                </div>
                <p className="whitespace-pre-wrap text-[#2E3834] dark:text-[#E5EBE7] leading-relaxed">
                  {liveRendered.whatsappBody}
                </p>
              </div>

              <div className="rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-[#F7F5EF] dark:bg-[#182621]/60 p-4 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#0F3D34] dark:text-[#34D399]">
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  Messages (SMS / iMessage) Preview
                </div>
                <p className="whitespace-pre-wrap text-[#2E3834] dark:text-[#E5EBE7] leading-relaxed">
                  {liveRendered.smsBody}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SCHEDULED JOBS & HISTORY */}
        {activeTab === 'history' && (
          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
            <div className="p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                Server Scheduled Jobs ({scheduledServerJobs.length})
              </h2>
              {scheduledServerJobs.length === 0 ? (
                <p className="py-4 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                  No server-side jobs queued yet. Connect Resend or Meta WhatsApp Cloud API and click &ldquo;Sync 24/7 Schedule&rdquo;.
                </p>
              ) : (
                <div className="overflow-x-auto border border-[#DDD9CC] dark:border-[#20302A] rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#DDD9CC] dark:border-[#20302A] text-[11px] uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                        <th className="py-2.5 px-3">Invoice</th>
                        <th className="py-2.5 px-3">Channel</th>
                        <th className="py-2.5 px-3">Recipient</th>
                        <th className="py-2.5 px-3">Send At</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
                      {scheduledServerJobs.map((job) => (
                        <tr key={job.id}>
                          <td className="py-2.5 px-3 font-mono font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                            {job.invoiceNumber}
                            <span className="block font-sans font-normal text-[11px] text-zinc-500">
                              {job.triggerKey}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[#2E3834] dark:text-[#C9D3CE]">
                            {job.channel === 'whatsapp-api' ? 'WhatsApp API' : 'Email API'}
                          </td>
                          <td className="py-2.5 px-3 text-[#2E3834] dark:text-[#C9D3CE]">
                            {job.recipient}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-[#5C6761] dark:text-[#9CA9A3]">
                            {job.sendAtIso.slice(0, 16).replace('T', ' ')}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`font-medium ${
                                job.status === 'sent'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : job.status === 'failed'
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : job.status === 'cancelled'
                                  ? 'text-zinc-400'
                                  : 'text-[#0F3D34] dark:text-[#F2F4F1]'
                              }`}
                            >
                              {job.status}
                            </span>
                            {job.lastError && (
                              <span className="block text-[11px] text-rose-600 dark:text-rose-400 max-w-[200px] truncate">
                                {job.lastError}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                            {job.status === 'failed' && onRetryScheduledJob && (
                              <button
                                type="button"
                                onClick={() => void onRetryScheduledJob(job.id)}
                                className="inline-flex items-center gap-1 font-medium text-[#0F3D34] dark:text-[#F2F4F1] hover:underline cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                Retry
                              </button>
                            )}
                            {job.status === 'scheduled' && (
                              <button
                                type="button"
                                onClick={() => void onCancelScheduledJob(job.id)}
                                className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Dispatch History */}
            <div className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                  Dispatch History ({filteredLogs.length})
                </h2>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
                    <input
                      type="search"
                      value={historyQuery}
                      onChange={(e) => setHistoryQuery(e.target.value)}
                      placeholder="Filter history..."
                      className="min-h-[32px] pl-8 pr-2.5 py-1 text-xs rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]"
                    />
                  </div>
                  <select
                    value={historyChannel}
                    onChange={(e) => setHistoryChannel(e.target.value)}
                    className="min-h-[32px] px-2.5 py-1 text-xs rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#182621] text-[#2E3834] dark:text-[#E5EBE7]"
                  >
                    <option value="all">All channels</option>
                    <option value="gmail">Gmail</option>
                    <option value="email-api">Email API</option>
                    <option value="whatsapp-api">WhatsApp API</option>
                  </select>
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                  No follow-up dispatches recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto border border-[#DDD9CC] dark:border-[#20302A] rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#DDD9CC] dark:border-[#20302A] text-[11px] uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Invoice</th>
                        <th className="py-2.5 px-3">Channel</th>
                        <th className="py-2.5 px-3">Recipient</th>
                        <th className="py-2.5 px-3">Trigger</th>
                        <th className="py-2.5 px-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
                      {filteredLogs.slice(0, 60).map((entry) => (
                        <tr key={entry.id}>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-[#5C6761] dark:text-[#9CA9A3]">
                            {entry.dispatchedAtIso.slice(0, 16).replace('T', ' ')}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                            {entry.invoiceNumber}
                          </td>
                          <td className="py-2.5 px-3 text-[#2E3834] dark:text-[#C9D3CE]">
                            {entry.channel}
                          </td>
                          <td className="py-2.5 px-3 text-[#2E3834] dark:text-[#C9D3CE]">
                            {entry.recipient}
                          </td>
                          <td className="py-2.5 px-3 text-[#5C6761] dark:text-[#9CA9A3]">
                            {entry.triggerKey}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <span
                              className={`font-medium ${
                                entry.status === 'sent'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {entry.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: MESSAGING SETUP */}
        {activeTab === 'channels' && (
          <div className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                  Email &amp; WhatsApp Setup
                </h2>
                <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                  Basic sender info and one-click connection — no API keys required.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onRefreshCapabilities()}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-lg border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Refresh Status
                </button>
                <button
                  type="button"
                  onClick={onOpenIntegrations}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1 text-xs font-semibold rounded-lg bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  Edit Messaging Setup
                </button>
              </div>
            </div>

            {!user && (
              <div className="px-4 py-3 rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50 dark:bg-[#182621]/40 flex items-center justify-between gap-3 text-xs">
                <span className="text-zinc-600 dark:text-zinc-300">
                  Sign in with Google or email to sync your reminder settings across devices and enable scheduled sending.
                </span>
                <button
                  type="button"
                  onClick={onOpenSignIn}
                  className="font-semibold text-[#0F3D34] dark:text-[#F2F4F1] underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-2 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Sign in
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  title: 'Gmail Direct (One-Click)',
                  status: 'Ready now',
                  connected: true,
                  desc: 'Connect your Google account once to send polished invoice PDFs straight from your own email address.',
                },
                {
                  title: 'Messages (SMS / iMessage)',
                  status: 'Ready now',
                  connected: true,
                  desc: 'Share invoice PDFs via your phone share sheet or launch Android Messages / iMessage with a crisp prefilled reminder.',
                },
                {
                  title: 'Automated Email Reminders',
                  status: automationCapabilities.emailApiConfigured
                    ? 'Active'
                    : 'Waiting for site owner activation',
                  connected: automationCapabilities.emailApiConfigured,
                  desc: 'Sends scheduled due-date and overdue reminders automatically in the background, even when your browser is closed.',
                },
                {
                  title: 'Automated WhatsApp Delivery',
                  status: automationCapabilities.whatsappCloudConfigured
                    ? 'Active'
                    : 'Manual + Share Sheet ready',
                  connected: automationCapabilities.whatsappCloudConfigured,
                  desc: 'Share directly to WhatsApp from any device, or let the site owner enable zero-touch PDF dispatch.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="p-4 rounded-md border border-[#DDD9CC] dark:border-[#20302A] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                      {card.title}
                    </h3>
                    <span
                      className={`text-xs font-medium whitespace-nowrap ${
                        card.connected
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#6F7A74] dark:text-[#72807A]'
                      }`}
                    >
                      {card.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3] leading-relaxed">
                    {card.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Preview Message Modal */}
      {previewCandidate && previewModalResolved && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Preview follow-up message"
          className="fixed inset-0 z-50 bg-zinc-950/55 backdrop-blur-xs flex items-center justify-center p-4 backdrop-enter"
          onClick={() => setPreviewCandidate(null)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-[#111B18] rounded-lg border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden modal-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#DDD9CC] dark:border-[#20302A] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#9A744B]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                  Message Preview — {previewCandidate.invoiceNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewCandidate(null)}
                aria-label="Close message preview"
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              <div className="space-y-1.5">
                <p className="font-semibold text-[#2E3834] dark:text-[#C9D3CE]">Email Subject</p>
                <p className="p-2.5 rounded-lg bg-zinc-50 dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]">
                  {previewModalResolved.subject}
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold text-[#2E3834] dark:text-[#C9D3CE]">Email Body</p>
                <pre className="p-3 rounded-lg bg-zinc-50 dark:bg-[#182621] whitespace-pre-wrap font-sans text-[#2E3834] dark:text-[#E5EBE7] leading-relaxed">
                  {previewModalResolved.emailBody}
                </pre>
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold text-[#2E3834] dark:text-[#C9D3CE]">WhatsApp Caption</p>
                <p className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/25 whitespace-pre-wrap text-[#141917] dark:text-[#E5EBE7] leading-relaxed">
                  {previewModalResolved.whatsappBody}
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold text-[#2E3834] dark:text-[#C9D3CE]">Messages (SMS) Copy</p>
                <p className="p-3 rounded-lg bg-[#F7F5EF] dark:bg-[#182621] whitespace-pre-wrap text-[#141917] dark:text-[#E5EBE7] leading-relaxed">
                  {previewModalResolved.smsBody}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
