import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Clock3, DollarSign, ShoppingBag, TrendingUp } from 'lucide-react';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';
import {
  fetchMyMarketplaceEarningsLedger,
  fetchMyMarketplaceEarningsSummary
} from '../lib/freelancerMarketplaceService';
import MarketplaceEarningsStatements from './MarketplaceEarningsStatements';
import MarketplacePersonalAnalytics from './MarketplacePersonalAnalytics';
import MarketplaceSubscriptions from './MarketplaceSubscriptions';
import type {
  MarketplaceEarningsLedgerEntry,
  MarketplaceEarningsSummary,
  ServiceOrderRequest
} from '../lib/freelancerMarketplaceService';

type Props = { orders: ServiceOrderRequest[]; isSeller: boolean; onOpenOrders: () => void };

const activeStatuses = new Set(['paid', 'accepted', 'in_progress', 'delivered', 'revision_requested']);
const settledStatuses = new Set(['paid', 'accepted', 'in_progress', 'delivered', 'revision_requested', 'completed']);
const earningsEventLabels: Record<MarketplaceEarningsLedgerEntry['event_type'], string> = {
  sale_pending: 'Sale pending',
  pending_release: 'Pending balance adjustment',
  dispute_hold: 'Dispute reserve',
  cancellation_hold: 'Cancellation reserve',
  reserve_release: 'Reserve released',
  sale_cleared: 'Earnings cleared',
  refund_deduction: 'Refund deduction'
};

