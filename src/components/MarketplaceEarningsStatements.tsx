import { useEffect, useState } from 'react';
import { Download, FileText, Printer, X } from 'lucide-react';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';
import {
  fetchMyMarketplaceEarningsReceipt,
  fetchMyMarketplaceEarningsStatement
} from '../lib/freelancerMarketplaceService';
import type {
  MarketplaceEarningsLedgerEntry,
  MarketplaceEarningsReceipt,
  MarketplaceEarningsStatementSummary
} from '../lib/freelancerMarketplaceService';

type StatementPeriod = { from: string; to: string };
type EarningsStatement = {
  summary: MarketplaceEarningsStatementSummary[];
  entries: MarketplaceEarningsLedgerEntry[];
};
type TimestampRangeResult =
  | { ok: true; from: string; to: string }
  | { ok: false; error: string };

const eventLabels: Record<MarketplaceEarningsLedgerEntry['event_type'], string> = {
  sale_pending: 'Sale pending',
  pending_release: 'Pending balance adjustment',
  dispute_hold: 'Dispute reserve',
  cancellation_hold: 'Cancellation reserve',
  reserve_release: 'Reserve released',
  sale_cleared: 'Earnings cleared',
  refund_deduction: 'Refund deduction'
};

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function currentStatementPeriod(): StatementPeriod {
  const today = new Date();
  return {
    from: toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1)),
    to: toDateInputValue(today)
  };
}

function buildTimestampRange(period: StatementPeriod): TimestampRangeResult {
  const [fromYear, fromMonth, fromDay] = period.from.split('-').map(Number);
  const [toYear, toMonth, toDay] = period.to.split('-').map(Number);
  const fromDate = new Date(fromYear, fromMonth - 1, fromDay);
  const toDate = new Date(toYear, toMonth - 1, toDay);

  if (
    !period.from ||
    !period.to ||
    toDateInputValue(fromDate) !== period.from ||
    toDateInputValue(toDate) !== period.to
  ) {
    return { ok: false, error: 'Choose a valid start and end date.' };
  }

  const selectedDays = (
    Date.UTC(toYear, toMonth - 1, toDay) - Date.UTC(fromYear, fromMonth - 1, fromDay)
  ) / 86_400_000 + 1;
  if (selectedDays < 1) return { ok: false, error: 'The end date must be on or after the start date.' };
  if (selectedDays > 366) return { ok: false, error: 'A statement can cover up to 366 days.' };

  const endExclusive = new Date(toDate);
  endExclusive.setDate(endExclusive.getDate() + 1);
  return {
    ok: true,
    from: fromDate.toISOString(),
    to: endExclusive.toISOString()
  };
}

