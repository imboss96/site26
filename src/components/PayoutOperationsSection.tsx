import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Clock, RefreshCw, Send, Wallet } from 'lucide-react';
import { approvePayoutRequest, fetchPendingPayoutRequests } from '../lib/mpesaPayoutService';
import {
  AdminApplicationFeePayment,
  fetchAdminApplicationFeePayments,
  refundApplicationFeePayment
} from '../lib/applicationFeeService';

type PayoutRow = {
  id: string;
  tester_id: string;
  amount: number;
  method: string;
  destination_account: string;
  status: string;
  transaction_ref: string;
  requested_at: string;
  exchange_rate?: number | null;
  exchange_rate_source?: string | null;
  exchange_rate_at?: string | null;
  kes_amount?: number | null;
  tester?: { id: string; name: string; email: string; profile_data?: Record<string, unknown> } | null;
};

export const PayoutOperationsSection: React.FC = () => {
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [approvedAmounts, setApprovedAmounts] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [feePayments, setFeePayments] = useState<AdminApplicationFeePayment[]>([]);
  const [isLoadingFeePayments, setIsLoadingFeePayments] = useState(true);
  const [feeBusyId, setFeeBusyId] = useState<string | null>(null);
  const [feeError, setFeeError] = useState('');
  const [feeNotice, setFeeNotice] = useState('');

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const rows = await fetchPendingPayoutRequests() as PayoutRow[];
      setPayouts(rows);
      setApprovedAmounts((current) => Object.fromEntries(rows.map((row) => [
        row.id,
        current[row.id] || String(row.kes_amount || '')
      ])));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load payout requests.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const refreshFeePayments = useCallback(async () => {
    setIsLoadingFeePayments(true);
    setFeeError('');
    try {
      setFeePayments(await fetchAdminApplicationFeePayments());
    } catch (loadError) {
      setFeeError(loadError instanceof Error ? loadError.message : 'Unable to load application fee payments.');
    } finally {
      setIsLoadingFeePayments(false);
    }
  }, []);

  useEffect(() => {
    void refreshFeePayments();
  }, [refreshFeePayments]);

  const approve = async (payout: PayoutRow) => {
    setError('');
    setNotice('');
    setBusyId(payout.id);
    try {
      const amount = payout.method === 'Safaricom M-Pesa'
        ? Number(approvedAmounts[payout.id])
        : undefined;
      await approvePayoutRequest(payout.id, amount);
      setNotice(payout.method === 'Safaricom M-Pesa'
        ? 'Payout submitted to Safaricom. It will remain processing until Safaricom confirms the result.'
        : 'Payout submitted to PayPal. It will remain processing until PayPal confirms the result.');
      await refresh();
    } catch (approveError) {
      setError(approveError instanceof Error ? approveError.message : 'Unable to approve this payout.');
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const refundFee = async (payment: AdminApplicationFeePayment) => {
    if (!window.confirm(`Send a refund of KES ${payment.amount_kes} to ${payment.phone_number}?`)) return;
    setFeeError('');
    setFeeNotice('');
    setFeeBusyId(payment.id);
    try {
      await refundApplicationFeePayment(payment.id);
      setFeeNotice('Refund submitted to Safaricom. It will remain processing until Safaricom confirms the transfer.');
      await refreshFeePayments();
    } catch (refundError) {
      setFeeError(refundError instanceof Error ? refundError.message : 'Unable to submit the refund.');
      await refreshFeePayments();
    } finally {
      setFeeBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-700">Finance operations</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950">Payout review</h1>
          <p className="mt-1 text-sm text-slate-600">Review and authorize tester withdrawals through PayPal or M-Pesa.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            void refresh();
            void refreshFeePayments();
          }}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </header>

      <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>Verify the recipient before authorizing. M-Pesa transfers require confirming the KES amount. PayPal and Safaricom requests stay processing until the provider confirms their result; do not retry an ambiguous transfer before reconciling it with the provider.</p>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading payout requests…</div>
      ) : payouts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Wallet className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-3 font-semibold text-slate-800">No payout requests need review</p>
          <p className="mt-1 text-sm text-slate-500">New tester requests will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {payouts.map((payout) => (
            <article key={payout.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              {payout.method !== 'Safaricom M-Pesa' && payout.method !== 'PayPal' && (
                <p role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  This is a legacy payout method that is no longer supported. It cannot be submitted through Trainluna.
                </p>
              )}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-slate-950">{payout.tester?.name || 'Tester'}</h2>
                    <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold uppercase text-amber-800">Pending review</span>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700">{payout.method}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{payout.tester?.email || 'No profile email'}</p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">{payout.transaction_ref} · {new Date(payout.requested_at).toLocaleString()}</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-slate-950">${Number(payout.amount).toFixed(2)} USD</p>
                  <p className="mt-1 text-xs text-slate-600">Recipient: <span className="font-semibold">{payout.destination_account}</span></p>
                </div>
              </div>

              {payout.method === 'Safaricom M-Pesa' && (
                <div className="mt-4 grid gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div>
                    <label htmlFor={`kes-amount-${payout.id}`} className="mb-1 block text-xs font-bold text-emerald-950">Confirm payout amount (KES)</label>
                    <input
                      id={`kes-amount-${payout.id}`}
                      type="number"
                      min="1"
                      step="1"
                      value={approvedAmounts[payout.id] || ''}
                      onChange={(event) => setApprovedAmounts((current) => ({ ...current, [payout.id]: event.target.value }))}
                      className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold text-slate-950 outline-none focus:ring-2 focus:ring-emerald-200"
                    />
                    <p className="mt-1 text-[11px] text-emerald-900">
                      Indicative: KES {Number(payout.kes_amount || 0).toLocaleString()} at {Number(payout.exchange_rate || 0).toFixed(4)} KES/USD
                      {payout.exchange_rate_source ? ` · ${payout.exchange_rate_source}` : ''}
                    </p>
                    {payout.exchange_rate_at && <p className="mt-1 text-[10px] text-emerald-800">Rate timestamp: {new Date(payout.exchange_rate_at).toLocaleString()}</p>}
                  </div>
                  <p className="max-w-xs text-[11px] leading-5 text-emerald-950">The approved amount is the amount submitted to Safaricom and may differ from the indicative quote.</p>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500"><Clock className="h-3.5 w-3.5" /> Funds are reserved while a request is pending or processing.</p>
                <button
                  type="button"
                  onClick={() => void approve(payout)}
                  disabled={
                    busyId === payout.id
                    || (payout.method !== 'Safaricom M-Pesa' && payout.method !== 'PayPal')
                    || (payout.method === 'Safaricom M-Pesa' && (!Number.isInteger(Number(approvedAmounts[payout.id])) || Number(approvedAmounts[payout.id]) < 1))
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busyId === payout.id ? <Clock className="h-4 w-4 animate-pulse" /> : <Send className="h-4 w-4" />}
                  {busyId === payout.id
                    ? 'Processing…'
                    : payout.method === 'Safaricom M-Pesa'
                      ? 'Approve & send via M-Pesa'
                      : payout.method === 'PayPal'
                        ? 'Approve & send via PayPal'
                        : 'Unsupported method'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="space-y-4 border-t border-slate-200 pt-6">
        <div>
          <h2 className="text-xl font-bold text-slate-950">Historical project application payments</h2>
          <p className="mt-1 text-sm text-slate-600">Project applications are now free. Review legacy M-Pesa payments here and manually refund eligible transactions.</p>
        </div>
        {feeError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{feeError}</div>}
        {feeNotice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{feeNotice}</div>}
        {isLoadingFeePayments ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading historical application payments…</div>
        ) : feePayments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">No historical application-fee payments have been recorded.</div>
        ) : (
          <div className="space-y-3">
            {feePayments.map((payment) => {
              const canRefund = ['paid', 'applied', 'refund_pending'].includes(payment.status)
                && !['processing', 'completed'].includes(payment.refund_status);
              return (
                <article key={payment.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-950">{payment.tester_name}</h3>
                        <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase text-slate-700">{payment.status.replaceAll('_', ' ')}</span>
                        <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold uppercase text-amber-900">Refund: {payment.refund_status.replaceAll('_', ' ')}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-700">{payment.project_title} · {payment.tester_email || payment.tester_id}</p>
                      <p className="mt-1 font-mono text-[11px] text-slate-500">{payment.phone_number} · {payment.mpesa_receipt || new Date(payment.created_at).toLocaleString()}</p>
                      {payment.refund_failure_reason && <p className="mt-2 text-xs text-rose-700">Last refund error: {payment.refund_failure_reason}</p>}
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-slate-950">KES {Number(payment.amount_kes).toLocaleString()}</p>
                      {canRefund && (
                        <button
                          type="button"
                          onClick={() => void refundFee(payment)}
                          disabled={feeBusyId === payment.id}
                          className="mt-2 inline-flex items-center gap-2 rounded-lg bg-amber-700 px-3 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {feeBusyId === payment.id ? <Clock className="h-4 w-4 animate-pulse" /> : <Send className="h-4 w-4" />}
                          {feeBusyId === payment.id ? 'Submitting…' : 'Refund via M-Pesa'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