export default function MarketplaceDashboard({ orders, isSeller, onOpenOrders }: Props) {
  const [earnings, setEarnings] = useState<MarketplaceEarningsSummary[]>([]);
  const [earningsLedger, setEarningsLedger] = useState<MarketplaceEarningsLedgerEntry[]>([]);
  const [earningsLoading, setEarningsLoading] = useState(isSeller);
  const [earningsError, setEarningsError] = useState('');

  useEffect(() => {
    if (!isSeller) return;
    let active = true;
    setEarningsLoading(true);
    setEarningsError('');

    Promise.all([
      fetchMyMarketplaceEarningsSummary(),
      fetchMyMarketplaceEarningsLedger()
    ]).then(([summaryRows, ledgerRows]) => {
      if (!active) return;
      setEarnings(summaryRows);
      setEarningsLedger(ledgerRows);
    }).catch(error => {
      console.error('Marketplace earnings could not be loaded:', error);
      if (active) setEarningsError('Marketplace earnings could not be loaded. Please try again later.');
    }).finally(() => {
      if (active) setEarningsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [isSeller]);

  const summary = useMemo(() => {
    const mine = orders.filter(order => isSeller ? order.viewer_role === 'seller' : order.viewer_role === 'buyer');
    const active = mine.filter(order => activeStatuses.has(order.status));
    const awaitingPayment = mine.filter(order => order.status === 'awaiting_payment');
    const settled = mine.filter(order => settledStatuses.has(order.status));
    const totalsByCurrency = Object.entries(settled.reduce<Record<string, number>>((totals, order) => {
      const currency = order.currency || 'KES';
      const amount = isSeller
        ? Number(order.seller_net_amount ?? order.price_amount * order.quantity)
        : Number(order.subtotal_amount ?? order.price_amount * order.quantity);
      totals[currency] = (totals[currency] || 0) + amount;
      return totals;
    }, {}));
    const byStatus = mine.reduce<Record<string, number>>((counts, order) => ({ ...counts, [order.status]: (counts[order.status] || 0) + 1 }), {});
    return { mine, active, awaitingPayment, totalsByCurrency, byStatus };
  }, [isSeller, orders]);

  return <section className="space-y-5">
    <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Marketplace dashboard</p><h1 className="mt-1 text-2xl font-black text-slate-950">{isSeller ? 'Your freelance business' : 'Your marketplace activity'}</h1><p className="mt-1 text-sm text-slate-600">A quick view of your orders, money, and next actions.</p></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><ShoppingBag className="h-4 w-4 text-emerald-700" /> Active orders</div><p className="mt-2 text-2xl font-black text-slate-950">{summary.active.length}</p></div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><Clock3 className="h-4 w-4 text-amber-600" /> Awaiting payment</div><p className="mt-2 text-2xl font-black text-slate-950">{summary.awaitingPayment.length}</p></div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><DollarSign className="h-4 w-4 text-indigo-600" /> {isSeller ? 'Net order value' : 'Marketplace spend'}</div><div className="mt-2 space-y-0.5">{summary.totalsByCurrency.length === 0 ? <p className="text-2xl font-black text-slate-950">{formatMarketplacePrice(0, 'KES')}</p> : summary.totalsByCurrency.map(([currency, amount]) => <p key={currency} className="text-lg font-black text-slate-950">{formatMarketplacePrice(amount, currency)}</p>)}</div></div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><TrendingUp className="h-4 w-4 text-sky-600" /> Completed</div><p className="mt-2 text-2xl font-black text-slate-950">{summary.byStatus.completed || 0}</p></div>
    </div>
    <MarketplacePersonalAnalytics isSeller={isSeller} />
    {!isSeller && <MarketplaceSubscriptions onOpenOrders={onOpenOrders} />}
    {isSeller && <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="font-bold text-slate-900">Earnings and balances</h2>
        <p className="mt-1 text-xs text-slate-500">Each balance stays in the currency used for its order. Pending earnings clear when an order is completed; disputed or cancelled funds are reserved.</p>
      </div>
      <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900" role="status">
        Marketplace withdrawals are not enabled yet. Earnings are separate from existing tester/project payouts.
      </p>
      {earningsLoading ? <p className="mt-4 text-sm text-slate-500">Loading earnings...</p>
        : earningsError ? <p className="mt-4 text-sm text-red-700" role="alert">{earningsError}</p>
          : earnings.length === 0 ? <p className="mt-4 text-sm text-slate-500">No paid marketplace orders have generated earnings yet.</p>
            : <div className="mt-4 grid gap-3 md:grid-cols-2">{earnings.map(balance => <article key={balance.currency} className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-slate-900">{balance.currency} earnings</h3>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                <div><dt className="text-xs text-slate-500">Pending</dt><dd className="mt-1 text-sm font-bold text-slate-900">{formatMarketplacePrice(Number(balance.pending_balance), balance.currency)}</dd></div>
                <div><dt className="text-xs text-slate-500">Cleared</dt><dd className="mt-1 text-sm font-bold text-emerald-800">{formatMarketplacePrice(Number(balance.cleared_balance), balance.currency)}</dd></div>
                <div><dt className="text-xs text-slate-500">Reserved</dt><dd className="mt-1 text-sm font-bold text-amber-800">{formatMarketplacePrice(Number(balance.reserved_balance), balance.currency)}</dd></div>
                <div><dt className="text-xs text-slate-500">Refund deductions</dt><dd className="mt-1 text-sm font-bold text-slate-900">{formatMarketplacePrice(Number(balance.refund_deductions), balance.currency)}</dd></div>
              </dl>
              <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                Lifetime gross sales {formatMarketplacePrice(Number(balance.lifetime_sales), balance.currency)}
                {' · '}Platform fees assessed {formatMarketplacePrice(Number(balance.platform_fee_total), balance.currency)}
              </p>
            </article>)}</div>}
      {!earningsLoading && !earningsError && earningsLedger.length > 0 && <div className="mt-5 border-t border-slate-100 pt-4">
        <h3 className="text-sm font-bold text-slate-900">Recent earnings activity</h3>
        <div className="mt-3 space-y-2">{earningsLedger.slice(0, 8).map(entry => <div key={entry.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-800">{earningsEventLabels[entry.event_type]}</p>
            <p className="truncate text-xs text-slate-500">{entry.service_title} · {new Date(entry.created_at).toLocaleDateString()}</p>
          </div>
          <span className="shrink-0 text-sm font-bold text-slate-900">{formatMarketplacePrice(Number(entry.amount), entry.currency)}</span>
        </div>)}</div>
      </div>}
    </section>}
    {isSeller && <MarketplaceEarningsStatements />}
    <div className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between gap-3"><div><h2 className="font-bold text-slate-900">Recent marketplace orders</h2><p className="mt-1 text-xs text-slate-500">{summary.mine.length} order{summary.mine.length === 1 ? '' : 's'} in your account.</p></div><button type="button" onClick={onOpenOrders} className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-900">Open orders <ArrowRight className="h-3.5 w-3.5" /></button></div>{summary.mine.length === 0 ? <p className="mt-5 text-sm text-slate-500">Your marketplace order activity will appear here.</p> : <div className="mt-4 space-y-2">{summary.mine.slice(0, 5).map(order => <div key={order.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{order.service_title}</p><p className="text-xs text-slate-500">{order.status.replaceAll('_', ' ')}</p></div><span className="shrink-0 text-sm font-bold text-slate-900">{formatMarketplacePrice(order.price_amount * order.quantity, order.currency)}</span></div>)}</div>}</div>
  </section>;
}
