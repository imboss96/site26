import React, { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, LoaderCircle, RefreshCw, Settings2 } from 'lucide-react';
import {
  fetchMarketplaceFeePercent,
  saveMarketplaceFeePercent
} from '../lib/freelancerMarketplaceService';

export const MarketplaceFeeSettings: React.FC = () => {
  const [feePercent, setFeePercent] = useState('0');
  const [lastSavedFee, setLastSavedFee] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSettings = async () => {
    setIsLoading(true);
    setError('');
    try {
      const fee = await fetchMarketplaceFeePercent();
      setFeePercent(String(fee));
      setLastSavedFee(fee);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load marketplace settings.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fee = Number(feePercent);
    if (!Number.isFinite(fee) || fee < 0 || fee > 50) {
      setError('Enter a platform fee from 0% to 50%.');
      return;
    }
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      await saveMarketplaceFeePercent(fee);
      setLastSavedFee(fee);
      setNotice('Marketplace fee setting saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save marketplace settings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">Super Admin</p>
        <h1 className="mt-1 text-2xl font-black text-slate-900">Marketplace settings</h1>
        <p className="mt-1 text-sm text-slate-600">Manage the platform fee for future paid freelancer-service orders.</p>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</div>}

      <form onSubmit={event => void saveSettings(event)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-emerald-50 p-3 text-emerald-800"><Settings2 className="h-5 w-5" /></span>
          <div>
            <h2 className="font-bold text-slate-900">Platform fee</h2>
            <p className="mt-1 text-sm text-slate-600">Set the percentage Connectfy may retain from a completed service order.</p>
          </div>
        </div>
        <label className="mt-6 block max-w-xs text-xs font-bold text-slate-700">Fee percentage
          <div className="relative mt-1.5">
            <input type="number" min="0" max="50" step="0.01" value={feePercent} onChange={event => setFeePercent(event.target.value)} disabled={isLoading || isSaving}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-10 text-sm outline-none focus:border-emerald-500 disabled:bg-slate-100" />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">%</span>
          </div>
        </label>
        <p className="mt-2 text-xs text-slate-500">Allowed range: 0%–50%. Only a Super Admin can change this value.</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={isLoading || isSaving || Number(feePercent) === lastSavedFee} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
            {isSaving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{isSaving ? 'Saving…' : 'Save fee setting'}
          </button>
          <button type="button" onClick={() => void loadSettings()} disabled={isLoading || isSaving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw className="h-4 w-4" />Refresh
          </button>
        </div>
      </form>

      <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
        <strong>Payments are deferred.</strong> Service requests currently do not collect money or create seller earnings. This setting is saved for the later checkout integration; it is not applied to unpaid requests.
      </aside>
    </section>
  );
};
