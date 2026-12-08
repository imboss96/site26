import React, { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, LoaderCircle, RefreshCw, Settings2, ShieldCheck } from 'lucide-react';
import {
  fetchMarketplaceFeePercent,
  saveMarketplaceFeePercent
} from '../lib/freelancerMarketplaceService';
import MarketplaceReviewModeration from './MarketplaceReviewModeration';
import MarketplaceServiceModeration from './MarketplaceServiceModeration';
import MarketplaceAdminOperations from './MarketplaceAdminOperations';
import { fetchTinyPesaSettings, saveTinyPesaSettings, type TinyPesaSettings } from '../lib/tinyPesaSettingsService';

const TinyPesaSettingsCard: React.FC = () => {
  const [settings, setSettings] = useState<TinyPesaSettings | null>(null);
  const [username, setUsername] = useState('');
  const [apiUrl, setApiUrl] = useState('https://api.tinypesa.com/api/v1');
  const [linkApiKey, setLinkApiKey] = useState('');
  const [callbackToken, setCallbackToken] = useState('');
  const [editLinkApiKey, setEditLinkApiKey] = useState(false);
  const [editCallbackToken, setEditCallbackToken] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchTinyPesaSettings();
      setSettings(result);
      setUsername(result.username);
      setApiUrl(result.apiUrl);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load TinyPesa settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, []);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await saveTinyPesaSettings({ username, apiUrl, linkApiKey, callbackToken });
      setSettings(result);
      setLinkApiKey('');
      setCallbackToken('');
      setEditLinkApiKey(false);
      setEditCallbackToken(false);
      setNotice('TinyPesa credentials saved securely. Payment routes will use the updated settings.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save TinyPesa settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={event => void save(event)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-emerald-50 p-3 text-emerald-800"><ShieldCheck className="h-5 w-5" /></span>
        <div>
          <h2 className="font-bold text-slate-900">TinyPesa payment credentials</h2>
          <p className="mt-1 text-sm text-slate-600">Configure the collection account used for marketplace checkouts and application payments.</p>
        </div>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
      {settings && <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
        Status: <strong>{settings.configured ? 'Configured' : 'Not configured'}</strong>
        {settings.source === 'environment' && ' · Currently using backend environment credentials. Saving will securely copy them into Marketplace Settings; no need to re-enter the key or callback token.'}
        {settings.source === 'settings' && ' · Credentials are stored encrypted in Supabase Vault.'}
      </p>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block text-xs font-bold text-slate-700">TinyPesa username
          <input required maxLength={200} value={username} onChange={event => setUsername(event.target.value)} disabled={loading || saving} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 disabled:bg-slate-100" />
        </label>
        <label className="block text-xs font-bold text-slate-700">TinyPesa API URL
          <input required type="url" value={apiUrl} onChange={event => setApiUrl(event.target.value)} disabled={loading || saving} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 disabled:bg-slate-100" />
        </label>
        <label className="block text-xs font-bold text-slate-700">Link API key
          {editLinkApiKey ? <input type="password" name="replaceTinyPesaApiKey" autoComplete="new-password" value={linkApiKey} onChange={event => setLinkApiKey(event.target.value)} disabled={loading || saving} placeholder="Enter new API key" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 disabled:bg-slate-100" /> : <button type="button" onClick={() => setEditLinkApiKey(true)} disabled={loading || saving} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-left text-sm font-normal text-slate-600 hover:bg-slate-100">{settings?.source === 'settings' ? 'Saved securely · click to replace' : settings?.source === 'environment' ? 'Using existing backend credential · click to replace' : 'Click to enter API key'}</button>}
        </label>
        <label className="block text-xs font-bold text-slate-700">Callback token (minimum 32 characters)
          {editCallbackToken ? <input type="password" name="replaceTinyPesaCallbackToken" autoComplete="new-password" minLength={32} value={callbackToken} onChange={event => setCallbackToken(event.target.value)} disabled={loading || saving} placeholder="Enter new callback token" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 disabled:bg-slate-100" /> : <button type="button" onClick={() => setEditCallbackToken(true)} disabled={loading || saving} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-left text-sm font-normal text-slate-600 hover:bg-slate-100">{settings?.source === 'settings' ? 'Saved securely · click to replace' : settings?.source === 'environment' ? 'Using existing backend token · click to replace' : 'Click to enter callback token'}</button>}
        </label>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-slate-500">Secret values are never sent back to this page. Leave the secret fields unchanged to keep saved credentials or copy them from the backend environment when saving for the first time. The callback token must match the token configured in TinyPesa’s callback URLs.</p>
      <div className="mt-5 flex gap-3">
        <button type="submit" disabled={loading || saving || !username.trim()} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{saving ? 'Saving…' : 'Save TinyPesa credentials'}
        </button>
        <button type="button" onClick={() => void refresh()} disabled={loading || saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw className="h-4 w-4" />Refresh</button>
      </div>
    </form>
  );
};

export const MarketplaceFeeSettings: React.FC = () => {
  const [auditRefreshTrigger, setAuditRefreshTrigger] = useState(0);
  const [feePercent, setFeePercent] = useState('0');
  const [feeReason, setFeeReason] = useState('');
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
    if (feeReason.trim().length < 10 || feeReason.trim().length > 2000) {
      setError('Enter an audit reason between 10 and 2,000 characters.');
      return;
    }
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      await saveMarketplaceFeePercent(fee, feeReason);
      setLastSavedFee(fee);
      setFeeReason('');
      setNotice('Marketplace fee setting saved.');
      setAuditRefreshTrigger(value => value + 1);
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
            <p className="mt-1 text-sm text-slate-600">Set the percentage Trainluna may retain from a completed service order.</p>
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
        <label className="mt-4 block text-xs font-bold text-slate-700">Audit reason
          <textarea required minLength={10} maxLength={2000} rows={2} value={feeReason} onChange={event => setFeeReason(event.target.value)} disabled={isLoading || isSaving}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500 disabled:bg-slate-100" />
        </label>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={isLoading || isSaving || Number(feePercent) === lastSavedFee || feeReason.trim().length < 10} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
            {isSaving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{isSaving ? 'Saving…' : 'Save fee setting'}
          </button>
          <button type="button" onClick={() => void loadSettings()} disabled={isLoading || isSaving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw className="h-4 w-4" />Refresh
          </button>
        </div>
      </form>

      <TinyPesaSettingsCard />

      <MarketplaceServiceModeration onModerated={() => setAuditRefreshTrigger(value => value + 1)} />
      <MarketplaceAdminOperations onAuditChanged={() => setAuditRefreshTrigger(value => value + 1)} />
      <MarketplaceReviewModeration auditRefreshTrigger={auditRefreshTrigger} />

      <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
        <strong>Payments are deferred.</strong> Service requests currently do not collect money or create seller earnings. This setting is saved for the later checkout integration; it is not applied to unpaid requests.
      </aside>
    </section>
  );
};
