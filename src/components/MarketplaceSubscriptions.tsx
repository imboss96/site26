import { useEffect, useState } from 'react';
import { CalendarClock, LoaderCircle, RefreshCw, XCircle } from 'lucide-react';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';
import {
  cancelMarketplaceSubscription,
  fetchMyMarketplaceSubscriptions,
  renewMarketplaceSubscription
} from '../lib/freelancerMarketplaceService';
import type { MarketplaceSubscription } from '../lib/freelancerMarketplaceService';

type Props = { onOpenOrders: () => void };

const subscriptionStatusLabels: Record<MarketplaceSubscription['status'], string> = {
  pending_payment: 'Awaiting first payment',
  active: 'Active',
  past_due: 'Renewal due',
  cancel_at_period_end: 'Ends after paid period',
  cancelled: 'Cancelled',
  expired: 'Expired'
};

function formatSubscriptionDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString() : 'Not started';
}

export default function MarketplaceSubscriptions({ onOpenOrders }: Props) {
  const [subscriptions, setSubscriptions] = useState<MarketplaceSubscription[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [requirements, setRequirements] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');

  async function loadSubscriptions() {
    setIsLoading(true);
    setErrorMessage('');
    try {
      setSubscriptions(await fetchMyMarketplaceSubscriptions());
    } catch (error) {
      console.error('Marketplace subscriptions could not be loaded:', error);
      setErrorMessage('Your subscriptions could not be loaded. Please try again later.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadSubscriptions();
  }, []);

  async function cancelSubscription(subscription: MarketplaceSubscription) {
    setWorkingId(subscription.id);
    setErrorMessage('');
    setNotice('');
    try {
      const status = await cancelMarketplaceSubscription(subscription.id);
      setNotice(status === 'cancel_at_period_end'
        ? 'Cancellation is scheduled for the end of your paid period.'
        : 'Subscription cancelled.');
      await loadSubscriptions();
    } catch (error) {
      console.error('Marketplace subscription could not be cancelled:', error);
      setErrorMessage(error instanceof Error ? error.message : 'The subscription could not be cancelled.');
    } finally {
      setWorkingId(null);
    }
  }

  async function renewSubscription(subscription: MarketplaceSubscription) {
    if (requirements.trim().length < 10) {
      setErrorMessage('Describe what you need for this period in at least 10 characters.');
      return;
    }
    setWorkingId(subscription.id);
    setErrorMessage('');
    setNotice('');
    try {
      const renewal = await renewMarketplaceSubscription(subscription.id, requirements);
      if (!renewal.order_id) {
        setNotice('The renewal grace period has ended. This subscription is now expired.');
        await loadSubscriptions();
        return;
      }
      setNotice('Renewal order created. Pay it from the Orders tab to continue.');
      setRequirements('');
      setRenewingId(null);
      onOpenOrders();
    } catch (error) {
      console.error('Marketplace subscription renewal could not be created:', error);
      setErrorMessage(error instanceof Error ? error.message : 'The subscription could not be renewed.');
    } finally {
      setWorkingId(null);
    }
  }

  return <section className="rounded-2xl border border-slate-200 bg-white p-5">
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="font-bold text-slate-900">Subscriptions</h2>
        <p className="mt-1 text-xs text-slate-500">Renewals are paid manually; Trainluna never charges a saved payment method.</p>
      </div>
      <button type="button" onClick={() => void loadSubscriptions()} disabled={isLoading || workingId !== null} className="rounded-lg border border-slate-300 p-2 text-slate-600 disabled:opacity-50" aria-label="Refresh subscriptions">
        <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
      </button>
    </div>
    {errorMessage && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{errorMessage}</p>}
    {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
    {isLoading ? <p className="mt-4 text-sm text-slate-500">Loading subscriptions...</p>
      : subscriptions.length === 0 ? <p className="mt-4 text-sm text-slate-500">You do not have any marketplace subscriptions yet.</p>
        : <div className="mt-4 space-y-3">{subscriptions.map(subscription => <article key={subscription.id} className="rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-900">{subscription.service_title}</h3>
              <p className="mt-1 text-xs text-slate-600">
                {subscription.package_tier} · {subscription.period_unit === 'week' ? 'Weekly' : 'Monthly'} · {formatMarketplacePrice(subscription.price_amount, subscription.currency)} per period
              </p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${subscription.status === 'active' ? 'bg-emerald-50 text-emerald-800' : subscription.status === 'past_due' ? 'bg-amber-50 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>
              {subscriptionStatusLabels[subscription.status]}
            </span>
          </div>
          <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
            <p className="inline-flex items-center gap-1.5"><CalendarClock className="h-3.5 w-3.5" />Current period ends: {formatSubscriptionDate(subscription.current_period_end)}</p>
            {subscription.status === 'past_due' && <p>Renew by {formatSubscriptionDate(subscription.grace_period_end)} to keep this subscription active. An order already created remains payable in Orders.</p>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {subscription.status === 'pending_payment' && <button type="button" onClick={onOpenOrders} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Pay first period in Orders</button>}
            {subscription.status === 'past_due' && renewingId !== subscription.id && <button type="button" onClick={() => { setRenewingId(subscription.id); setErrorMessage(''); }} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Renew manually</button>}
            {subscription.status === 'active' && <button type="button" onClick={() => void cancelSubscription(subscription)} disabled={workingId !== null} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">
              {workingId === subscription.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
              Cancel at period end
            </button>}
            {subscription.status === 'pending_payment' && <button type="button" onClick={() => void cancelSubscription(subscription)} disabled={workingId !== null} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">Cancel subscription</button>}
            {subscription.status === 'past_due' && <button type="button" onClick={() => void cancelSubscription(subscription)} disabled={workingId !== null} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">Cancel subscription</button>}
          </div>
          {renewingId === subscription.id && <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
            <label className="block text-xs font-semibold text-slate-700">Requirements for this period
              <textarea value={requirements} onChange={event => setRequirements(event.target.value)} minLength={10} maxLength={3000} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" placeholder="Describe the work needed for this renewal." />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setRenewingId(null); setRequirements(''); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">Cancel</button>
              <button type="button" onClick={() => void renewSubscription(subscription)} disabled={workingId !== null} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                {workingId === subscription.id ? 'Creating order...' : 'Create renewal order'}
              </button>
            </div>
          </div>}
        </article>)}</div>}
  </section>;
}
