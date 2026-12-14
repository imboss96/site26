import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowDownLeft, ArrowUpRight, Coins, Copy, RefreshCw, ShoppingBag } from 'lucide-react';
import {
  beginLunaPointCryptoPurchase,
  beginLunaPointPaypalPurchase,
  beginLunaPointPurchase,
  cancelLunaPointPurchase,
  captureLunaPointPaypalPurchase,
  fetchLunaPointCryptoOptions,
  fetchMyActiveLunaPointPurchase,
  fetchLunaPointPackages,
  fetchLunaPointPurchase,
  fetchMyLunaPointBalance,
  fetchMyLunaPointLedger,
  LunaPointCryptoOption,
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
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'crypto' | 'paypal'>('mpesa');
  const [cryptoOptions, setCryptoOptions] = useState<LunaPointCryptoOption[]>([]);
  const [selectedCryptoCurrency, setSelectedCryptoCurrency] = useState('');
  const [cryptoOptionsLoading, setCryptoOptionsLoading] = useState(false);
  const [cryptoOptionsError, setCryptoOptionsError] = useState('');
  const [copiedCryptoAddress, setCopiedCryptoAddress] = useState(false);
  const [activePurchase, setActivePurchase] = useState<LunaPointPurchase | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [arePackagesLoading, setArePackagesLoading] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isCancellingPurchase, setIsCancellingPurchase] = useState(false);
  const [isCancelConfirmationOpen, setIsCancelConfirmationOpen] = useState(false);
  const [error, setError] = useState('');
  const [packageError, setPackageError] = useState('');
  const [notice, setNotice] = useState('');
  const selectedPackage = packages.find(item => item.id === selectedPackageId) || null;
  const eligibleCryptoOptions = cryptoOptions.filter(option => option.available_for_package);
  const selectedCryptoOption = eligibleCryptoOptions.find(option => option.code === selectedCryptoCurrency) || null;
  const hasActivePendingPurchase = Boolean(
    activePurchase
    && ['pending', 'initiating'].includes(activePurchase.status)
    && new Date(activePurchase.hold_expires_at).getTime() > Date.now()
  );

  useEffect(() => {
    if (!isCancelConfirmationOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsCancelConfirmationOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCancelConfirmationOpen]);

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
    let cancelled = false;
    fetchMyActiveLunaPointPurchase()
      .then(purchase => {
        if (cancelled || !purchase) return;
        setActivePurchase(purchase);
        setPaymentMethod(purchase.payment_method);
      })
      .catch(loadError => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Your pending Luna Points purchase could not be loaded.');
        }
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paypalResult = params.get('paypal');
    if (!paypalResult) return;

    const purchaseId = params.get('purchaseId') || '';
    const orderId = params.get('token') || '';
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.hash}`);
    setPaymentMethod('paypal');

    if (paypalResult === 'cancel') {
      setNotice('PayPal checkout was cancelled; no payment was captured. You can try again.');
      if (purchaseId) {
        fetchLunaPointPurchase(purchaseId)
          .then(purchase => {
            setActivePurchase(purchase);
            const matchingPackage = packages.find(item => item.points === purchase.points);
            if (matchingPackage) setSelectedPackageId(matchingPackage.id);
          })
          .catch(loadError => setError(loadError instanceof Error ? loadError.message : 'The cancelled purchase could not be loaded.'));
      }
      return;
    }

    if (paypalResult !== 'return') return;
    if (!purchaseId || !orderId) {
      setError('PayPal did not return the order details needed to confirm this purchase. No points were added.');
      return;
    }

    setError('');
    setNotice('Confirming your PayPal payment…');
    setIsPurchasing(true);
    void captureLunaPointPaypalPurchase(purchaseId, orderId)
      .then(async purchase => {
        setActivePurchase(purchase);
        const matchingPackage = packages.find(item => item.points === purchase.points);
        if (matchingPackage) setSelectedPackageId(matchingPackage.id);
        setNotice(`Payment confirmed. ${purchase.points.toLocaleString()} Luna Points have been added to your balance.`);
        await loadPoints();
      })
      .catch(async captureError => {
        const message = captureError instanceof Error ? captureError.message : 'PayPal payment could not be confirmed.';
        setError(message);
        try {
          const purchase = await fetchLunaPointPurchase(purchaseId);
          setActivePurchase(purchase);
          const matchingPackage = packages.find(item => item.points === purchase.points);
          if (matchingPackage) setSelectedPackageId(matchingPackage.id);
        } catch (loadError) {
          setError(`${message} ${loadError instanceof Error ? loadError.message : 'Purchase status could not be loaded.'}`);
        }
      })
      .finally(() => setIsPurchasing(false));
  }, [loadPoints, packages]);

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
    const matchingPackage = packages.find(item => item.points === activePurchase.points);
    if (matchingPackage) setSelectedPackageId(current => current === matchingPackage.id ? current : matchingPackage.id);
  }, [activePurchase?.id, packages]);

  useEffect(() => {
    if (paymentMethod !== 'crypto' || !selectedPackage) return;
    let active = true;
    setCryptoOptionsLoading(true);
    setCryptoOptionsError('');
    fetchLunaPointCryptoOptions(selectedPackage.id)
      .then(options => {
        if (!active) return;
        setCryptoOptions(options);
        setSelectedCryptoCurrency(current => (
          options.some(option => option.code === current && option.available_for_package)
            ? current
            : options.find(option => option.available_for_package)?.code || ''
        ));
      })
      .catch(loadError => {
        if (!active) return;
        setCryptoOptions([]);
        setCryptoOptionsError(loadError instanceof Error ? loadError.message : 'Crypto payment options could not be loaded.');
      })
      .finally(() => {
        if (active) setCryptoOptionsLoading(false);
      });
    return () => { active = false; };
  }, [paymentMethod, selectedPackage?.id]);

  useEffect(() => {
    if (!activePurchase) return;
    const awaitingPayment = ['pending', 'initiating'].includes(activePurchase.status);
    const awaitingReceipt = activePurchase.payment_method === 'mpesa'
      && activePurchase.status === 'paid'
      && !activePurchase.mpesa_receipt;
    if ((!awaitingPayment && !awaitingReceipt) || isCancellingPurchase) return;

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
  }, [activePurchase?.id, activePurchase?.status, activePurchase?.mpesa_receipt, isCancellingPurchase, loadPoints]);

  const handlePurchase = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPackage) {
      setError('Select a Luna Points package before purchasing.');
      return;
    }
    if (paymentMethod === 'crypto' && !selectedCryptoOption) {
      setError('Choose an available USDT network for this package.');
      return;
    }
    setError('');
    setNotice('');
    setIsPurchasing(true);
    try {
      const purchase = paymentMethod === 'crypto'
        ? await beginLunaPointCryptoPurchase(selectedPackage.id, selectedCryptoCurrency)
        : paymentMethod === 'paypal'
          ? await beginLunaPointPaypalPurchase(selectedPackage.id)
          : await beginLunaPointPurchase(phoneNumber, selectedPackage.id);
      setActivePurchase(purchase);
      if (paymentMethod === 'paypal') {
        if (!purchase.paypal_approval_url) {
          throw new Error('PayPal did not return a checkout link. Retry shortly; no payment was captured.');
        }
        window.location.assign(purchase.paypal_approval_url);
        return;
      }
      if (purchase.status === 'paid') {
        setNotice(`Payment confirmed. ${purchase.points.toLocaleString()} Luna Points have been added to your balance.`);
      } else if (purchase.payment_method === 'crypto' && purchase.crypto_pay_address) {
        setNotice(`Send exactly ${purchase.crypto_pay_amount?.toString()} ${purchase.crypto_pay_currency?.toUpperCase()} to the address shown below.`);
      } else if (purchase.payment_method === 'crypto') {
        setNotice('Crypto checkout is being prepared. Keep this page open while payment details load.');
      } else {
        setNotice(`An M-Pesa prompt for KES ${purchase.amount_kes?.toLocaleString()} has been sent for ${purchase.points.toLocaleString()} points.`);
      }
      if (purchase.status === 'paid') {
        await loadPoints();
      }
    } catch (purchaseError) {
      const message = purchaseError instanceof Error ? purchaseError.message : 'Luna Points could not be purchased.';
      setError(message);
      if (/another luna points purchase is already pending|a different luna points purchase is already pending/i.test(message)) {
        try {
          const pendingPurchase = await fetchMyActiveLunaPointPurchase();
          if (pendingPurchase) {
            setActivePurchase(pendingPurchase);
            setPaymentMethod(pendingPurchase.payment_method);
            const matchingPackage = packages.find(item => item.points === pendingPurchase.points);
            if (matchingPackage) setSelectedPackageId(matchingPackage.id);
            setNotice('Your existing pending purchase is shown below. Complete it or wait for it to expire before starting another.');
            setError('');
          }
        } catch (loadError) {
          setError(`${message} ${loadError instanceof Error ? loadError.message : 'The pending purchase could not be loaded.'}`);
        }
      }
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleCancelPurchase = async () => {
    if (!activePurchase || !hasActivePendingPurchase) return;
    setIsCancelConfirmationOpen(false);
    setError('');
    setNotice('');
    setIsCancellingPurchase(true);
    try {
      const purchase = await cancelLunaPointPurchase(activePurchase.id);
      setActivePurchase(purchase);
      setNotice('Pending purchase cancelled. You can now choose another package.');
    } catch (cancelError) {
      setError(cancelError instanceof Error ? cancelError.message : 'The pending purchase could not be cancelled.');
    } finally {
      setIsCancellingPurchase(false);
    }
  };

  const copyCryptoAddress = async (address: string) => {
    if (!navigator.clipboard?.writeText) {
      setError('Copy is unavailable in this browser. Select the address and copy it manually.');
      return;
    }
    try {
      await navigator.clipboard.writeText(address);
      setCopiedCryptoAddress(true);
    } catch {
      setError('The address could not be copied. Select it and copy it manually.');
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
                      disabled={hasActivePendingPurchase}
                      onClick={() => setSelectedPackageId(pointPackage.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        selectedPackageId === pointPackage.id
                          ? 'border-violet-500 bg-violet-50 ring-1 ring-violet-200'
                          : 'border-slate-200 bg-white hover:border-violet-300'
                      } disabled:cursor-not-allowed disabled:opacity-60`}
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
                  Choose M-Pesa (charged in KES), PayPal (charged in USD), or USDT crypto. Crypto networks and minimums depend on provider availability.
                </p>
              </>
            )}
          </div>

          <form onSubmit={event => void handlePurchase(event)} className="mt-5 space-y-3">
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700">Payment method</p>
              <div role="group" aria-label="Payment method" className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'mpesa'}
                  disabled={hasActivePendingPurchase}
                  onClick={() => setPaymentMethod('mpesa')}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    paymentMethod === 'mpesa' ? 'border-violet-500 bg-violet-50 text-violet-900' : 'border-slate-200 text-slate-700 hover:border-violet-300'
                  }`}
                >
                  M-Pesa
                </button>
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'crypto'}
                  disabled={hasActivePendingPurchase}
                  onClick={() => setPaymentMethod('crypto')}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    paymentMethod === 'crypto' ? 'border-violet-500 bg-violet-50 text-violet-900' : 'border-slate-200 text-slate-700 hover:border-violet-300'
                  }`}
                >
                  USDT crypto
                </button>
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'paypal'}
                  disabled={hasActivePendingPurchase}
                  onClick={() => setPaymentMethod('paypal')}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    paymentMethod === 'paypal' ? 'border-violet-500 bg-violet-50 text-violet-900' : 'border-slate-200 text-slate-700 hover:border-violet-300'
                  }`}
                >
                  PayPal
                </button>
              </div>
            </div>

            {paymentMethod === 'mpesa' ? (
              <label className="block text-xs font-semibold text-slate-700">
                M-Pesa phone number
                <input
                  required
                  type="tel"
                  maxLength={24}
                  value={phoneNumber}
                  onChange={event => setPhoneNumber(event.target.value)}
                  disabled={hasActivePendingPurchase}
                  placeholder="e.g. 0712 345 678"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-violet-600"
                />
              </label>
            ) : paymentMethod === 'crypto' ? (
              <div className="space-y-2">
                {cryptoOptionsLoading ? (
                  <p className="rounded-lg border border-slate-200 px-3 py-3 text-xs text-slate-500">Checking supported USDT networks and payment minimums…</p>
                ) : cryptoOptionsError ? (
                  <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-3 text-xs text-rose-800">{cryptoOptionsError}</p>
                ) : eligibleCryptoOptions.length > 0 ? (
                  <label className="block text-xs font-semibold text-slate-700">
                    USDT network
                    <select
                      required
                      value={selectedCryptoCurrency}
                      onChange={event => setSelectedCryptoCurrency(event.target.value)}
                      disabled={hasActivePendingPurchase}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-violet-600"
                    >
                      {eligibleCryptoOptions.map(option => (
                        <option key={option.code} value={option.code}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                ) : cryptoOptions.length === 0 ? (
                  <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-900">
                    NOWPayments is not returning any USDT networks for this merchant account. Check that USDT is enabled in your NOWPayments account and retry.
                  </p>
                ) : (
                  <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-900">
                    <p>No available USDT network meets this package's USD ${selectedPackage?.price_usd.toFixed(2)} price. Provider minimums:</p>
                    <ul className="mt-1 list-inside list-disc">
                      {cryptoOptions.map(option => (
                        <li key={option.code}>{option.label}: USD ${option.minimum_usd.toFixed(2)} minimum</li>
                      ))}
                    </ul>
                    <p className="mt-1">Choose a package above the listed minimum or use M-Pesa.</p>
                  </div>
                )}
                <p className="text-[11px] leading-5 text-slate-500">Send only USDT on the selected network, and only to the exact address and amount shown. Other networks or tokens may not be recoverable.</p>
              </div>
            ) : (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-xs leading-5 text-slate-600">
                You’ll be redirected to PayPal to approve a one-time USD payment. Luna Points are added only after PayPal confirms the completed payment.
              </p>
            )}

            <button
              type="submit"
              disabled={isPurchasing || arePackagesLoading || !selectedPackage
                || hasActivePendingPurchase
                || (paymentMethod === 'crypto' && (cryptoOptionsLoading || !selectedCryptoOption))}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-800 disabled:cursor-wait disabled:opacity-50"
            >
              <ShoppingBag className="h-4 w-4" />
              {hasActivePendingPurchase
                ? 'Finish pending purchase first'
                : isPurchasing
                ? 'Processing purchase…'
                : paymentMethod === 'crypto'
                  ? `Continue with USDT${selectedPackage ? ` · ${selectedPackage.name}` : ''}`
                  : paymentMethod === 'paypal'
                    ? selectedPackage ? `Continue with PayPal · ${selectedPackage.name}` : 'Choose a package'
                    : selectedPackage ? `Buy ${selectedPackage.name} with M-Pesa` : 'Choose a package'}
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
                  <p className="text-xs font-bold text-emerald-950">
                    {activePurchase.payment_method === 'crypto'
                      ? `USDT payment confirmed · ${activePurchase.crypto_network || activePurchase.crypto_pay_currency?.toUpperCase()}`
                      : activePurchase.payment_method === 'paypal'
                        ? 'PayPal payment confirmed · USD'
                        : `Payment confirmed · KES ${activePurchase.amount_kes?.toLocaleString()}`}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-emerald-900">{activePurchase.points.toLocaleString()} Luna Points have been added to your balance.</p>
                  {activePurchase.payment_method === 'mpesa' && (
                    <p className="mt-2 text-xs text-emerald-900">
                      M-Pesa transaction code:{' '}
                      <span className="font-mono font-bold">{activePurchase.mpesa_receipt || 'Waiting for the payment provider'}</span>
                    </p>
                  )}
                  {activePurchase.provider_external_reference && (
                    <p className="mt-1 text-xs text-emerald-900">
                      Purchase reference:{' '}
                      <span className="font-mono font-bold">{activePurchase.provider_external_reference}</span>
                      {activePurchase.payment_method === 'mpesa' && !activePurchase.mpesa_receipt && ' · Use this reference when contacting support; it is not the M-Pesa receipt code.'}
                    </p>
                  )}
                </>
              ) : activePurchase.status === 'failed' || activePurchase.status === 'expired' ? (
                <>
                  <p className="text-xs font-bold text-rose-950">
                    {activePurchase.failure_reason === 'Cancelled by you. Any payment already submitted may still complete and will be credited.'
                      ? 'Purchase cancelled'
                      : `Payment ${activePurchase.status}`}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-rose-900">{activePurchase.failure_reason || 'The purchase was not completed. You can try again.'}</p>
                </>
              ) : (
                <>
                  <p className="text-xs font-bold text-amber-950">
                    {activePurchase.payment_method === 'crypto'
                      ? `USDT payment · ${(activePurchase.crypto_payment_status || activePurchase.status).replace(/_/g, ' ')}`
                      : activePurchase.payment_method === 'paypal'
                        ? 'PayPal checkout pending'
                        : `Payment pending · KES ${activePurchase.amount_kes?.toLocaleString()}`}
                  </p>
                  {hasActivePendingPurchase && (
                    <p className="mt-1 text-xs leading-5 text-amber-900">
                      This purchase is reserved until {formatDate(activePurchase.hold_expires_at)}. Complete it below or wait for the reservation to expire before selecting another package.
                    </p>
                  )}
                  {activePurchase.payment_method === 'crypto' ? (
                    activePurchase.crypto_pay_address ? (
                      <div className="mt-2 space-y-2 text-xs text-amber-950">
                        <p>Send exactly <strong>{activePurchase.crypto_pay_amount?.toString()} {activePurchase.crypto_pay_currency?.toUpperCase()}</strong> using <strong>{activePurchase.crypto_network || activePurchase.crypto_pay_currency?.toUpperCase()}</strong>.</p>
                        <div className="rounded-lg border border-amber-200 bg-white p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">Deposit address</p>
                          <div className="mt-1 flex items-start gap-2">
                            <code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-5">{activePurchase.crypto_pay_address}</code>
                            <button
                              type="button"
                              onClick={() => void copyCryptoAddress(activePurchase.crypto_pay_address || '')}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 px-2 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-50"
                            >
                              <Copy className="h-3 w-3" />{copiedCryptoAddress ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                        </div>
                        {activePurchase.crypto_payin_extra_id && (
                          <p>Memo / destination tag: <strong className="font-mono">{activePurchase.crypto_payin_extra_id}</strong></p>
                        )}
                        <p className="leading-5">
                          {activePurchase.crypto_payment_status === 'partially_paid'
                            ? 'Payment detected but not complete. Points will not be credited until the provider confirms the full amount.'
                            : 'Points are credited only after the provider confirms the full payment. Do not send a different token or network.'}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-1 text-xs leading-5 text-amber-900">Preparing payment details. Do not send funds unless the deposit address appears here.</p>
                    )
                  ) : (
                    <p className="mt-1 text-xs leading-5 text-amber-900">
                      {activePurchase.payment_method === 'paypal'
                        ? 'Complete approval in PayPal. Points are credited only after the completed payment is verified.'
                        : 'Approve the M-Pesa prompt to complete the purchase. Points will be credited once payment is confirmed.'}
                    </p>
                  )}
                  {activePurchase.payment_method === 'paypal' && activePurchase.paypal_approval_url && (
                    <a
                        href={activePurchase.paypal_approval_url}
                        className="mt-3 inline-flex rounded-lg bg-amber-800 px-3 py-2 text-xs font-bold text-white hover:bg-amber-900"
                    >
                        Continue PayPal checkout
                    </a>
                  )}
                  {hasActivePendingPurchase && (
                    <button
                      type="button"
                      onClick={() => setIsCancelConfirmationOpen(true)}
                      disabled={isCancellingPurchase}
                      className="ml-2 mt-3 inline-flex rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-bold text-amber-950 hover:bg-amber-50 disabled:cursor-wait disabled:opacity-60"
                    >
                      {isCancellingPurchase ? 'Cancelling…' : 'Cancel and choose another package'}
                    </button>
                  )}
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
      {isCancelConfirmationOpen && activePurchase && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setIsCancelConfirmationOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="luna-points-cancel-dialog-title"
            aria-describedby="luna-points-cancel-dialog-description"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <h2 id="luna-points-cancel-dialog-title" className="text-lg font-bold text-slate-950">
              Cancel pending purchase?
            </h2>
            <p id="luna-points-cancel-dialog-description" className="mt-2 text-sm leading-6 text-slate-600">
              This lets you choose another package. It does not reverse a payment already submitted. If a provider confirms it later, those points will still be credited.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                autoFocus
                onClick={() => setIsCancelConfirmationOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Keep purchase
              </button>
              <button
                type="button"
                onClick={() => void handleCancelPurchase()}
                disabled={isCancellingPurchase}
                className="rounded-lg bg-rose-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-800 disabled:cursor-wait disabled:opacity-60"
              >
                Cancel purchase
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
};
