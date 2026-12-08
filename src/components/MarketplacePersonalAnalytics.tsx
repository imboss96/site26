import { useEffect, useState } from 'react';
import { Activity, Bookmark, Eye, MessageCircle, ShoppingBag, TrendingUp } from 'lucide-react';
import { fetchMarketplacePersonalAnalytics } from '../lib/freelancerMarketplaceService';
import type { MarketplacePersonalAnalytics } from '../lib/freelancerMarketplaceService';

type Props = { isSeller: boolean };
type AnalyticsWindow = 7 | 30 | 90;

export default function MarketplacePersonalAnalytics({ isSeller }: Props) {
  const [windowDays, setWindowDays] = useState<AnalyticsWindow>(30);
  const [analytics, setAnalytics] = useState<MarketplacePersonalAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setErrorMessage('');
    fetchMarketplacePersonalAnalytics(isSeller ? 'seller' : 'buyer', windowDays)
      .then(result => {
        if (active) setAnalytics(result);
      })
      .catch(error => {
        console.error('Marketplace personal analytics could not be loaded:', error);
        if (active) {
          setAnalytics(null);
          setErrorMessage('Your marketplace analytics could not be loaded. Please try again later.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isSeller, windowDays]);

  const totals = analytics?.totals;
  const metrics = [
    { label: 'Impressions', value: totals?.impressions ?? 0, icon: Activity },
    { label: 'Views', value: totals?.views ?? 0, icon: Eye },
    { label: 'Saves', value: totals?.saves ?? 0, icon: Bookmark },
    { label: 'Messages', value: totals?.messages ?? 0, icon: MessageCircle },
    { label: 'Paid orders', value: totals?.paid_orders ?? 0, icon: ShoppingBag },
    ...(isSeller && totals?.order_conversion_percent != null
      ? [{ label: 'View-to-order rate', value: `${totals.order_conversion_percent}%`, icon: TrendingUp }]
      : [])
  ];

  return <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="marketplace-personal-analytics-title">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="marketplace-personal-analytics-title" className="font-bold text-slate-900">
          {isSeller ? 'Service performance' : 'Your marketplace activity'}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {isSeller ? 'Private stats for your own published services.' : 'Private stats for your own marketplace activity.'}
        </p>
      </div>
      <label className="text-xs font-semibold text-slate-600">
        Period
        <select
          value={windowDays}
          onChange={event => {
            const selectedDays = Number(event.target.value);
            if (selectedDays === 7 || selectedDays === 30 || selectedDays === 90) {
              setWindowDays(selectedDays);
            }
          }}
          className="ml-2 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          aria-label="Analytics period"
        >
          <option value={7}>7 days</option>
          <option value={30}>30 days</option>
          <option value={90}>90 days</option>
        </select>
      </label>
    </div>

    {isLoading ? <p className="mt-4 text-sm text-slate-500">Loading analytics...</p>
      : errorMessage ? <p role="alert" className="mt-4 text-sm text-rose-700">{errorMessage}</p>
        : <div className="mt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {metrics.map(metric => {
              const Icon = metric.icon;
              return <article key={metric.label} className="rounded-xl bg-slate-50 p-3">
                <p className="flex items-center gap-2 text-xs font-medium text-slate-500"><Icon className="h-4 w-4 text-emerald-700" />{metric.label}</p>
                <p className="mt-1 text-xl font-black text-slate-950">{metric.value}</p>
              </article>;
            })}
          </div>
          {analytics?.top_services.length ? <div className="mt-5">
            <h3 className="text-sm font-bold text-slate-900">{isSeller ? 'Top services' : 'Most engaged services'}</h3>
            <ul className="mt-2 divide-y divide-slate-100">
              {analytics.top_services.map(service => <li key={service.service_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <span className="max-w-[55%] truncate font-semibold text-slate-800">{service.title}</span>
                <span className="text-slate-500">
                  {service.views} views · {service.saves} saves · {service.paid_orders} paid
                </span>
              </li>)}
            </ul>
          </div> : <p className="mt-4 text-xs text-slate-500">No service activity in this period yet.</p>}
        </div>}
  </section>;
}
