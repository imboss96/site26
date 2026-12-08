import { useCallback, useEffect, useState } from 'react';
import { Check, LoaderCircle, RefreshCw, ShieldCheck, X } from 'lucide-react';
import {
  fetchMarketplaceServiceModerationQueue,
  moderateMarketplaceService
} from '../lib/freelancerMarketplaceService';
import type {
  MarketplaceServiceModerationDecision,
  MarketplaceServiceModerationItem
} from '../lib/freelancerMarketplaceService';

type MarketplaceServiceModerationProps = {
  onModerated: () => void;
};

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

export default function MarketplaceServiceModeration({ onModerated }: MarketplaceServiceModerationProps) {
  const [services, setServices] = useState<MarketplaceServiceModerationItem[]>([]);
  const [adminReasons, setAdminReasons] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [serviceOffset, setServiceOffset] = useState(0);
  const [hasMoreServices, setHasMoreServices] = useState(false);
  const [actingServiceId, setActingServiceId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadMoreError, setLoadMoreError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const loadQueue = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    setLoadMoreError('');
    try {
      const rows = await fetchMarketplaceServiceModerationQueue();
      setServices(rows);
      setServiceOffset(rows.length);
      setHasMoreServices(rows.length === 50);
    } catch (error) {
      console.error('Marketplace service approval queue could not be loaded:', error);
      setLoadError('The service approval queue could not be loaded. Please try again later.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  async function loadMoreServices() {
    setIsLoadingMore(true);
    setLoadMoreError('');
    try {
      const nextServices = await fetchMarketplaceServiceModerationQueue(50, serviceOffset);
      setServices(current => [...current, ...nextServices]);
      setServiceOffset(current => current + nextServices.length);
      setHasMoreServices(nextServices.length === 50);
    } catch (error) {
      console.error('Additional marketplace service submissions could not be loaded:', error);
      setLoadMoreError('More service submissions could not be loaded. Please try again.');
    } finally {
      setIsLoadingMore(false);
    }
  }

  async function handleDecision(service: MarketplaceServiceModerationItem, decision: MarketplaceServiceModerationDecision) {
    const reason = (adminReasons[service.service_id] || '').trim();
    if (reason.length < 10) {
      setActionError('Enter an administrator reason with at least 10 characters.');
      return;
    }

    setActingServiceId(service.service_id);
    setActionError('');
    setNotice('');
    try {
      await moderateMarketplaceService(service.service_id, decision, reason);
    } catch (error) {
      console.error('Marketplace service moderation decision could not be saved:', error);
      setActionError('The service decision could not be saved. Please try again.');
      setActingServiceId(null);
      return;
    }

    setServices(current => current.filter(item => item.service_id !== service.service_id));
    setServiceOffset(current => Math.max(current - 1, 0));
    setAdminReasons(current => {
      const next = { ...current };
      delete next[service.service_id];
      return next;
    });
    setNotice(decision === 'approve' ? 'Service approved and published.' : 'Service rejected and returned to the seller.');
    setActingServiceId(null);
    onModerated();
  }

  return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">
          <ShieldCheck className="h-4 w-4" /> Phase 12
        </p>
        <h2 className="mt-1 text-xl font-black text-slate-900">Service approval queue</h2>
        <p className="mt-1 text-sm text-slate-600">New listings and edits to approved listings remain hidden until approved. Existing published listings stay live until edited.</p>
      </div>
      <button type="button" onClick={() => void loadQueue()} disabled={isLoading} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
        <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
      </button>
    </header>

    {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
    {actionError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{actionError}</p>}
    {loadError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{loadError}</p>}

    <div className="flex items-center justify-between gap-3">
      <h3 className="font-bold text-slate-900">Awaiting approval</h3>
      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">{services.length} loaded</span>
    </div>
    {isLoading ? <p className="text-sm text-slate-500">Loading service submissions...</p>
      : loadError ? <p className="text-sm text-slate-500">Refresh the queue after resolving the loading issue.</p>
        : services.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">There are no services awaiting approval.</p>
          : <div className="space-y-3">{services.map(service => <article key={service.service_id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900">{service.title}</h3>
                <p className="mt-1 text-xs text-slate-500">{service.category} · Submitted by {service.seller_name} · Updated {formatDate(service.updated_at)}</p>
                <p className="mt-1 break-all text-[11px] text-slate-400">Seller ID: {service.seller_id}</p>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">
                {service.currency} {Number(service.price_amount).toLocaleString()} · {service.delivery_days} days
              </span>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{service.description}</p>
            {(service.standard_description || service.premium_description) && <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {service.standard_description && <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                <strong>Standard:</strong> {service.standard_description} · {service.currency} {Number(service.standard_price_amount).toLocaleString()} · {service.standard_delivery_days} days
              </p>}
              {service.premium_description && <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                <strong>Premium:</strong> {service.premium_description} · {service.currency} {Number(service.premium_price_amount).toLocaleString()} · {service.premium_delivery_days} days
              </p>}
            </div>}
            {(service.media.length > 0 || service.image_url) && <div className="mt-3 flex flex-wrap gap-2">
              {(service.media.length > 0 ? service.media : service.image_url ? [{ url: service.image_url, resource_type: 'image' as const }] : [])
                .map((media, index) => <a key={`${media.url}-${index}`} href={media.url} target="_blank" rel="noreferrer" className="rounded-md border border-slate-200 px-2 py-1 text-xs font-semibold text-emerald-800 underline">
                  Open {media.resource_type === 'video' ? 'video' : 'image'} {index + 1}
                </a>)}
            </div>}
            <label className="mt-4 block text-xs font-bold text-slate-700">
              Administrator decision reason
              <textarea
                value={adminReasons[service.service_id] || ''}
                onChange={event => setAdminReasons(current => ({ ...current, [service.service_id]: event.target.value }))}
                minLength={10}
                maxLength={2000}
                rows={2}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-emerald-500"
                placeholder="Explain why this service is approved or what the seller needs to change."
              />
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleDecision(service, 'approve')}
                disabled={actingServiceId !== null || isLoadingMore || (adminReasons[service.service_id] || '').trim().length < 10}
                className="marketplace-service-decision-button marketplace-service-decision-approve inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold"
              >
                <Check className="h-4 w-4" /> Approve and publish
              </button>
              <button
                type="button"
                onClick={() => void handleDecision(service, 'reject')}
                disabled={actingServiceId !== null || isLoadingMore || (adminReasons[service.service_id] || '').trim().length < 10}
                className="marketplace-service-decision-button marketplace-service-decision-reject inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold"
              >
                <X className="h-4 w-4" /> Reject with feedback
              </button>
              {actingServiceId === service.service_id && <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" /> Saving decision...</span>}
            </div>
            {(adminReasons[service.service_id] || '').trim().length < 10 && (
              <p className="mt-2 text-xs text-slate-500">Enter at least 10 characters in the decision reason to enable approval or rejection.</p>
            )}
          </article>)}</div>}
    {loadMoreError && <p role="alert" className="text-sm text-rose-700">{loadMoreError}</p>}
    {hasMoreServices && !loadError && <button type="button" onClick={() => void loadMoreServices()} disabled={isLoadingMore || isLoading || actingServiceId !== null} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
      {isLoadingMore ? 'Loading more services...' : 'Load more services'}
    </button>}
  </section>;
}
