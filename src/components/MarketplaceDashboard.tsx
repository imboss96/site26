import { useMemo } from 'react';
import { ArrowRight, Clock3, DollarSign, ShoppingBag, TrendingUp } from 'lucide-react';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';
import type { ServiceOrderRequest } from '../lib/freelancerMarketplaceService';

type Props = { orders: ServiceOrderRequest[]; isSeller: boolean; onOpenOrders: () => void };

const activeStatuses = new Set(['paid', 'accepted', 'in_progress', 'delivered', 'revision_requested']);
const settledStatuses = new Set(['paid', 'accepted', 'in_progress', 'delivered', 'revision_requested', 'completed']);

export default function MarketplaceDashboard({ orders, isSeller, onOpenOrders }: Props) {
  const summary = useMemo(() => {
    const mine = orders.filter(order => isSeller ? order.viewer_role === 'seller' : order.viewer_role === 'buyer');
    const active = mine.filter(order => activeStatuses.has(order.status));
    const awaitingPayment = mine.filter(order => order.status === 'awaiting_payment');
    const settled = mine.filter(order => settledStatuses.has(order.status));
    const total = settled.reduce((sum, order) => sum + (isSeller ? Number(order.seller_net_amount ?? order.price_amount * order.quantity) : Number(order.subtotal_amount ?? order.price_amount * order.quantity)), 0);
    const currency = settled.find(order => order.currency)?.currency || 'KES';
    const byStatus = mine.reduce<Record<string, number>>((counts, order) => ({ ...counts, [order.status]: (counts[order.status] || 0) + 1 }), {});
    return { mine, active, awaitingPayment, total, currency, byStatus };
  }, [isSeller, orders]);

  return <section className="space-y-5">
    <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Marketplace dashboard</p><h1 className="mt-1 text-2xl font-black text-slate-950">{isSeller ? 'Your freelance business' : 'Your marketplace activity'}</h1><p className="mt-1 text-sm text-slate-600">A quick view of your orders, money, and next actions.</p></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><ShoppingBag className="h-4 w-4 text-emerald-700" /> Active orders</div><p className="mt-2 text-2xl font-black text-slate-950">{summary.active.length}</p></div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><Clock3 className="h-4 w-4 text-amber-600" /> Awaiting payment</div><p className="mt-2 text-2xl font-black text-slate-950">{summary.awaitingPayment.length}</p></div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><DollarSign className="h-4 w-4 text-indigo-600" /> {isSeller ? 'Net order value' : 'Marketplace spend'}</div><p className="mt-2 text-2xl font-black text-slate-950">{formatMarketplacePrice(summary.total, summary.currency)}</p></div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><TrendingUp className="h-4 w-4 text-sky-600" /> Completed</div><p className="mt-2 text-2xl font-black text-slate-950">{summary.byStatus.completed || 0}</p></div>
    </div>
    <div className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between gap-3"><div><h2 className="font-bold text-slate-900">Recent marketplace orders</h2><p className="mt-1 text-xs text-slate-500">{summary.mine.length} order{summary.mine.length === 1 ? '' : 's'} in your account.</p></div><button type="button" onClick={onOpenOrders} className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-900">Open orders <ArrowRight className="h-3.5 w-3.5" /></button></div>{summary.mine.length === 0 ? <p className="mt-5 text-sm text-slate-500">Your marketplace order activity will appear here.</p> : <div className="mt-4 space-y-2">{summary.mine.slice(0, 5).map(order => <div key={order.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{order.service_title}</p><p className="text-xs text-slate-500">{order.status.replaceAll('_', ' ')}</p></div><span className="shrink-0 text-sm font-bold text-slate-900">{formatMarketplacePrice(order.price_amount * order.quantity, order.currency)}</span></div>)}</div>}</div>
  </section>;
}
