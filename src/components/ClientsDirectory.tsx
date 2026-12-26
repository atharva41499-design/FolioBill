import { FileBarChart2, FilePlus2, Mail, Phone, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ClientDetails, CurrencyCode, InvoiceData } from '../types/invoice';
import { calculateInvoiceTotalsFor, formatCurrency } from '../utils/invoiceMath';

interface ClientsDirectoryProps {
  invoices: InvoiceData[];
  onNewInvoiceForClient: (client: ClientDetails, currency: CurrencyCode) => void;
  onCreateBlank: () => void;
  onOpenStatements?: (clientKey?: string) => void;
}

type SortKey = 'recent' | 'billed' | 'outstanding' | 'name';

interface AggregatedClient {
  key: string;
  label: string;
  client: ClientDetails;
  currency: CurrencyCode;
  invoiceCount: number;
  totalBilled: number;
  outstanding: number;
  lastUsed: string;
}

export function ClientsDirectory({
  invoices,
  onNewInvoiceForClient,
  onCreateBlank,
  onOpenStatements,
}: ClientsDirectoryProps) {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('recent');

  const clients = useMemo<AggregatedClient[]>(() => {
    const map = new Map<string, AggregatedClient>();
    for (const inv of invoices) {
      const label = (inv.client.company || inv.client.name || '').trim();
      if (!label) continue;
      const key = `${label.toLowerCase()}|${(inv.client.email || '').trim().toLowerCase()}`;
      const amt = calculateInvoiceTotalsFor(inv).netPayable;
      const outstandingAmt = inv.status === 'paid' ? 0 : amt;
      const existing = map.get(key);
      if (existing) {
        existing.invoiceCount += 1;
        existing.totalBilled += amt;
        existing.outstanding += outstandingAmt;
        if ((inv.updatedAt || inv.issueDate) > existing.lastUsed) {
          existing.lastUsed = inv.updatedAt || inv.issueDate || '';
          existing.client = inv.client;
          existing.currency = inv.currency;
        }
      } else {
        map.set(key, {
          key,
          label,
          client: inv.client,
          currency: inv.currency,
          invoiceCount: 1,
          totalBilled: amt,
          outstanding: outstandingAmt,
          lastUsed: inv.updatedAt || inv.issueDate || '',
        });
      }
    }

    const q = query.trim().toLowerCase();
    return Array.from(map.values())
      .filter((c) => {
        if (!q) return true;
        return (
          c.label.toLowerCase().includes(q) ||
          c.client.name.toLowerCase().includes(q) ||
          c.client.email.toLowerCase().includes(q) ||
          c.client.phone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'billed') return b.totalBilled - a.totalBilled;
        if (sortBy === 'outstanding') return b.outstanding - a.outstanding;
        if (sortBy === 'name') return a.label.localeCompare(b.label);
        return b.lastUsed.localeCompare(a.lastUsed);
      });
  }, [invoices, query, sortBy]);

  return (
    <div className="space-y-5 view-enter">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search
            className="w-4 h-4 text-[#6F7A74] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search clients by name, email, or phone..."
            className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#141917] dark:text-[#F2F4F1] placeholder:text-[#65706A] focus:border-[#0F3D34] dark:focus:border-[#34D399]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenStatements && (
            <button
              type="button"
              onClick={() => onOpenStatements('all')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#111B18] border border-[#C9C4B4] dark:border-[#2B4038] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] rounded-md whitespace-nowrap cursor-pointer"
            >
              <FileBarChart2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Export Statement
            </button>
          )}
          <label htmlFor="clients-sort" className="text-xs text-[#5C6761] dark:text-[#9CA9A3] whitespace-nowrap">
            Sort by
          </label>
          <select
            id="clients-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="min-h-[38px] px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#0F3D34] dark:text-[#F2F4F1] focus:border-[#0F3D34] dark:focus:border-[#34D399]"
          >
            <option value="recent">Most Recent</option>
            <option value="billed">Total Billed</option>
            <option value="outstanding">Outstanding</option>
            <option value="name">Name (A-Z)</option>
          </select>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg overflow-hidden">
        {clients.length === 0 ? (
          <div className="px-6 py-16 text-center space-y-3">
            <p className="text-sm font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
              {query ? `No clients matched "${query}".` : 'No clients yet'}
            </p>
            <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3] max-w-sm mx-auto">
              Every brand or person you invoice is organized here automatically for one-click repeat billing.
            </p>
            {!query && (
              <button
                type="button"
                onClick={onCreateBlank}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                Create Invoice
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8F6F0] dark:bg-[#0D1613] border-b border-[#DDD9CC] dark:border-[#20302A] text-[#5C6761] dark:text-[#9CA9A3]">
                <tr>
                  <th className="py-3 px-5 font-medium">Client</th>
                  <th className="py-3 px-4 font-medium">Contact</th>
                  <th className="py-3 px-4 font-medium text-right">Invoices</th>
                  <th className="py-3 px-4 font-medium text-right">Total Billed</th>
                  <th className="py-3 px-4 font-medium text-right">Outstanding</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBE7DC] dark:divide-[#20302A]">
                {clients.map((entry) => (
                  <tr
                    key={entry.key}
                    className="hover:bg-[#F8F6F0]/80 dark:hover:bg-[#182621]/50 transition-colors"
                  >
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                        {entry.label}
                      </p>
                      {entry.client.company && entry.client.name && (
                        <p className="text-[11px] text-[#6F7A74] dark:text-[#72807A]">
                          {entry.client.name}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[#49544F] dark:text-[#9CA9A3] space-y-0.5">
                      {entry.client.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3 h-3 shrink-0 opacity-65" aria-hidden="true" />
                          <span className="truncate max-w-[200px]">{entry.client.email}</span>
                        </div>
                      )}
                      {entry.client.phone && (
                        <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                          <Phone className="w-3 h-3 shrink-0 opacity-65" aria-hidden="true" />
                          <span>{entry.client.phone}</span>
                        </div>
                      )}
                      {!entry.client.email && !entry.client.phone && (
                        <span className="text-[#6F7A74] dark:text-[#72807A]">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#49544F] dark:text-[#9CA9A3]">
                      {entry.invoiceCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
                      {formatCurrency(entry.totalBilled, entry.currency)}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono font-medium tabular-nums ${
                        entry.outstanding > 0
                          ? 'text-[#B48232] dark:text-[#D8A857]'
                          : 'text-[#6F7A74] dark:text-[#72807A]'
                      }`}
                    >
                      {entry.outstanding > 0
                        ? formatCurrency(entry.outstanding, entry.currency)
                        : 'Settled'}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {onOpenStatements && (
                          <button
                            type="button"
                            onClick={() => onOpenStatements(entry.key)}
                            className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#C9D3CE] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <FileBarChart2 className="w-3 h-3" aria-hidden="true" />
                            Statement
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onNewInvoiceForClient(entry.client, entry.currency)}
                          className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-[#C9C4B4] dark:border-[#2B4038] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#0F3D34] hover:text-[#F7F5EF] dark:hover:bg-[#34D399] dark:hover:text-[#06130F] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <FilePlus2 className="w-3 h-3" aria-hidden="true" />
                          New Invoice
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
