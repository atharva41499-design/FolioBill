import { jsPDF } from 'jspdf';
import type { CurrencyCode, InvoiceData } from '../types/invoice';
import { getInvoiceDaysDelta } from './automation';
import { calculateInvoiceTotalsFor, roundCurrency } from './invoiceMath';
import { getInvoicePaymentSummary } from './payments';

export interface StatementMonthOption {
  key: string; // 'YYYY-MM'
  label: string;
}

export interface StatementClientOption {
  key: string;
  label: string;
  email: string;
}

export interface StatementCurrencySummary {
  currency: CurrencyCode;
  generatedCount: number;
  generatedPaidCount: number;
  generatedPartialCount: number;
  generatedPendingCount: number;
  generatedOverdueCount: number;
  generatedDraftCount: number;
  totalBilled: number;
  totalTax: number;
  totalTds: number;
  generatedBalanceDue: number;
  paidInMonthCount: number;
  fullyPaidInMonthCount: number;
  totalCollectedInMonth: number;
}

export interface StatementClientRow {
  clientKey: string;
  clientLabel: string;
  clientEmail: string;
  currency: CurrencyCode;
  generatedCount: number;
  paidInMonthCount: number;
  partialCount: number;
  overdueCount: number;
  totalBilled: number;
  collectedInMonth: number;
  balanceDue: number;
}

export interface StatementInvoiceRow {
  invoiceId: string;
  invoiceNumber: string;
  clientKey: string;
  clientLabel: string;
  clientEmail: string;
  issueDate: string;
  dueDate: string;
  paidDate: string;
  statusLabel: 'paid' | 'partial' | 'overdue' | 'sent' | 'draft';
  currency: CurrencyCode;
  inGeneratedMonth: boolean;
  paidInSelectedMonth: boolean;
  billedAmount: number;
  taxAmount: number;
  tdsAmount: number;
  collectedInMonth: number;
  totalPaidToDate: number;
  balanceDue: number;
}

