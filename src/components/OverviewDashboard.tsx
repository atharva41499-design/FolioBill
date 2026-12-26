import {
  ArrowRight,
  FileBarChart2,
  FilePlus2,
  LayoutGrid,
  Lock,
  MessageSquare,
  Send,
} from 'lucide-react';
import { useMemo } from 'react';
import { motion } from 'motion/react';
import type {
  CurrencyCode,
  InvoiceData,
  SavedPayoutProfile,
  WorkspaceView,
} from '../types/invoice';
import { useLanguage } from '../context/LanguageContext';
import type { DueReminderCandidate } from '../utils/automation';
import { calculateInvoiceTotalsFor, formatCurrency } from '../utils/invoiceMath';
import { maskAccountNumber } from '../utils/masking';

interface OverviewDashboardProps {
  userName: string | null;
  invoices: InvoiceData[];
  dueCandidates: DueReminderCandidate[];
  savedPayoutProfiles: SavedPayoutProfile[];
  messagingConfigured: boolean;
  onSelectView: (view: WorkspaceView) => void;
  onCreateBlank: () => void;
  onLoadInvoice: (invoice: InvoiceData) => void;
  onOpenVault: () => void;
  onOpenMessagingSetup: () => void;
  onOpenStatements?: () => void;
}

export function OverviewDashboard({
  userName,
  invoices,
  dueCandidates,
  savedPayoutProfiles,
  messagingConfigured,
  onSelectView,
  onCreateBlank,
  onLoadInvoice,
  onOpenVault,
  onOpenMessagingSetup,
  onOpenStatements,
}: OverviewDashboardProps) {
  const { t } = useLanguage();
  const stats = useMemo(() => {
    const byCurrency: Record<
      string,
      { total: number; paid: number; pending: number; overdue: number; count: number }
    > = {};
    const now = Date.now();
    let paidCount = 0;
    let overdueCount = 0;

    for (const inv of invoices) {
      const cur = inv.currency || 'USD';
      if (!byCurrency[cur]) {
        byCurrency[cur] = { total: 0, paid: 0, pending: 0, overdue: 0, count: 0 };
      }
      const amt = calculateInvoiceTotalsFor(inv).netPayable;
      const b = byCurrency[cur];
      b.total += amt;
      b.count += 1;

      if (inv.status === 'paid') {
        b.paid += amt;
        paidCount += 1;
      } else {
        const dueMs = inv.dueDate ? Date.parse(`${inv.dueDate}T23:59:59Z`) : NaN;
        if (!Number.isNaN(dueMs) && dueMs < now) {
          b.overdue += amt;
          overdueCount += 1;
        } else {
          b.pending += amt;
        }
      }
    }

    const entries = Object.entries(byCurrency).sort((a, b) => b[1].count - a[1].count);
    const primaryCur = (entries[0]?.[0] || 'USD') as CurrencyCode;
    const primary = entries[0]?.[1] || { total: 0, paid: 0, pending: 0, overdue: 0, count: 0 };
    const totalAmt = Math.max(primary.total, 0.01);
    const paidPct = primary.total > 0 ? Math.min(100, Math.round((primary.paid / totalAmt) * 100)) : 0;
    const overduePct =
      primary.total > 0 ? Math.min(100 - paidPct, Math.round((primary.overdue / totalAmt) * 100)) : 0;
    const pendingPct = primary.total > 0 ? Math.max(0, 100 - paidPct - overduePct) : 0;

    return { primaryCur, primary, paidCount, overdueCount, paidPct, pendingPct, overduePct };
  }, [invoices]);

  const recentInvoices = useMemo(
    () =>
      [...invoices]
        .sort((a, b) => (b.updatedAt || b.issueDate).localeCompare(a.updatedAt || a.issueDate))
        .slice(0, 6),
    [invoices]
  );

  const defaultProfile = savedPayoutProfiles.find((p) => p.isDefault) || savedPayoutProfiles[0];

  return (
    <div className="space-y-6 view-enter">
      {/* Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-2">
        <div>
          <h2 className="font-serif text-3xl font-medium tracking-[-0.025em] text-[#0F3D34] dark:text-[#F2F4F1]">
            {userName ? `${t.overview.welcomePrefix}, ${userName.split(' ')[0]}` : t.overview.atAGlance}
          </h2>
          <p className="mt-1 text-sm text-[#5C6761] dark:text-[#9CA9A3]">
            {t.overview.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenStatements && (
            <button
              type="button"
              onClick={onOpenStatements}
              className="min-h-[38px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-[#C9C4B4] dark:border-[#2B4038] bg-white dark:bg-[#111B18] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] whitespace-nowrap cursor-pointer"
            >
              <FileBarChart2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {t.overview.exportStatement}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMessagingSetup}
            className="min-h-[38px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-[#C9C4B4] dark:border-[#2B4038] bg-white dark:bg-[#111B18] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] whitespace-nowrap cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {messagingConfigured ? t.overview.editMessaging : t.overview.setupMessaging}
          </button>
          <button
            type="button"
            onClick={onCreateBlank}
            className="min-h-[38px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {t.overview.newInvoice}
          </button>
        </div>
      </div>

      {/* 4-Column Financial Snapshot */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#DDD9CC] dark:divide-[#20302A]">
        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">{t.overview.totalBilled}</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
            {formatCurrency(stats.primary.total, stats.primaryCur)}
          </p>
          <p className="mt-1 text-xs text-[#6F7A74] dark:text-[#72807A] tabular-nums">
            {invoices.length} {invoices.length === 1 ? t.overview.invoiceSingular : t.overview.invoicePlural}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">{t.overview.collected}</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F3D34] dark:text-[#34D399]">
            {formatCurrency(stats.primary.paid, stats.primaryCur)}
          </p>
          <p className="mt-1 text-xs text-[#6F7A74] dark:text-[#72807A] tabular-nums">
            {stats.paidCount} {t.overview.paidSuffix}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">{t.overview.pending}</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#B48232] dark:text-[#D8A857]">
            {formatCurrency(stats.primary.pending, stats.primaryCur)}
          </p>
          <p className="mt-1 text-xs text-[#6F7A74] dark:text-[#72807A]">{t.overview.awaitingPayment}</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3]">{t.overview.overdue}</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              stats.overdueCount > 0
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-[#0F3D34] dark:text-[#F2F4F1]'
            }`}
          >
            {formatCurrency(stats.primary.overdue, stats.primaryCur)}
          </p>
          <p className="mt-1 text-xs text-[#6F7A74] dark:text-[#72807A] tabular-nums">
            {stats.overdueCount} {t.overview.pastDueSuffix}
          </p>
        </div>
      </div>

      {/* Collection Ratio Meter */}
      {stats.primary.total > 0 && (
        <div className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg px-5 py-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
              {t.overview.collectionProgress} ({stats.primaryCur})
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[#5C6761] dark:text-[#9CA9A3]">
              {t.overview.collected} {stats.paidPct}% · {t.overview.pending} {stats.pendingPct}% · {t.overview.overdue} {stats.overduePct}%
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#EBE7DC] dark:bg-[#182621] flex">
            {stats.paidPct > 0 && (
              <div
                style={{ width: `${stats.paidPct}%` }}
                className="h-full bg-[#0F3D34] dark:bg-[#34D399] transition-[width] duration-300"
              />
            )}
            {stats.pendingPct > 0 && (
              <div
                style={{ width: `${stats.pendingPct}%` }}
                className="h-full bg-[#B48232] dark:bg-[#D8A857] transition-[width] duration-300"
              />
            )}
            {stats.overduePct > 0 && (
              <div
                style={{ width: `${stats.overduePct}%` }}
                className="h-full bg-[#B84242] dark:bg-rose-400 transition-[width] duration-300"
              />
            )}
          </div>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Invoices */}
        <section className="lg:col-span-8 bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DDD9CC] dark:border-[#20302A] flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
              {t.overview.recentInvoices}
            </h3>
            <button
              type="button"
              onClick={() => onSelectView('saved')}
              className="text-xs font-medium text-[#0F3D34] dark:text-[#34D399] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              {t.overview.viewAll} <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>

          {recentInvoices.length === 0 ? (
            <div className="px-5 py-12 text-center space-y-3">
              <p className="text-sm font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
                {t.overview.noSavedTitle}
              </p>
              <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3] max-w-sm mx-auto">
                {t.overview.noSavedDesc}
              </p>
              <button
                type="button"
                onClick={onCreateBlank}
                className="min-h-[36px] px-4 py-1.5 text-xs font-semibold rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] cursor-pointer"
              >
                {t.overview.createFirstInvoice}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#EBE7DC] dark:divide-[#20302A]">
              {recentInvoices.map((inv) => {
                const total = calculateInvoiceTotalsFor(inv).netPayable;
                return (
                  <motion.button
                    key={inv.id}
                    type="button"
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{ duration: 0.14 }}
                    onClick={() => onLoadInvoice(inv)}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#F8F6F0] dark:hover:bg-[#182621]/60 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F3D34] dark:text-[#F2F4F1] truncate">
                        {inv.client.company || inv.client.name || 'Untitled Client'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6F7A74] dark:text-[#72807A] font-mono tabular-nums">
                        {inv.invoiceNumber || 'Draft'} · {inv.status}
                        {inv.dueDate ? ` · Due ${inv.dueDate}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1] shrink-0">
                      {formatCurrency(total, inv.currency)}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Side Action & Status Stack */}
        <div className="lg:col-span-4 space-y-5">
          {/* Default Bank Profile Card */}
          <motion.div
            whileHover={{ y: -2 }}
            transition={{ duration: 0.16 }}
            className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                {t.overview.savedBankProfile}
              </h3>
              <Lock className="w-4 h-4 text-[#5C6761] dark:text-[#9CA9A3]" aria-hidden="true" />
            </div>
            {defaultProfile ? (
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-[#141917] dark:text-[#F2F4F1]">
                  {defaultProfile.label}
                </p>
                <p className="text-[#5C6761] dark:text-[#9CA9A3]">
                  {[defaultProfile.sender.businessName, defaultProfile.bank.bankName]
                    .filter(Boolean)
                    .join(' · ') || 'Saved payout details'}
                </p>
                {defaultProfile.bank.accountNumber && (
                  <p className="font-mono text-[11px] tabular-nums text-[#6F7A74] dark:text-[#72807A]">
                    Acct {maskAccountNumber(defaultProfile.bank.accountNumber)}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3] leading-relaxed">
                {t.overview.saveBankOnce}
              </p>
            )}
            <button
              type="button"
              onClick={onOpenVault}
              className="w-full min-h-[34px] text-xs font-medium rounded-md border border-[#C9C4B4] dark:border-[#2B4038] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
            >
              {defaultProfile ? t.overview.manageBankVault : t.overview.saveFirstAccount}
            </button>
          </motion.div>

          {/* Reminders Card */}
          <motion.div
            whileHover={{ y: -2 }}
            transition={{ duration: 0.16 }}
            className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                {t.overview.followUpsCard}
              </h3>
              <Send className="w-4 h-4 text-[#B48232] dark:text-[#D8A857]" aria-hidden="true" />
            </div>
            <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3] leading-relaxed">
              {dueCandidates.length > 0
                ? `${dueCandidates.length} ${
                    dueCandidates.length === 1 ? 'reminder is' : 'reminders are'
                  } ready to go via Gmail, WhatsApp, or SMS.`
                : t.overview.noOverdueReminders}
            </p>
            <button
              type="button"
              onClick={() => onSelectView('followups')}
              className="w-full min-h-[34px] text-xs font-medium rounded-md border border-[#C9C4B4] dark:border-[#2B4038] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer"
            >
              {t.overview.openFollowUps}
            </button>
          </motion.div>

          {/* Browse Templates Card */}
          <motion.div
            whileHover={{ y: -2 }}
            transition={{ duration: 0.16 }}
            className="bg-[#0F3D34] dark:bg-[#182621] text-[#F7F5EF] rounded-lg p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{t.overview.layoutsTitle}</h3>
              <LayoutGrid className="w-4 h-4 text-[#D8A857]" aria-hidden="true" />
            </div>
            <p className="text-xs text-[#C6D4CF] leading-relaxed">
              {t.overview.layoutsDesc}
            </p>
            <button
              type="button"
              onClick={() => onSelectView('templates')}
              className="w-full min-h-[34px] text-xs font-semibold rounded-md bg-[#F3F0E8] text-[#0F3D34] hover:bg-white cursor-pointer"
            >
              {t.overview.exploreTemplates}
            </button>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
