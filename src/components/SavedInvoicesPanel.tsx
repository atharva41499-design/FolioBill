import type { User } from 'firebase/auth';
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  FilePlus2,
  LogIn,
  Mail,
  MessageCircle,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { InvoiceData, InvoiceStatus } from '../types/invoice';
import { buildOpenInvoiceReminderPayloads } from '../utils/contactExtractor';
import { calculateInvoiceTotalsFor, formatCurrency } from '../utils/invoiceMath';

interface SavedInvoicesPanelProps {
  user: User | null;
  onSignIn: () => void;
  invoices: InvoiceData[];
  activeInvoiceId: string;
  defaultCountryCode: string;
  onLoadInvoice: (invoice: InvoiceData) => void;
  onDuplicateInvoice: (invoice: InvoiceData) => void;
  onDeleteInvoice: (id: string) => void;
  onUpdateStatus: (id: string, status: InvoiceStatus) => void;
  onCreateBlank: () => void;
}

const STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  paid: 'Paid',
};

type FilterTab = 'all' | 'open' | 'paid' | 'draft' | 'sent';

export function SavedInvoicesPanel({
  user,
  onSignIn,
  invoices,
  activeInvoiceId,
  defaultCountryCode,
  onLoadInvoice,
  onDuplicateInvoice,
  onDeleteInvoice,
  onUpdateStatus,
  onCreateBlank,
}: SavedInvoicesPanelProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterTab>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showNotifyPanel, setShowNotifyPanel] = useState(false);
  const [customReminderNote, setCustomReminderNote] = useState('');
  const [notifiedIds, setNotifiedIds] = useState<string[]>([]);

  const openInvoices = invoices.filter((inv) => inv.status !== 'paid');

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

  const markNotified = (id: string) => {
    setNotifiedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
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
              ? `Synced to ${user.email} — exported invoices save automatically.`
              : 'Stored locally in this browser. Sign in to sync across devices.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateBlank}
          className="min-h-[38px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" aria-hidden="true" />
          New Blank
        </button>
      </div>

      {/* Sign-In Sync Prompt when signed out */}
      {!user && (
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Sign in with Google to back up every exported invoice to your account profile.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            Sign In
          </button>
        </div>
      )}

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

      {/* Bulk / Open Invoice Notification Bar */}
      {openInvoices.length > 0 && (
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-700 dark:text-slate-300">
            <span className="font-semibold">
              {selectedOpenInvoices.length > 0
                ? `${selectedOpenInvoices.length} selected open`
                : `${openInvoices.length} open`}
            </span>{' '}
            {notificationTargets.length === 1 ? 'invoice' : 'invoices'} awaiting payment
          </div>
          <button
            type="button"
            onClick={() => setShowNotifyPanel((v) => !v)}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            {selectedOpenInvoices.length > 0
              ? `Notify Selected (${selectedOpenInvoices.length})`
              : `Notify All Open (${openInvoices.length})`}
          </button>
        </div>
      )}

      {/* Payment Reminder Composer Drawer */}
      {showNotifyPanel && notificationTargets.length > 0 && (
        <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Send Payment Reminders ({notificationTargets.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customize an optional note, then dispatch via Email, Gmail, or WhatsApp for each invoice.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNotifyPanel(false)}
              aria-label="Close reminders panel"
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <input
            type="text"
            value={customReminderNote}
            onChange={(e) => setCustomReminderNote(e.target.value)}
            placeholder="Optional note (e.g. Checking in before month-end close!)"
            className="w-full min-h-[36px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
          />

          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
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
              const isSentReminder = notifiedIds.includes(inv.id);

              return (
                <div
                  key={inv.id}
                  className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono">{inv.invoiceNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{clientLabel}</span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        ({formatCurrency(payable, inv.currency)})
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {payloads.recipientEmail || 'No email'} ·{' '}
                      {payloads.recipientPhone?.formatted || 'No WhatsApp'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isSentReminder && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mr-1">
                        <Check className="w-3 h-3" aria-hidden="true" />
                        Opened
                      </span>
                    )}
                    <a
                      href={payloads.recipientEmail ? payloads.gmailHref : undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-disabled={!payloads.recipientEmail}
                      onClick={(e) => {
                        if (!payloads.recipientEmail) {
                          e.preventDefault();
                          return;
                        }
                        markNotified(inv.id);
                      }}
                      className={`min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border ${
                        payloads.recipientEmail
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent hover:opacity-90'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      <Mail className="w-3 h-3" aria-hidden="true" />
                      Gmail
                    </a>
                    <a
                      href={payloads.recipientEmail ? payloads.emailHref : undefined}
                      aria-disabled={!payloads.recipientEmail}
                      onClick={(e) => {
                        if (!payloads.recipientEmail) {
                          e.preventDefault();
                          return;
                        }
                        markNotified(inv.id);
                      }}
                      className={`min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border ${
                        payloads.recipientEmail
                          ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      Email
                    </a>
                    <a
                      href={payloads.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markNotified(inv.id)}
                      className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-emerald-700 hover:bg-emerald-800 text-white"
                    >
                      <MessageCircle className="w-3 h-3" aria-hidden="true" />
                      WhatsApp
                    </a>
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
                        aria-label={`Select ${inv.invoiceNumber} for notification`}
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
