import { useCallback, useEffect, useState } from 'react';
import { EyeOff, LoaderCircle, RefreshCw, ShieldCheck, X } from 'lucide-react';
import {
  fetchMarketplaceAdminAuditLog,
  fetchMarketplaceReviewReports,
  moderateMarketplaceReviewReport
} from '../lib/freelancerMarketplaceService';
import type {
  MarketplaceAdminAuditEntry,
  MarketplaceReviewModerationDecision,
  MarketplaceReviewReport
} from '../lib/freelancerMarketplaceService';

type MarketplaceReviewModerationProps = {
  auditRefreshTrigger?: number;
};

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

export default function MarketplaceReviewModeration({ auditRefreshTrigger = 0 }: MarketplaceReviewModerationProps) {
  const [reports, setReports] = useState<MarketplaceReviewReport[]>([]);
  const [auditEntries, setAuditEntries] = useState<MarketplaceAdminAuditEntry[]>([]);
  const [adminReasons, setAdminReasons] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [reportOffset, setReportOffset] = useState(0);
  const [hasMoreReports, setHasMoreReports] = useState(false);
  const [actingReportId, setActingReportId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadMoreError, setLoadMoreError] = useState('');
  const [auditError, setAuditError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const loadModerationData = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    setAuditError('');
    const [reportsResult, auditResult] = await Promise.allSettled([
      fetchMarketplaceReviewReports(),
      fetchMarketplaceAdminAuditLog()
    ]);

    if (reportsResult.status === 'fulfilled') {
      setReports(reportsResult.value);
      setReportOffset(reportsResult.value.length);
      setHasMoreReports(reportsResult.value.length === 50);
    } else {
      console.error('Marketplace review reports could not be loaded:', reportsResult.reason);
      setLoadError('Marketplace review reports could not be loaded. Please try again later.');
    }

    if (auditResult.status === 'fulfilled') {
      setAuditEntries(auditResult.value);
    } else {
      console.error('Marketplace audit history could not be loaded:', auditResult.reason);
      setAuditError('Marketplace audit history could not be loaded. Please try again later.');
    }

    setIsLoading(false);
  }, []);

  async function loadMoreReports() {
    setIsLoadingMore(true);
    setLoadMoreError('');
    try {
      const nextReports = await fetchMarketplaceReviewReports(50, reportOffset);
      setReports(current => [...current, ...nextReports]);
      setReportOffset(current => current + nextReports.length);
      setHasMoreReports(nextReports.length === 50);
    } catch (error) {
      console.error('Additional marketplace review reports could not be loaded:', error);
      setLoadMoreError('More review reports could not be loaded. Please try again.');
    } finally {
      setIsLoadingMore(false);
    }
  }

  useEffect(() => {
    void loadModerationData();
  }, [loadModerationData]);

  useEffect(() => {
    if (auditRefreshTrigger === 0) return;
    let isCurrent = true;
    void fetchMarketplaceAdminAuditLog().then(entries => {
      if (!isCurrent) return;
      setAuditEntries(entries);
      setAuditError('');
    }).catch(error => {
      if (!isCurrent) return;
      console.error('Marketplace audit history could not be refreshed:', error);
      setAuditError('The moderation action was saved, but the audit history could not be refreshed.');
    });
    return () => {
      isCurrent = false;
    };
  }, [auditRefreshTrigger]);

  async function handleDecision(report: MarketplaceReviewReport, decision: MarketplaceReviewModerationDecision) {
    const reason = (adminReasons[report.id] || '').trim();
    if (reason.length < 10) {
      setActionError('Enter an administrator reason with at least 10 characters.');
      return;
    }

    setActingReportId(report.id);
    setActionError('');
    setNotice('');
    try {
      await moderateMarketplaceReviewReport(report.id, decision, reason);
    } catch (error) {
      console.error('Marketplace review report could not be moderated:', error);
      setActionError('The moderation decision could not be saved. Please try again.');
      setActingReportId(null);
      return;
    }

    setReports(current => current.filter(item => item.id !== report.id));
    setReportOffset(current => Math.max(current - 1, 0));
    setAdminReasons(current => {
      const next = { ...current };
      delete next[report.id];
      return next;
    });
    setNotice(decision === 'hide_review' ? 'Review hidden and report resolved.' : 'Report dismissed.');
    setActingReportId(null);

    try {
      setAuditEntries(await fetchMarketplaceAdminAuditLog());
      setAuditError('');
    } catch (error) {
      console.error('Marketplace audit history could not be refreshed:', error);
      setAuditError('The moderation action was saved, but the audit history could not be refreshed.');
    }
  }

  return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">
          <ShieldCheck className="h-4 w-4" /> Phase 12
        </p>
        <h2 className="mt-1 text-xl font-black text-slate-900">Review moderation and audit history</h2>
        <p className="mt-1 text-sm text-slate-600">Decisions require a reason and are recorded with the administrator and before/after status.</p>
      </div>
      <button type="button" onClick={() => void loadModerationData()} disabled={isLoading} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
        <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
      </button>
    </header>

    {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
    {actionError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{actionError}</p>}
    {loadError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{loadError}</p>}

    <div>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-bold text-slate-900">Open review reports</h3>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">{reports.length} loaded</span>
      </div>
      {isLoading ? <p className="mt-3 text-sm text-slate-500">Loading reports...</p>
        : loadError ? <p className="mt-3 text-sm text-slate-500">Refresh the queue after resolving the loading issue.</p>
          : reports.length === 0 ? <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">There are no open review reports.</p>
            : <div className="mt-3 space-y-3">{reports.map(report => <article key={report.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h4 className="font-bold text-slate-900">{report.service_title}</h4>
                  <p className="mt-1 text-xs text-slate-500">Reported {formatDate(report.reported_at)} · Review status: {report.review_status}</p>
                </div>
                <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-bold text-amber-900">{report.rating}/5 stars</span>
              </div>
              <blockquote className="mt-3 rounded-lg bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">{report.review_body}</blockquote>
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-slate-500">Report reason</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{report.report_reason}</p>
              <label className="mt-4 block text-xs font-bold text-slate-700">
                Administrator decision reason
                <textarea
                  value={adminReasons[report.id] || ''}
                  onChange={event => setAdminReasons(current => ({ ...current, [report.id]: event.target.value }))}
                  minLength={10}
                  maxLength={2000}
                  rows={2}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-emerald-500"
                  placeholder="Explain why this report is being hidden or dismissed."
                />
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleDecision(report, 'hide_review')}
                  disabled={actingReportId !== null || isLoadingMore || (adminReasons[report.id] || '').trim().length < 10}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <EyeOff className="h-4 w-4" /> Hide review and resolve report
                </button>
                <button
                  type="button"
                  onClick={() => void handleDecision(report, 'dismiss_report')}
                  disabled={actingReportId !== null || isLoadingMore || (adminReasons[report.id] || '').trim().length < 10}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X className="h-4 w-4" /> Dismiss report
                </button>
                {actingReportId === report.id && <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" /> Saving decision...</span>}
              </div>
            </article>)}</div>}
      {loadMoreError && <p role="alert" className="mt-3 text-sm text-rose-700">{loadMoreError}</p>}
      {hasMoreReports && !loadError && <button type="button" onClick={() => void loadMoreReports()} disabled={isLoadingMore || isLoading || actingReportId !== null} className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
        {isLoadingMore ? 'Loading more reports...' : 'Load more reports'}
      </button>}
    </div>

    <div className="border-t border-slate-100 pt-4">
      <h3 className="font-bold text-slate-900">Recent marketplace admin activity</h3>
      {auditError && <p role="alert" className="mt-2 text-sm text-amber-800">{auditError}</p>}
      {auditError ? null : auditEntries.length === 0
        ? <p className="mt-3 text-sm text-slate-500">No marketplace moderation decisions have been recorded yet.</p>
        : <ol className="mt-3 space-y-2">{auditEntries.map(entry => <li key={entry.id} className="rounded-xl bg-slate-50 p-3">
          <div className="flex flex-wrap justify-between gap-2">
            <p className="text-sm font-bold text-slate-800">{entry.action.replaceAll('_', ' ')}</p>
            <time className="text-xs text-slate-500">{formatDate(entry.created_at)}</time>
          </div>
          <p className="mt-1 break-all text-xs text-slate-500">{entry.target_type} · {entry.target_id} · actor {entry.actor_id}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{entry.reason}</p>
          <details className="mt-2 text-xs text-slate-600">
            <summary className="cursor-pointer font-semibold">View before and after values</summary>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-white p-2">{JSON.stringify({ previous: entry.previous_value, next: entry.new_value }, null, 2)}</pre>
          </details>
        </li>)}</ol>}
    </div>
  </section>;
}