export interface MonthlyStatement {
  monthKey: string; // 'YYYY-MM' or 'all'
  monthLabel: string;
  clientKey: string; // 'all' or normalized client key
  clientLabel: string;
  currencyFilter: CurrencyCode | 'all';
  generatedAtIso: string;
  currencySummaries: StatementCurrencySummary[];
  totalsAcrossAll: {
    generatedCount: number;
    paidInMonthCount: number;
    fullyPaidInMonthCount: number;
    overdueCount: number;
    draftCount: number;
  };
  clientBreakdown: StatementClientRow[];
  rows: StatementInvoiceRow[];
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const ASCII_CURRENCY_PREFIX: Record<CurrencyCode, string> = {
  USD: 'USD ',
  EUR: 'EUR ',
  GBP: 'GBP ',
  INR: 'Rs. ',
  CAD: 'CA$ ',
  AUD: 'A$ ',
  SGD: 'S$ ',
};

export function formatMonthKeyLabel(monthKey: string): string {
  if (monthKey === 'all') return 'All Months';
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = parseInt(match[2], 10) - 1;
  const name = MONTH_NAMES[monthIdx];
  return name ? `${name} ${year}` : monthKey;
}

export function extractYearMonth(dateLike?: string): string | null {
  if (!dateLike || typeof dateLike !== 'string') return null;
  const match = /^(\d{4}-\d{2})/.exec(dateLike.trim());
  return match ? match[1] : null;
}

export function getInvoiceClientKey(invoice: InvoiceData): {
  key: string;
  label: string;
  email: string;
} {
  const label =
    (invoice.client.company || invoice.client.name || '').trim() ||
    'Untitled Client';
  const email = (invoice.client.email || '').trim();
  const key = `${label.toLowerCase()}|${email.toLowerCase()}`;
  return { key, label, email };
}

export function getAvailableStatementMonths(
  invoices: InvoiceData[]
): StatementMonthOption[] {
  const set = new Set<string>();
  const nowMonth = new Date().toISOString().slice(0, 7);
  set.add(nowMonth);

  for (const inv of invoices) {
    const issueMonth = extractYearMonth(inv.issueDate);
    if (issueMonth) set.add(issueMonth);
    const paidMonth = extractYearMonth(inv.paidAt);
    if (paidMonth) set.add(paidMonth);
    if (Array.isArray(inv.payments)) {
      for (const p of inv.payments) {
        const pm = extractYearMonth(p.paidAtDate || p.createdAtIso);
        if (pm) set.add(pm);
      }
    }
  }

  return Array.from(set)
    .sort((a, b) => b.localeCompare(a))
    .map((key) => ({ key, label: formatMonthKeyLabel(key) }));
}

export function getAvailableStatementClients(
  invoices: InvoiceData[]
): StatementClientOption[] {
  const map = new Map<string, StatementClientOption>();
  for (const inv of invoices) {
    const { key, label, email } = getInvoiceClientKey(inv);
    if (!map.has(key)) {
      map.set(key, { key, label, email });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
}

export function getAvailableStatementCurrencies(
  invoices: InvoiceData[]
): CurrencyCode[] {
  const set = new Set<CurrencyCode>();
  for (const inv of invoices) {
    set.add(inv.currency || 'USD');
  }
  return Array.from(set).sort();
}

export function formatAsciiCurrency(
  amount: number,
  currency: CurrencyCode
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
  const prefix = ASCII_CURRENCY_PREFIX[currency] || `${currency} `;
  return `${prefix}${formatted}`;
}

function resolveStatusLabel(
  inv: InvoiceData,
  isPartiallyPaid: boolean
): StatementInvoiceRow['statusLabel'] {
  if (inv.status === 'paid') return 'paid';
  if (isPartiallyPaid) return 'partial';
  const delta = getInvoiceDaysDelta(inv.dueDate);
  if (delta !== null && delta > 0) return 'overdue';
  if (inv.status === 'draft') return 'draft';
  return 'sent';
}

function getCollectedForMonth(
  inv: InvoiceData,
  monthKey: string,
  payableTarget: number
): { collected: number; latestPaidDate: string; hasPaymentInMonth: boolean } {
  const payments = Array.isArray(inv.payments) ? inv.payments : [];
  if (payments.length > 0) {
    let collected = 0;
    let latestPaidDate = '';
    let hasPaymentInMonth = false;
    for (const p of payments) {
      const dateStr = (p.paidAtDate || p.createdAtIso || '').slice(0, 10);
      const pMonth = extractYearMonth(dateStr);
      if (monthKey === 'all' || pMonth === monthKey) {
        const amt =
          typeof p.amount === 'number' && Number.isFinite(p.amount)
            ? Math.max(0, p.amount)
            : 0;
        if (amt > 0) {
          collected += amt;
          hasPaymentInMonth = true;
          if (dateStr > latestPaidDate) latestPaidDate = dateStr;
        }
      }
    }
    return {
      collected: roundCurrency(collected),
      latestPaidDate,
      hasPaymentInMonth,
    };
  }

  // Fallback when invoice was marked paid manually without individual PaymentRecord rows
  if (inv.status === 'paid') {
    const rawPaidDate = (inv.paidAt || inv.updatedAt || inv.issueDate || '').slice(
      0,
      10
    );
    const paidMonth = extractYearMonth(rawPaidDate);
    if (monthKey === 'all' || paidMonth === monthKey) {
      return {
        collected: roundCurrency(payableTarget),
        latestPaidDate: rawPaidDate,
        hasPaymentInMonth: true,
      };
    }
  }

  return { collected: 0, latestPaidDate: '', hasPaymentInMonth: false };
}

export function buildMonthlyStatement(
  invoices: InvoiceData[],
  options: {
    monthKey: string; // 'YYYY-MM' or 'all'
    clientKey?: string; // 'all' or specific client key
    currencyFilter?: CurrencyCode | 'all';
    nowIso?: string;
  }
): MonthlyStatement {
  const monthKey = options.monthKey || 'all';
  const clientKeyFilter = options.clientKey || 'all';
  const currencyFilter = options.currencyFilter || 'all';

  let clientLabel = 'All Clients';
  const rows: StatementInvoiceRow[] = [];
  const summaryMap = new Map<CurrencyCode, StatementCurrencySummary>();
  const clientMap = new Map<string, StatementClientRow>();

  const ensureSummary = (currency: CurrencyCode): StatementCurrencySummary => {
    let s = summaryMap.get(currency);
    if (!s) {
      s = {
        currency,
        generatedCount: 0,
        generatedPaidCount: 0,
        generatedPartialCount: 0,
        generatedPendingCount: 0,
        generatedOverdueCount: 0,
        generatedDraftCount: 0,
        totalBilled: 0,
        totalTax: 0,
        totalTds: 0,
        generatedBalanceDue: 0,
        paidInMonthCount: 0,
        fullyPaidInMonthCount: 0,
        totalCollectedInMonth: 0,
      };
      summaryMap.set(currency, s);
    }
    return s;
  };

  for (const inv of invoices) {
    const currency = (inv.currency || 'USD') as CurrencyCode;
    if (currencyFilter !== 'all' && currency !== currencyFilter) continue;

    const client = getInvoiceClientKey(inv);
    if (clientKeyFilter !== 'all' && client.key !== clientKeyFilter) continue;
    if (clientKeyFilter !== 'all') clientLabel = client.label;

    const totals = calculateInvoiceTotalsFor(inv);
    const paymentSummary = getInvoicePaymentSummary(inv);
    const issueMonth = extractYearMonth(inv.issueDate);
    const inGeneratedMonth = monthKey === 'all' || issueMonth === monthKey;

    const { collected, latestPaidDate, hasPaymentInMonth } =
      getCollectedForMonth(inv, monthKey, paymentSummary.payableTotal);

    const paidInSelectedMonth =
      hasPaymentInMonth || (inv.status === 'paid' && monthKey === 'all');

    if (!inGeneratedMonth && !paidInSelectedMonth) continue;

    const statusLabel = resolveStatusLabel(inv, paymentSummary.isPartiallyPaid);
    const billedAmount = paymentSummary.payableTotal;

    const row: StatementInvoiceRow = {
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber || 'DRAFT',
      clientKey: client.key,
      clientLabel: client.label,
      clientEmail: client.email,
      issueDate: inv.issueDate || '',
      dueDate: inv.dueDate || '',
      paidDate:
        latestPaidDate ||
        (inv.status === 'paid' ? (inv.paidAt || '').slice(0, 10) : ''),
      statusLabel,
      currency,
      inGeneratedMonth,
      paidInSelectedMonth,
      billedAmount: roundCurrency(billedAmount),
      taxAmount: roundCurrency(totals.taxAmount),
      tdsAmount: roundCurrency(totals.tdsAmount),
      collectedInMonth: roundCurrency(collected),
      totalPaidToDate: roundCurrency(paymentSummary.amountPaid),
      balanceDue: roundCurrency(paymentSummary.balanceDue),
    };
    rows.push(row);

    const summary = ensureSummary(currency);
    if (inGeneratedMonth) {
      summary.generatedCount += 1;
      summary.totalBilled = roundCurrency(summary.totalBilled + row.billedAmount);
      summary.totalTax = roundCurrency(summary.totalTax + row.taxAmount);
      summary.totalTds = roundCurrency(summary.totalTds + row.tdsAmount);
      summary.generatedBalanceDue = roundCurrency(
        summary.generatedBalanceDue + row.balanceDue
      );
      if (statusLabel === 'paid') summary.generatedPaidCount += 1;
      else if (statusLabel === 'partial') summary.generatedPartialCount += 1;
      else if (statusLabel === 'overdue') summary.generatedOverdueCount += 1;
      else if (statusLabel === 'draft') summary.generatedDraftCount += 1;
      else summary.generatedPendingCount += 1;
    }

    if (paidInSelectedMonth) {
      summary.paidInMonthCount += 1;
      if (inv.status === 'paid' || paymentSummary.isFullyPaidByRecords) {
        summary.fullyPaidInMonthCount += 1;
      }
      summary.totalCollectedInMonth = roundCurrency(
        summary.totalCollectedInMonth + row.collectedInMonth
      );
    }

    const clientBucketKey = `${client.key}|${currency}`;
    let cb = clientMap.get(clientBucketKey);
    if (!cb) {
      cb = {
        clientKey: client.key,
        clientLabel: client.label,
        clientEmail: client.email,
        currency,
        generatedCount: 0,
        paidInMonthCount: 0,
        partialCount: 0,
        overdueCount: 0,
        totalBilled: 0,
        collectedInMonth: 0,
        balanceDue: 0,
      };
      clientMap.set(clientBucketKey, cb);
    }
    if (inGeneratedMonth) {
      cb.generatedCount += 1;
      cb.totalBilled = roundCurrency(cb.totalBilled + row.billedAmount);
      cb.balanceDue = roundCurrency(cb.balanceDue + row.balanceDue);
      if (statusLabel === 'partial') cb.partialCount += 1;
      if (statusLabel === 'overdue') cb.overdueCount += 1;
    }
    if (paidInSelectedMonth) {
      cb.paidInMonthCount += 1;
      cb.collectedInMonth = roundCurrency(
        cb.collectedInMonth + row.collectedInMonth
      );
    }
  }

  rows.sort((a, b) => (b.issueDate || b.paidDate).localeCompare(a.issueDate || a.paidDate));

  const currencySummaries = Array.from(summaryMap.values()).sort(
    (a, b) => b.generatedCount + b.paidInMonthCount - (a.generatedCount + a.paidInMonthCount)
  );

  const clientBreakdown = Array.from(clientMap.values()).sort(
    (a, b) => b.totalBilled + b.collectedInMonth - (a.totalBilled + a.collectedInMonth)
  );

  const totalsAcrossAll = currencySummaries.reduce(
    (acc, s) => ({
      generatedCount: acc.generatedCount + s.generatedCount,
      paidInMonthCount: acc.paidInMonthCount + s.paidInMonthCount,
      fullyPaidInMonthCount: acc.fullyPaidInMonthCount + s.fullyPaidInMonthCount,
      overdueCount: acc.overdueCount + s.generatedOverdueCount,
      draftCount: acc.draftCount + s.generatedDraftCount,
    }),
    {
      generatedCount: 0,
      paidInMonthCount: 0,
      fullyPaidInMonthCount: 0,
      overdueCount: 0,
      draftCount: 0,
    }
  );

  return {
    monthKey,
    monthLabel: formatMonthKeyLabel(monthKey),
    clientKey: clientKeyFilter,
    clientLabel,
    currencyFilter,
    generatedAtIso: options.nowIso || new Date().toISOString(),
    currencySummaries,
    totalsAcrossAll,
    clientBreakdown,
    rows,
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildStatementCsv(statement: MonthlyStatement): string {
  const lines: string[] = [];

  lines.push(['Statement Period', statement.monthLabel].map(escapeCsvCell).join(','));
  lines.push(['Client Filter', statement.clientLabel].map(escapeCsvCell).join(','));
  lines.push(
    ['Generated On', statement.generatedAtIso.slice(0, 10)].map(escapeCsvCell).join(',')
  );
  lines.push('');

  lines.push('MONTHLY SUMMARY BY CURRENCY');
  lines.push(
    [
      'Currency',
      'Invoices Generated',
      'Generated & Paid',
      'Generated & Partial',
      'Generated & Pending',
      'Generated & Overdue',
      'Drafts',
      'Total Billed',
      'Total Tax',
      'Total TDS',
      'Invoices Paid In Period',
      'Fully Settled In Period',
      'Total Collected In Period',
      'Balance Due (Generated)',
    ].join(',')
  );
  for (const s of statement.currencySummaries) {
    lines.push(
      [
        s.currency,
        s.generatedCount,
        s.generatedPaidCount,
        s.generatedPartialCount,
        s.generatedPendingCount,
        s.generatedOverdueCount,
        s.generatedDraftCount,
        s.totalBilled.toFixed(2),
        s.totalTax.toFixed(2),
        s.totalTds.toFixed(2),
        s.paidInMonthCount,
        s.fullyPaidInMonthCount,
        s.totalCollectedInMonth.toFixed(2),
        s.generatedBalanceDue.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  lines.push('');

  lines.push('CLIENT BREAKDOWN');
  lines.push(
    [
      'Client',
      'Email',
      'Currency',
      'Generated',
      'Paid In Period',
      'Partial',
      'Overdue',
      'Total Billed',
      'Collected In Period',
      'Balance Due',
    ].join(',')
  );
  for (const c of statement.clientBreakdown) {
    lines.push(
      [
        c.clientLabel,
        c.clientEmail,
        c.currency,
        c.generatedCount,
        c.paidInMonthCount,
        c.partialCount,
        c.overdueCount,
        c.totalBilled.toFixed(2),
        c.collectedInMonth.toFixed(2),
        c.balanceDue.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  lines.push('');

  lines.push('INVOICE LEDGER');
  lines.push(
    [
      'Invoice #',
      'Client',
      'Client Email',
      'Issue Date',
      'Due Date',
      'Paid Date',
      'Status',
      'Currency',
      'Generated In Period',
      'Paid In Period',
      'Billed Amount',
      'Tax',
      'TDS',
      'Collected In Period',
      'Total Paid To Date',
      'Balance Due',
    ].join(',')
  );
  for (const r of statement.rows) {
    lines.push(
      [
        r.invoiceNumber,
        r.clientLabel,
        r.clientEmail,
        r.issueDate,
        r.dueDate,
        r.paidDate,
        r.statusLabel,
        r.currency,
        r.inGeneratedMonth ? 'Yes' : 'No',
        r.paidInSelectedMonth ? 'Yes' : 'No',
        r.billedAmount.toFixed(2),
        r.taxAmount.toFixed(2),
        r.tdsAmount.toFixed(2),
        r.collectedInMonth.toFixed(2),
        r.totalPaidToDate.toFixed(2),
        r.balanceDue.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\r\n');
}

export function buildStatementFilename(
  statement: MonthlyStatement,
  ext: 'csv' | 'pdf'
): string {
  const periodSlug = statement.monthKey === 'all' ? 'all-months' : statement.monthKey;
  const clientSlug =
    statement.clientKey === 'all'
      ? ''
      : `-${statement.clientLabel
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 28)}`;
  return `settled-statement-${periodSlug}${clientSlug}.${ext}`;
}

export function buildStatementPdfBlob(
  statement: MonthlyStatement,
  businessName?: string
): { blob: Blob; filename: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const margin = 14;
  const contentW = pageW - margin * 2;
  let y = 16;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 16) {
      doc.addPage();
      y = 16;
    }
  };

  // Header Band
  doc.setFillColor(15, 61, 52);
  doc.rect(0, 0, pageW, 30, 'F');
  doc.setTextColor(247, 245, 239);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('settled.', margin, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(216, 168, 87);
  doc.text('MONTHLY INVOICE STATEMENT', margin, 21);

  doc.setTextColor(247, 245, 239);
  doc.setFontSize(9);
  doc.text(
    `Period: ${statement.monthLabel}`,
    pageW - margin,
    13,
    { align: 'right' }
  );
  doc.text(
    `Client: ${statement.clientLabel.slice(0, 36)}`,
    pageW - margin,
    19,
    { align: 'right' }
  );
  if (businessName?.trim()) {
    doc.setTextColor(198, 212, 207);
    doc.text(businessName.trim().slice(0, 42), pageW - margin, 25, {
      align: 'right',
    });
  }

  y = 39;

  // Summary Section per currency
  doc.setTextColor(15, 61, 52);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Summary', margin, y);
  y += 5;

  if (statement.currencySummaries.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(92, 103, 97);
    doc.text('No invoice or payment activity recorded for this selection.', margin, y + 4);
    y += 14;
  } else {
    for (const s of statement.currencySummaries) {
      ensureSpace(26);
      doc.setFillColor(247, 245, 239);
      doc.setDrawColor(221, 217, 204);
      doc.roundedRect(margin, y, contentW, 22, 2, 2, 'FD');

      const colW = contentW / 4;
      const metrics = [
        {
          label: `GENERATED (${s.currency})`,
          value: String(s.generatedCount),
          sub: `${s.generatedPaidCount} paid, ${s.generatedOverdueCount} overdue`,
        },
        {
          label: 'PAID IN PERIOD',
          value: String(s.paidInMonthCount),
          sub: `${s.fullyPaidInMonthCount} fully settled`,
        },
        {
          label: 'TOTAL BILLED',
          value: formatAsciiCurrency(s.totalBilled, s.currency),
          sub: s.totalTax > 0 ? `Tax ${formatAsciiCurrency(s.totalTax, s.currency)}` : 'Incl. adjustments',
        },
        {
          label: 'COLLECTED',
          value: formatAsciiCurrency(s.totalCollectedInMonth, s.currency),
          sub: `Due ${formatAsciiCurrency(s.generatedBalanceDue, s.currency)}`,
        },
      ];

      metrics.forEach((m, idx) => {
        const x = margin + 4 + idx * colW;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(92, 103, 97);
        doc.text(m.label, x, y + 5.5);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(15, 61, 52);
        doc.text(m.value, x, y + 12.2);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(102, 112, 106);
        doc.text(m.sub, x, y + 17.5);
      });

      y += 26;
    }
  }

  // Client Breakdown Table
  if (statement.clientBreakdown.length > 0) {
    y += 4;
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 61, 52);
    doc.text('Client Breakdown', margin, y);
    y += 5;

    doc.setFillColor(235, 231, 220);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(46, 56, 52);
    doc.text('Client', margin + 2, y + 4.8);
    doc.text('Gen.', margin + 74, y + 4.8, { align: 'right' });
    doc.text('Paid', margin + 90, y + 4.8, { align: 'right' });
    doc.text('Billed', margin + 122, y + 4.8, { align: 'right' });
    doc.text('Collected', margin + 152, y + 4.8, { align: 'right' });
    doc.text('Balance Due', margin + contentW - 2, y + 4.8, { align: 'right' });
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    for (const c of statement.clientBreakdown) {
      ensureSpace(7.5);
      doc.setDrawColor(235, 231, 220);
      doc.line(margin, y + 6.5, margin + contentW, y + 6.5);
      doc.setTextColor(20, 25, 23);
      doc.text(c.clientLabel.slice(0, 34), margin + 2, y + 4.6);
      doc.text(String(c.generatedCount), margin + 74, y + 4.6, { align: 'right' });
      doc.text(String(c.paidInMonthCount), margin + 90, y + 4.6, { align: 'right' });
      doc.text(formatAsciiCurrency(c.totalBilled, c.currency), margin + 122, y + 4.6, {
        align: 'right',
      });
      doc.text(
        formatAsciiCurrency(c.collectedInMonth, c.currency),
        margin + 152,
        y + 4.6,
        { align: 'right' }
      );
      doc.text(
        formatAsciiCurrency(c.balanceDue, c.currency),
        margin + contentW - 2,
        y + 4.6,
        { align: 'right' }
      );
      y += 6.8;
    }
  }

  // Invoice Ledger Table
  if (statement.rows.length > 0) {
    y += 7;
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 61, 52);
    doc.text('Invoice Activity Ledger', margin, y);
    y += 5;

    doc.setFillColor(235, 231, 220);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(46, 56, 52);
    doc.text('Invoice #', margin + 2, y + 4.8);
    doc.text('Client', margin + 27, y + 4.8);
    doc.text('Issued', margin + 72, y + 4.8);
    doc.text('Status', margin + 94, y + 4.8);
    doc.text('Billed', margin + 124, y + 4.8, { align: 'right' });
    doc.text('Collected', margin + 153, y + 4.8, { align: 'right' });
    doc.text('Balance', margin + contentW - 2, y + 4.8, { align: 'right' });
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    for (const r of statement.rows) {
      ensureSpace(7.5);
      doc.setDrawColor(235, 231, 220);
      doc.line(margin, y + 6.5, margin + contentW, y + 6.5);
      doc.setTextColor(20, 25, 23);
      doc.text(r.invoiceNumber.slice(0, 14), margin + 2, y + 4.6);
      doc.text(r.clientLabel.slice(0, 22), margin + 27, y + 4.6);
      doc.text(r.issueDate || '-', margin + 72, y + 4.6);
      doc.text(r.statusLabel.toUpperCase(), margin + 94, y + 4.6);
      doc.text(formatAsciiCurrency(r.billedAmount, r.currency), margin + 124, y + 4.6, {
        align: 'right',
      });
      doc.text(
        formatAsciiCurrency(r.collectedInMonth, r.currency),
        margin + 153,
        y + 4.6,
        { align: 'right' }
      );
      doc.text(
        formatAsciiCurrency(r.balanceDue, r.currency),
        margin + contentW - 2,
        y + 4.6,
        { align: 'right' }
      );
      y += 6.8;
    }
  }

  // Footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 130, 125);
    doc.text(
      `Generated on ${statement.generatedAtIso.slice(0, 10)} via settled.`,
      margin,
      pageH - 8
    );
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 8, {
      align: 'right',
    });
  }

  const blob = doc.output('blob');
  const filename = buildStatementFilename(statement, 'pdf');
  return { blob, filename };
}
