import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowDownLeft, ArrowUpRight, Coins, RefreshCw, ShoppingBag } from 'lucide-react';
import {
  beginLunaPointPurchase,
  fetchLunaPointPackages,
  fetchLunaPointPurchase,
  fetchMyLunaPointBalance,
  fetchMyLunaPointLedger,
  LunaPointLedgerEntry,
  LunaPointPackage,
  LunaPointPurchase
} from '../lib/jobBoardService';
import { useApp } from '../context/AppContext';
import { formatMarketplacePrice, getMarketplaceCurrencyForCountry, MARKETPLACE_CURRENCIES } from '../lib/marketplaceCurrency';

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

const entryLabels: Record<LunaPointLedgerEntry['entry_type'], string> = {
  purchase: 'Points purchased',
  application_spend: 'Job application',
  application_refund: 'Application points returned'
};

export const LunaPointsPage: React.FC = () => {
  const { testerProfile } = useApp();
  const browserRegion = typeof navigator === 'undefined' ? '' : navigator.language.match(/-([a-z]{2})$/i)?.[1] || '';
  const displayCurrency = getMarketplaceCurrencyForCountry(testerProfile.country.trim() || browserRegion);
  const displayCurrencyName = MARKETPLACE_CURRENCIES.find(item => item.code === displayCurrency)?.name || displayCurrency;
  const [balance, setBalance] = useState(0);
  const [ledger, setLedger] = useState<LunaPointLedgerEntry[]>([]);
  const [packages, setPackages] = useState<LunaPointPackage[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [activePurchase, setActivePurchase] = useState<LunaPointPurchase | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [arePackagesLoading, setArePackagesLoading] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [error, setError] = useState('');
  const [packageError, setPackageError] = useState('');
  const [notice, setNotice] = useState('');
  const selectedPackage = packages.find(item => item.id === selectedPackageId) || null;

  const loadPoints = useCallback(async () => {
    setError('');
    try {
      const [currentBalance, entries] = await Promise.all([
        fetchMyLunaPointBalance(),
        fetchMyLunaPointLedger()
      ]);
      setBalance(currentBalance);
      setLedger(entries);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Luna Points could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void loadPoints(); }, [loadPoints]);

  useEffect(() => {
    let active = true;
    setArePackagesLoading(true);
    setPackageError('');
    setPackages([]);
    setSelectedPackageId('');
    fetchLunaPointPackages(displayCurrency)
      .then(catalog => {
        if (!active) return;
        if (catalog.currency !== displayCurrency) {
          setPackageError('Package prices were returned in an unexpected currency. Refresh and try again.');
          return;
        }
        if (catalog.packages.length === 0) {
          setPackageError('No Luna Points packages are currently available.');
          return;
        }
        setPackages(catalog.packages);
        setSelectedPackageId(catalog.packages[0].id);
      })
      .catch(loadError => {
        if (active) setPackageError(loadError instanceof Error ? loadError.message : 'Luna Points packages could not be loaded.');
      })
      .finally(() => {
        if (active) setArePackagesLoading(false);
      });
    return () => { active = false; };
  }, [displayCurrency]);

  useEffect(() => {
    if (!activePurchase) return;
    const awaitingPayment = ['pending', 'initiating'].includes(activePurchase.status);
    const awaitingReceipt = activePurchase.status === 'paid' && !activePurchase.mpesa_receipt;
    if (!awaitingPayment && !awaitingReceipt) return;

    let cancelled = false;
    let checks = 0;
    let timeout: ReturnType<typeof setTimeout>;
    const pollPurchase = async () => {
      try {
        const result = await fetchLunaPointPurchase(activePurchase.id);
        if (cancelled) return;
        checks += 1;
        setActivePurchase(result);
        setError('');
        if (result.status === 'paid') {
          if (activePurchase.status !== 'paid') {
            setNotice(`Payment confirmed. ${result.points.toLocaleString()} Luna Points have been added to your balance.`);
            await loadPoints();
          }
          if (result.mpesa_receipt || checks >= 12) return;
        }
        if (result.status === 'failed' || result.status === 'expired') {
          setNotice('');
          setError(result.failure_reason || 'The purchase was not completed. You can try again.');
          return;
        }
      } catch (purchaseError) {
        if (cancelled) return;
        setError(purchaseError instanceof Error ? purchaseError.message : 'Purchase status could not be checked.');
      }

      if (!cancelled) timeout = setTimeout(() => { void pollPurchase(); }, 5000);
    };

    timeout = setTimeout(() => { void pollPurchase(); }, 4000);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [activePurchase?.id, activePurchase?.status, activePurchase?.mpesa_receipt, loadPoints]);

  const handlePurchase = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPackage) {
      setError('Select a Luna Points package before purchasing.');
      return;
    }
    setError('');
    setNotice('');
    setIsPurchasing(true);
    try {
      const purchase = await beginLunaPointPurchase(phoneNumber, selectedPackage.id);
      setActivePurchase(purchase);
      setNotice(purchase.status === 'paid'
        ? `Payment confirmed. ${purchase.points.toLocaleString()} Luna Points have been added to your balance.`
        : `An M-Pesa prompt for KES ${purchase.amount_kes.toLocaleString()} has been sent for ${purchase.points.toLocaleString()} points.`);
      if (purchase.status === 'paid') {
        await loadPoints();
      }
    } catch (purchaseError) {
      setError(purchaseError instanceof Error ? purchaseError.message : 'Luna Points could not be purchased.');
    } finally {
      setIsPurchasing(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <header className="rounded-2xl border border-violet-100 bg-gradient-to-r from-violet-50 via-white to-sky-50 p-5 sm:p-7">
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-violet-800">
          <Coins className="h-4 w-4" /> Application credits
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950">Luna Points</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Use Luna Points to apply for organization jobs. Each application costs 10 points; your points never expire.
        </p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-500">Available balance</p>
              <p className="mt-2 text-4xl font-black tracking-tight text-slate-950">{isLoading ? '—' : balance}</p>
              <p className="mt-1 text-sm font-semibold text-violet-800">Luna Points</p>
            </div>
            <span className="rounded-2xl bg-violet-50 p-3 text-violet-800"><Coins className="h-6 w-6" /></span>
          </div>

          <div className="mt-6">
            <p className="mb-2 text-sm font-bold text-slate-900">Choose a Luna Points package</p>
            {arePackagesLoading ? (
              <p className="rounded-xl border border-slate-200 px-4 py-5 text-center text-sm text-slate-500">Loading packages…</p>
            ) : packageError ? (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{packageError}</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3" role="group" aria-label="Luna Points packages">
                  {packages.map(pointPackage => (
                    <button
                      key={pointPackage.id}
                      type="button"
                      aria-pressed={selectedPackageId === pointPackage.id}
                      onClick={() => setSelectedPackageId(pointPackage.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        selectedPackageId === pointPackage.id
                          ? 'border-violet-500 bg-violet-50 ring-1 ring-violet-200'
                          : 'border-slate-200 bg-white hover:border-violet-300'
                      }`}
                    >
                      <span className="flex min-h-5 items-start justify-between gap-1">
                        <span className="text-xs font-bold text-slate-900">{pointPackage.name}</span>
                        {pointPackage.badge && <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">{pointPackage.badge}</span>}
                      </span>
                      <span className="mt-2 block text-lg font-black text-slate-950">{pointPackage.points.toLocaleString()} points</span>
                      <span className="mt-1 block text-xs font-semibold text-slate-700">
                        {displayCurrency === 'USD'
                          ? `USD $${pointPackage.price_usd.toFixed(2)}`
                          : `Approx. ${formatMarketplacePrice(pointPackage.price_local, displayCurrency)}`}
                      </span>
                      {displayCurrency !== 'USD' && (
                        <span className="mt-0.5 block text-[10px] text-slate-500">USD ${pointPackage.price_usd.toFixed(2)} base price</span>
                      )}
                      <span className="mt-1 block text-[11px] text-slate-500">{Math.floor(pointPackage.points / 10)} job applications</span>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs leading-5 text-slate-600">
                  {displayCurrency === 'USD'
                    ? 'Prices are shown in USD.'
                    : `Prices are estimates in ${displayCurrencyName} based on your country or browser region.`}{' '}
                  Checkout currently charges in KES through Kenyan M-Pesa; PayPal and crypto are not available yet.
                </p>
              </>
            )}
          </div>

          <form onSubmit={event => void handlePurchase(event)} className="mt-5 space-y-3">
            <label className="block text-xs font-semibold text-slate-700">
              M-Pesa phone number
              <input
                required
                type="tel"
                maxLength={24}
                value={phoneNumber}
                onChange={event => setPhoneNumber(event.target.value)}
                placeholder="e.g. 0712 345 678"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-violet-600"
              />
            </label>
            <button type="submit" disabled={isPurchasing || arePackagesLoading || !selectedPackage} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-800 disabled:cursor-wait disabled:opacity-50">
              <ShoppingBag className="h-4 w-4" />{isPurchasing ? 'Processing purchase…' : selectedPackage ? `Buy ${selectedPackage.name}` : 'Choose a package'}
            </button>
          </form>

          {activePurchase && (
            <div className={`mt-4 rounded-lg border p-3 ${
              activePurchase.status === 'paid'
                ? 'border-emerald-200 bg-emerald-50'
                : activePurchase.status === 'failed' || activePurchase.status === 'expired'
                  ? 'border-rose-200 bg-rose-50'
                  : 'border-amber-200 bg-amber-50'
            }`}>
              {activePurchase.status === 'paid' ? (
                <>
                  <p className="text-xs font-bold text-emerald-950">Payment confirmed · KES {activePurchase.amount_kes.toLocaleString()}</p>
                  <p className="mt-1 text-xs leading-5 text-emerald-900">{activePurchase.points.toLocaleString()} Luna Points have been added to your balance.</p>
                  <p className="mt-2 text-xs text-emerald-900">
                    M-Pesa transaction code:{' '}
                    <span className="font-mono font-bold">{activePurchase.mpesa_receipt || 'Waiting for the payment provider'}</span>
                  </p>
                  {activePurchase.provider_external_reference && (
                    <p className="mt-1 text-xs text-emerald-900">
                      Purchase reference:{' '}
                      <span className="font-mono font-bold">{activePurchase.provider_external_reference}</span>
                      {!activePurchase.mpesa_receipt && ' · Use this reference when contacting support; it is not the M-Pesa receipt code.'}
                    </p>
                  )}
                </>
              ) : activePurchase.status === 'failed' || activePurchase.status === 'expired' ? (
                <>
                  <p className="text-xs font-bold text-rose-950">Payment {activePurchase.status}</p>
                  <p className="mt-1 text-xs leading-5 text-rose-900">{activePurchase.failure_reason || 'The purchase was not completed. You can try again.'}</p>
                </>
              ) : (
                <>
                  <p className="text-xs font-bold text-amber-950">Payment pending · KES {activePurchase.amount_kes.toLocaleString()}</p>
                  <p className="mt-1 text-xs leading-5 text-amber-900">Approve the M-Pesa prompt to complete the purchase. Points will be credited once payment is confirmed.</p>
                  <p role="status" className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                    <RefreshCw className="h-3 w-3 animate-spin" />Checking payment automatically…
                  </p>
                </>
              )}
            </div>
          )}

          <p className="mt-4 flex gap-2 border-t border-slate-100 pt-4 text-[11px] leading-5 text-slate-500">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Purchased points do not expire and are not cash-refundable. Application points are returned if you withdraw before review or if the job is closed or cancelled.
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-950">Points activity</h2>
              <p className="mt-1 text-xs text-slate-500">Purchases, applications, and returned points</p>
            </div>
            <button type="button" onClick={() => void loadPoints()} disabled={isLoading} aria-label="Refresh Luna Points history" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          {isLoading ? (
            <p className="py-12 text-center text-sm text-slate-500">Loading points activity…</p>
          ) : ledger.length === 0 ? (
            <div className="py-12 text-center">
              <Coins className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">No points activity yet</p>
              <p className="mt-1 text-xs text-slate-500">Your purchases and job applications will appear here.</p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {ledger.map(entry => (
                <div key={entry.id} className="flex items-center gap-3 py-3">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${entry.amount > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                    {entry.amount > 0 ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">{entryLabels[entry.entry_type]}</p>
                    <p className="truncate text-xs text-slate-500">{entry.description}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">{formatDate(entry.created_at)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`text-sm font-bold ${entry.amount > 0 ? 'text-emerald-700' : 'text-slate-800'}`}>
                      {entry.amount > 0 ? '+' : ''}{entry.amount}
                    </p>
                    <p className="text-[10px] text-slate-400">Balance {entry.balance_after}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>
    </section>
  );
};