function csvCell(value: string | number | null, protectFormula = false) {
  let text = String(value ?? '');
  if (protectFormula && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadStatementCsv(statement: EarningsStatement, period: StatementPeriod) {
  const rows: Array<Array<string | number | null>> = [
    ['Trainluna marketplace earnings statement'],
    ['From', period.from],
    ['To', period.to],
    [],
    [
      'Currency',
      'Opening pending',
      'Opening cleared',
      'Opening reserved',
      'Period pending movement',
      'Period cleared movement',
      'Period reserved movement',
      'Closing pending',
      'Closing cleared',
      'Closing reserved',
      'Gross sales',
      'Platform fees',
      'Refund deductions'
    ],
    ...statement.summary.map(row => [
      row.currency,
      row.opening_pending,
      row.opening_cleared,
      row.opening_reserved,
      row.period_pending_movement,
      row.period_cleared_movement,
      row.period_reserved_movement,
      row.closing_pending,
      row.closing_cleared,
      row.closing_reserved,
      row.period_gross_sales,
      row.period_platform_fees,
      row.period_refund_deductions
    ]),
    [],
    ['Date', 'Order ID', 'Service', 'Event', 'Balance bucket', 'Amount', 'Currency', 'Gross sale', 'Platform fee'],
    ...statement.entries.map(entry => [
      entry.created_at,
      entry.order_id,
      entry.service_title,
      eventLabels[entry.event_type],
      entry.balance_bucket,
      entry.amount,
      entry.currency,
      entry.gross_amount,
      entry.platform_fee_amount
    ])
  ];

  const csv = rows
    .map(row => row.map(value => csvCell(value, typeof value === 'string')).join(','))
    .join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `trainluna-earnings-${period.from}-to-${period.to}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function formatReceiptDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : 'Not completed';
}

export default function MarketplaceEarningsStatements() {
  const [period, setPeriod] = useState<StatementPeriod>(currentStatementPeriod);
  const [statement, setStatement] = useState<EarningsStatement | null>(null);
  const [statementLoading, setStatementLoading] = useState(true);
  const [statementError, setStatementError] = useState('');
  const [receipt, setReceipt] = useState<MarketplaceEarningsReceipt | null>(null);
  const [receiptLoadingOrderId, setReceiptLoadingOrderId] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState('');

  useEffect(() => {
    let active = true;
    const range = buildTimestampRange(period);
    if (!range.ok) {
      setStatement(null);
      setStatementError(range.error);
      setStatementLoading(false);
      return () => {
        active = false;
      };
    }

    setStatementLoading(true);
    setStatementError('');
    fetchMyMarketplaceEarningsStatement(range.from, range.to).then(result => {
      if (active) setStatement(result);
    }).catch(error => {
      console.error('Marketplace earnings statement could not be loaded:', error);
      if (active) {
        setStatement(null);
        setStatementError('The earnings statement could not be loaded. Please try again later.');
      }
    }).finally(() => {
      if (active) setStatementLoading(false);
    });

    return () => {
      active = false;
    };
  }, [period]);

  async function openReceipt(orderId: string) {
    setReceiptError('');
    setReceiptLoadingOrderId(orderId);
    try {
      const result = await fetchMyMarketplaceEarningsReceipt(orderId);
      if (!result) throw new Error('No seller receipt exists for this order.');
      setReceipt(result);
    } catch (error) {
      console.error('Marketplace earnings receipt could not be loaded:', error);
      setReceiptError('The receipt could not be loaded. Please try again later.');
    } finally {
      setReceiptLoadingOrderId(null);
    }
  }

  return <section className="mt-5 border-t border-slate-100 pt-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h3 className="text-sm font-bold text-slate-900">Statements and receipts</h3>
        <p className="mt-1 text-xs text-slate-500">Choose up to 366 days. Statements include opening and closing balances and all ledger activity in the period.</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs font-medium text-slate-600">
          From
          <input
            type="date"
            value={period.from}
            max={period.to}
            onChange={event => setPeriod(current => ({ ...current, from: event.target.value }))}
            className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-slate-600">
          To
          <input
            type="date"
            value={period.to}
            min={period.from}
            max={toDateInputValue(new Date())}
            onChange={event => setPeriod(current => ({ ...current, to: event.target.value }))}
            className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
          />
        </label>
        <button
          type="button"
          onClick={() => statement && downloadStatementCsv(statement, period)}
          disabled={!statement || statementLoading || Boolean(statementError)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Download CSV
        </button>
      </div>
    </div>

    {statementLoading ? <p className="mt-4 text-sm text-slate-500" role="status">Loading statement...</p>
      : statementError ? <p className="mt-4 text-sm text-red-700" role="alert">{statementError}</p>
        : statement && statement.summary.length === 0 ? <p className="mt-4 text-sm text-slate-500">No earnings activity in this period.</p>
          : statement && <>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {statement.summary.map(row => <article key={row.currency} className="rounded-xl border border-slate-200 p-4">
                <h4 className="text-sm font-bold text-slate-900">{row.currency} statement</h4>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div><dt className="text-slate-500">Opening pending</dt><dd className="mt-1 font-bold text-slate-800">{formatMarketplacePrice(Number(row.opening_pending), row.currency)}</dd></div>
                  <div><dt className="text-slate-500">Opening cleared</dt><dd className="mt-1 font-bold text-slate-800">{formatMarketplacePrice(Number(row.opening_cleared), row.currency)}</dd></div>
                  <div><dt className="text-slate-500">Period gross sales</dt><dd className="mt-1 font-bold text-slate-800">{formatMarketplacePrice(Number(row.period_gross_sales), row.currency)}</dd></div>
                  <div><dt className="text-slate-500">Platform fees</dt><dd className="mt-1 font-bold text-slate-800">{formatMarketplacePrice(Number(row.period_platform_fees), row.currency)}</dd></div>
                  <div><dt className="text-slate-500">Refund deductions</dt><dd className="mt-1 font-bold text-slate-800">{formatMarketplacePrice(Number(row.period_refund_deductions), row.currency)}</dd></div>
                  <div><dt className="text-slate-500">Closing pending</dt><dd className="mt-1 font-bold text-slate-800">{formatMarketplacePrice(Number(row.closing_pending), row.currency)}</dd></div>
                  <div><dt className="text-slate-500">Closing cleared</dt><dd className="mt-1 font-bold text-emerald-800">{formatMarketplacePrice(Number(row.closing_cleared), row.currency)}</dd></div>
                  <div><dt className="text-slate-500">Closing reserved</dt><dd className="mt-1 font-bold text-amber-800">{formatMarketplacePrice(Number(row.closing_reserved), row.currency)}</dd></div>
                </dl>
              </article>)}
            </div>

            <div className="mt-5">
              <h4 className="text-sm font-bold text-slate-900">Statement activity</h4>
              {statement.entries.length === 0 ? <p className="mt-2 text-sm text-slate-500">No ledger entries in this period.</p>
                : <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {statement.entries.map(entry => <div key={entry.id} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">{eventLabels[entry.event_type]} <span className="font-normal text-slate-500">· {entry.balance_bucket}</span></p>
                      <p className="truncate text-xs text-slate-500">{entry.service_title} · {new Date(entry.created_at).toLocaleString()}</p>
                      {entry.gross_amount !== null && <p className="mt-1 text-xs text-slate-500">
                        Gross {formatMarketplacePrice(Number(entry.gross_amount), entry.currency)}
                        {' · '}Fee {formatMarketplacePrice(Number(entry.platform_fee_amount || 0), entry.currency)}
                      </p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-bold text-slate-900">{formatMarketplacePrice(Number(entry.amount), entry.currency)}</span>
                      {entry.event_type === 'sale_pending' && <button
                        type="button"
                        onClick={() => void openReceipt(entry.order_id)}
                        disabled={receiptLoadingOrderId === entry.order_id}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {receiptLoadingOrderId === entry.order_id ? 'Loading...' : 'Receipt'}
                      </button>}
                    </div>
                  </div>)}
                </div>}
            </div>
          </>}

    {receiptError && <p className="mt-3 text-sm text-red-700" role="alert">{receiptError}</p>}

    {receipt && <div className="marketplace-receipt-print-root fixed inset-0 z-[100] overflow-y-auto bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="marketplace-receipt-title" className="marketplace-receipt-print-card mx-auto max-w-xl rounded-2xl bg-white p-5 shadow-xl">
        <div className="marketplace-receipt-actions mb-4 flex justify-end gap-2">
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-800">
            <Printer className="h-4 w-4" /> Print or save PDF
          </button>
          <button type="button" onClick={() => setReceipt(null)} aria-label="Close receipt" className="rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-50">
            <X className="h-4 w-4" />
          </button>
        </div>
        <article className="space-y-4 text-slate-900">
          <header className="border-b border-slate-200 pb-4">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Trainluna</p>
            <h2 id="marketplace-receipt-title" className="mt-1 text-xl font-black">Seller earnings receipt</h2>
            <p className="mt-1 text-sm text-slate-600">{receipt.service_title}</p>
          </header>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-slate-500">Order</dt><dd className="mt-1 break-all font-mono text-xs font-semibold">{receipt.order_id}</dd></div>
            <div><dt className="text-xs text-slate-500">Status</dt><dd className="mt-1 font-semibold capitalize">{receipt.order_status.replaceAll('_', ' ')}</dd></div>
            <div><dt className="text-xs text-slate-500">Paid</dt><dd className="mt-1 font-semibold">{formatReceiptDate(receipt.paid_at)}</dd></div>
            <div><dt className="text-xs text-slate-500">Completed</dt><dd className="mt-1 font-semibold">{formatReceiptDate(receipt.completed_at)}</dd></div>
          </dl>
          <dl className="space-y-2 border-y border-slate-200 py-4 text-sm">
            <div className="flex justify-between gap-3"><dt>Gross sale</dt><dd className="font-semibold">{formatMarketplacePrice(Number(receipt.gross_amount), receipt.currency)}</dd></div>
            <div className="flex justify-between gap-3"><dt>Platform fee</dt><dd className="font-semibold">-{formatMarketplacePrice(Number(receipt.platform_fee_amount), receipt.currency)}</dd></div>
            <div className="flex justify-between gap-3"><dt>Refund deductions</dt><dd className="font-semibold">-{formatMarketplacePrice(Number(receipt.refund_deductions), receipt.currency)}</dd></div>
            <div className="flex justify-between gap-3 border-t border-slate-100 pt-2"><dt>Seller net earnings</dt><dd className="font-black">{formatMarketplacePrice(Number(receipt.seller_net_amount - receipt.refund_deductions), receipt.currency)}</dd></div>
          </dl>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg bg-slate-50 p-2"><p className="text-slate-500">Pending</p><p className="mt-1 font-bold">{formatMarketplacePrice(Number(receipt.pending_balance), receipt.currency)}</p></div>
            <div className="rounded-lg bg-emerald-50 p-2"><p className="text-slate-500">Cleared</p><p className="mt-1 font-bold">{formatMarketplacePrice(Number(receipt.cleared_balance), receipt.currency)}</p></div>
            <div className="rounded-lg bg-amber-50 p-2"><p className="text-slate-500">Reserved</p><p className="mt-1 font-bold">{formatMarketplacePrice(Number(receipt.reserved_balance), receipt.currency)}</p></div>
          </div>
          <p className="text-xs text-slate-500">This receipt records marketplace earnings activity; it is not a payout confirmation.</p>
        </article>
      </div>
    </div>}
  </section>;
}
