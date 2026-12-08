import { useEffect, useState } from 'react';
import { Check, EyeOff, LoaderCircle, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import {
  fetchMarketplaceAdminAnalytics,
  fetchMarketplaceAdminCategories,
  fetchMarketplaceAdminDeliveryFiles,
  fetchMarketplaceAdminDisputes,
  fetchMarketplaceAdminOrders,
  fetchMarketplaceAdminSellers,
  fetchMarketplaceServiceReports,
  hideMarketplaceAdminDeliveryFile,
  moderateMarketplaceServiceReport,
  resolveMarketplaceAdminDispute,
  saveMarketplaceAdminCategory,
  updateMarketplaceAdminSeller
} from '../lib/freelancerMarketplaceService';
import type {
  MarketplaceAdminAnalytics,
  MarketplaceAdminCategory,
  MarketplaceAdminDeliveryFile,
  MarketplaceAdminDispute,
  MarketplaceAdminOrder,
  MarketplaceAdminSeller,
  MarketplaceOrderStatus,
  MarketplacePayment,
  MarketplaceServiceReport
} from '../lib/freelancerMarketplaceService';

type Props = { onAuditChanged: () => void };
type SellerEdit = {
  verifiedIdentity: boolean;
  verifiedSkills: boolean;
  moderationStatus: MarketplaceAdminSeller['moderation_status'];
  sellerLevelOverride: MarketplaceAdminSeller['seller_level_override'];
  reason: string;
};
type CategoryEdit = { name: string; isActive: boolean; reason: string };

const orderStatuses: MarketplaceOrderStatus[] = [
  'awaiting_payment', 'paid', 'accepted', 'in_progress', 'delivered',
  'revision_requested', 'completed', 'cancelled', 'disputed', 'refunded'
];
const paymentStatuses: MarketplacePayment['status'][] = ['pending', 'initiating', 'paid', 'failed', 'expired', 'refunded'];
const sellerLevels: NonNullable<MarketplaceAdminSeller['seller_level_override']>[] = [
  'New Seller', 'Rising Seller', 'Top Rated', 'Expert Seller'
];

const formatDate = (value: string) => new Date(value).toLocaleString();
const formatAmount = (value: number | string, currency: string) =>
  `${currency} ${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const prettify = (value: string) => value.replaceAll('_', ' ');

export default function MarketplaceAdminOperations({ onAuditChanged }: Props) {
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const [analytics, setAnalytics] = useState<MarketplaceAdminAnalytics | null>(null);
  const [analyticsError, setAnalyticsError] = useState('');
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  const [serviceReports, setServiceReports] = useState<MarketplaceServiceReport[]>([]);
  const [serviceReportsOffset, setServiceReportsOffset] = useState(0);
  const [hasMoreServiceReports, setHasMoreServiceReports] = useState(false);
  const [reportReasons, setReportReasons] = useState<Record<string, string>>({});
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState('');
  const [reportsNotice, setReportsNotice] = useState('');
  const [actingReportId, setActingReportId] = useState<string | null>(null);

  const [sellers, setSellers] = useState<MarketplaceAdminSeller[]>([]);
  const [sellerSearch, setSellerSearch] = useState('');
  const [sellerEdits, setSellerEdits] = useState<Record<string, SellerEdit>>({});
  const [sellerOffset, setSellerOffset] = useState(0);
  const [hasMoreSellers, setHasMoreSellers] = useState(false);
  const [sellersLoading, setSellersLoading] = useState(false);
  const [sellersError, setSellersError] = useState('');
  const [sellerNotice, setSellerNotice] = useState('');
  const [actingSellerId, setActingSellerId] = useState<string | null>(null);

  const [orders, setOrders] = useState<MarketplaceAdminOrder[]>([]);
  const [ordersOffset, setOrdersOffset] = useState(0);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatus, setOrderStatus] = useState<MarketplaceOrderStatus | ''>('');
  const [paymentStatus, setPaymentStatus] = useState<MarketplacePayment['status'] | ''>('');
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');

  const [disputes, setDisputes] = useState<MarketplaceAdminDispute[]>([]);
  const [disputesOffset, setDisputesOffset] = useState(0);
  const [hasMoreDisputes, setHasMoreDisputes] = useState(false);
  const [disputeResolutions, setDisputeResolutions] = useState<Record<string, string>>({});
  const [disputeRefunds, setDisputeRefunds] = useState<Record<string, string>>({});
  const [disputesLoading, setDisputesLoading] = useState(true);
  const [disputesError, setDisputesError] = useState('');
  const [disputesNotice, setDisputesNotice] = useState('');
  const [actingDisputeId, setActingDisputeId] = useState<string | null>(null);

  const [files, setFiles] = useState<MarketplaceAdminDeliveryFile[]>([]);
  const [filesOffset, setFilesOffset] = useState(0);
  const [hasMoreFiles, setHasMoreFiles] = useState(false);
  const [fileReasons, setFileReasons] = useState<Record<string, string>>({});
  const [filesLoading, setFilesLoading] = useState(true);
  const [filesError, setFilesError] = useState('');
  const [actingFileId, setActingFileId] = useState<string | null>(null);

  const [categories, setCategories] = useState<MarketplaceAdminCategory[]>([]);
  const [categoryEdits, setCategoryEdits] = useState<Record<string, CategoryEdit>>({});
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryReason, setNewCategoryReason] = useState('');
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [categoriesNotice, setCategoriesNotice] = useState('');
  const [actingCategoryId, setActingCategoryId] = useState<string | null>(null);

  async function loadAnalytics() {
    setAnalyticsLoading(true);
    setAnalyticsError('');
    try {
      setAnalytics(await fetchMarketplaceAdminAnalytics(analyticsDays));
    } catch (error) {
      console.error('Marketplace admin analytics could not be loaded:', error);
      setAnalyticsError('Marketplace analytics could not be loaded. Please try again later.');
    } finally {
      setAnalyticsLoading(false);
    }
  }

  async function loadServiceReports(append = false) {
    setReportsLoading(true);
    setReportsError('');
    try {
      const rows = await fetchMarketplaceServiceReports(50, append ? serviceReportsOffset : 0);
      setServiceReports(current => append ? [...current, ...rows] : rows);
      setServiceReportsOffset(append ? serviceReportsOffset + rows.length : rows.length);
      setHasMoreServiceReports(rows.length === 50);
    } catch (error) {
      console.error('Marketplace service reports could not be loaded:', error);
      setReportsError('Service reports could not be loaded. Please try again later.');
    } finally {
      setReportsLoading(false);
    }
  }

  async function loadSellers(search = sellerSearch, append = false) {
    setSellersLoading(true);
    setSellersError('');
    setSellerNotice('');
    try {
      const rows = await fetchMarketplaceAdminSellers(search, 50, append ? sellerOffset : 0);
      setSellers(current => append ? [...current, ...rows] : rows);
      setSellerOffset(append ? sellerOffset + rows.length : rows.length);
      setHasMoreSellers(rows.length === 50);
      const edits = Object.fromEntries(rows.map(seller => [seller.seller_id, {
        verifiedIdentity: seller.verified_identity,
        verifiedSkills: seller.verified_skills,
        moderationStatus: seller.moderation_status,
        sellerLevelOverride: seller.seller_level_override,
        reason: ''
      }]));
      setSellerEdits(current => append ? { ...current, ...edits } : edits);
    } catch (error) {
      console.error('Marketplace seller trust records could not be loaded:', error);
      setSellersError('Seller trust records could not be loaded. Please try again.');
    } finally {
      setSellersLoading(false);
    }
  }

  async function loadOrders(append = false) {
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const rows = await fetchMarketplaceAdminOrders({
        search: orderSearch,
        orderStatus,
        paymentStatus,
        limit: 50,
        offset: append ? ordersOffset : 0
      });
      setOrders(current => append ? [...current, ...rows] : rows);
      setOrdersOffset(append ? ordersOffset + rows.length : rows.length);
      setHasMoreOrders(rows.length === 50);
    } catch (error) {
      console.error('Marketplace order and payment search failed:', error);
      setOrdersError('Orders and payment records could not be loaded. Please refine the search or try again.');
    } finally {
      setOrdersLoading(false);
    }
  }

  async function loadDisputes(append = false) {
    setDisputesLoading(true);
    setDisputesError('');
    try {
      const rows = await fetchMarketplaceAdminDisputes(50, append ? disputesOffset : 0);
      setDisputes(current => append ? [...current, ...rows] : rows);
      setDisputesOffset(append ? disputesOffset + rows.length : rows.length);
      setHasMoreDisputes(rows.length === 50);
    } catch (error) {
      console.error('Marketplace disputes could not be loaded:', error);
      setDisputesError('Marketplace disputes could not be loaded. Please try again later.');
    } finally {
      setDisputesLoading(false);
    }
  }

  async function loadDeliveryFiles(append = false) {
    setFilesLoading(true);
    setFilesError('');
    try {
      const rows = await fetchMarketplaceAdminDeliveryFiles(50, append ? filesOffset : 0);
      setFiles(current => append ? [...current, ...rows] : rows);
      setFilesOffset(append ? filesOffset + rows.length : rows.length);
      setHasMoreFiles(rows.length === 50);
    } catch (error) {
      console.error('Marketplace delivery files could not be loaded:', error);
      setFilesError('Marketplace delivery files could not be loaded. Please try again later.');
    } finally {
      setFilesLoading(false);
    }
  }

  async function loadCategories() {
    setCategoriesLoading(true);
    setCategoriesError('');
    try {
      const rows = await fetchMarketplaceAdminCategories();
      setCategories(rows);
      setCategoryEdits(Object.fromEntries(rows.map(category => [category.category_id, {
        name: category.category_name,
        isActive: category.is_active,
        reason: ''
      }])));
    } catch (error) {
      console.error('Marketplace categories could not be loaded:', error);
      setCategoriesError('Marketplace categories could not be loaded. Please try again.');
    } finally {
      setCategoriesLoading(false);
    }
  }

  useEffect(() => {
    void loadServiceReports();
    void loadSellers('');
    void loadDisputes();
    void loadDeliveryFiles();
    void loadCategories();
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [analyticsDays]);

  async function decideServiceReport(report: MarketplaceServiceReport, decision: 'hide_service' | 'dismiss_report') {
    const reason = (reportReasons[report.report_id] || '').trim();
    if (reason.length < 10) return;
    setActingReportId(report.report_id);
    setReportsNotice('');
    setReportsError('');
    try {
      await moderateMarketplaceServiceReport(report.report_id, decision, reason);
      setServiceReports(current => current.filter(item => item.report_id !== report.report_id));
      setServiceReportsOffset(current => Math.max(current - 1, 0));
      setReportsNotice(decision === 'hide_service' ? 'Service hidden and report resolved.' : 'Service report dismissed.');
      setReportReasons(current => {
        const next = { ...current };
        delete next[report.report_id];
        return next;
      });
      onAuditChanged();
      void loadAnalytics();
    } catch (error) {
      console.error('Marketplace service report decision failed:', error);
      setReportsError('The service report decision could not be saved.');
    } finally {
      setActingReportId(null);
    }
  }

  function updateSellerEdit(sellerId: string, patch: Partial<SellerEdit>) {
    setSellerEdits(current => ({
      ...current,
      [sellerId]: { ...current[sellerId], ...patch }
    }));
  }

  async function saveSellerTrust(seller: MarketplaceAdminSeller) {
    const edit = sellerEdits[seller.seller_id];
    if (!edit || edit.reason.trim().length < 10) return;
    setActingSellerId(seller.seller_id);
    setSellersError('');
    setSellerNotice('');
    try {
      await updateMarketplaceAdminSeller({
        sellerId: seller.seller_id,
        verifiedIdentity: edit.verifiedIdentity,
        verifiedSkills: edit.verifiedSkills,
        moderationStatus: edit.moderationStatus,
        sellerLevelOverride: edit.sellerLevelOverride,
        reason: edit.reason
      });
      onAuditChanged();
      await loadSellers(sellerSearch);
      setSellerNotice(`Trust settings updated for ${seller.seller_name}.`);
      void loadAnalytics();
    } catch (error) {
      console.error('Marketplace seller trust update failed:', error);
      setSellersError('Seller trust settings could not be saved. Please try again.');
    } finally {
      setActingSellerId(null);
    }
  }

  async function resolveDispute(dispute: MarketplaceAdminDispute) {
    const resolution = (disputeResolutions[dispute.dispute_id] || '').trim();
    if (resolution.length < 10) return;
    const rawRefund = (disputeRefunds[dispute.dispute_id] || '').trim();
    let refundAmount: number | null = null;
    if (rawRefund) {
      refundAmount = Number(rawRefund);
      const remaining = Number(dispute.subtotal_amount) - Number(dispute.refunded_amount);
      if (!Number.isFinite(refundAmount) || refundAmount <= 0 || refundAmount > remaining) {
        setDisputesError(`Refund must be greater than zero and no more than ${formatAmount(remaining, dispute.currency)}.`);
        return;
      }
    }
    setActingDisputeId(dispute.dispute_id);
    setDisputesError('');
    setDisputesNotice('');
    try {
      await resolveMarketplaceAdminDispute(dispute.dispute_id, resolution, refundAmount);
      setDisputesNotice(refundAmount === null ? 'Dispute resolved without a refund.' : 'Dispute resolved and refund recorded.');
      setDisputeResolutions(current => ({ ...current, [dispute.dispute_id]: '' }));
      setDisputeRefunds(current => ({ ...current, [dispute.dispute_id]: '' }));
      onAuditChanged();
      await Promise.all([loadDisputes(), loadOrders()]);
      void loadAnalytics();
    } catch (error) {
      console.error('Marketplace dispute resolution failed:', error);
      setDisputesError('The dispute resolution could not be saved. Verify the amount and try again.');
    } finally {
      setActingDisputeId(null);
    }
  }

  async function hideDeliveryFile(file: MarketplaceAdminDeliveryFile) {
    const reason = (fileReasons[file.file_id] || '').trim();
    if (reason.length < 10) return;
    setActingFileId(file.file_id);
    setFilesError('');
    try {
      await hideMarketplaceAdminDeliveryFile(file.file_id, reason);
      setFiles(current => current.filter(item => item.file_id !== file.file_id));
      setFilesOffset(current => Math.max(current - 1, 0));
      setFileReasons(current => {
        const next = { ...current };
        delete next[file.file_id];
        return next;
      });
      onAuditChanged();
    } catch (error) {
      console.error('Marketplace delivery file could not be hidden:', error);
      setFilesError('The file moderation decision could not be saved.');
    } finally {
      setActingFileId(null);
    }
  }

  async function createCategory() {
    if (newCategoryName.trim().length < 2 || newCategoryReason.trim().length < 10) return;
    setActingCategoryId('new');
    setCategoriesError('');
    setCategoriesNotice('');
    try {
      await saveMarketplaceAdminCategory({
        categoryId: null,
        name: newCategoryName,
        isActive: true,
        reason: newCategoryReason
      });
      setNewCategoryName('');
      setNewCategoryReason('');
      setCategoriesNotice('Marketplace category created.');
      onAuditChanged();
      await loadCategories();
    } catch (error) {
      console.error('Marketplace category could not be created:', error);
      setCategoriesError('Category could not be created. Check for an existing name and try again.');
    } finally {
      setActingCategoryId(null);
    }
  }

  async function saveCategory(category: MarketplaceAdminCategory) {
    const edit = categoryEdits[category.category_id];
    if (!edit || edit.name.trim().length < 2 || edit.reason.trim().length < 10) return;
    setActingCategoryId(category.category_id);
    setCategoriesError('');
    setCategoriesNotice('');
    try {
      await saveMarketplaceAdminCategory({
        categoryId: category.category_id,
        name: edit.name,
        isActive: edit.isActive,
        reason: edit.reason
      });
      setCategoriesNotice(`Category "${edit.name}" saved.`);
      onAuditChanged();
      await loadCategories();
    } catch (error) {
      console.error('Marketplace category update failed:', error);
      setCategoriesError('Category could not be saved. Check for a duplicate name and try again.');
    } finally {
      setActingCategoryId(null);
    }
  }

  return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
    <header>
      <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-emerald-700"><ShieldCheck className="h-4 w-4" /> Phase 12</p>
      <h2 className="mt-1 text-xl font-black text-slate-900">Marketplace operations</h2>
      <p className="mt-1 text-sm text-slate-600">Trust, reports, orders, disputes, files, catalog controls, and aggregate performance.</p>
    </header>

    <section className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-bold text-slate-900">Marketplace analytics</h3><p className="mt-1 text-xs text-slate-500">Aggregate activity for the selected window; paid subtotals are before refunds.</p></div>
        <div className="flex items-center gap-2">
          <select value={analyticsDays} onChange={event => setAnalyticsDays(Number(event.target.value))} className="rounded-lg border border-slate-300 px-2 py-2 text-xs">
            <option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last 365 days</option>
          </select>
          <button type="button" onClick={() => void loadAnalytics()} disabled={analyticsLoading} className="rounded-lg border border-slate-300 p-2 text-slate-700 disabled:opacity-50" aria-label="Refresh marketplace analytics">
            <RefreshCw className={`h-4 w-4 ${analyticsLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>
      {analyticsError && <p role="alert" className="mt-3 text-sm text-rose-700">{analyticsError}</p>}
      {analyticsLoading ? <p className="mt-3 text-sm text-slate-500">Loading analytics...</p> : analytics && <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Published services', analytics.services.published],
          ['Awaiting approval', analytics.services.pending_approval],
          ['Open service reports', analytics.services.open_reports],
          ['Active seller profiles', analytics.sellers.total - analytics.sellers.suspended],
          ['Identity verified', analytics.sellers.verified_identity],
          ['Suspended sellers', analytics.sellers.suspended],
          [`Orders (${analytics.window_days}d)`, analytics.orders.in_window],
          ['Open disputes', analytics.orders.open_disputes],
          [`Views (${analytics.window_days}d)`, analytics.discovery.views],
          [`Impressions (${analytics.window_days}d)`, analytics.discovery.impressions],
          [`Saves (${analytics.window_days}d)`, analytics.discovery.saves],
          [`Messages (${analytics.window_days}d)`, analytics.discovery.messages]
        ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3">
          <p className="text-[11px] font-semibold text-slate-500">{label}</p><p className="mt-1 text-lg font-black text-slate-900">{value}</p>
        </div>)}
        <div className="rounded-lg bg-slate-50 p-3 sm:col-span-2 lg:col-span-4">
          <p className="text-[11px] font-semibold text-slate-500">Paid order subtotals before refunds</p>
          <p className="mt-1 text-sm font-bold text-slate-900">{analytics.orders.paid_subtotal_by_currency.length
            ? analytics.orders.paid_subtotal_by_currency.map(item => formatAmount(item.amount, item.currency)).join(' · ')
            : 'No paid marketplace orders in this window.'}</p>
        </div>
      </div>}
    </section>

    <section className="rounded-xl border border-slate-200 p-4">
      <div className="flex items-center justify-between gap-3">
        <div><h3 className="font-bold text-slate-900">Service reports</h3><p className="mt-1 text-xs text-slate-500">Hide a reported listing or dismiss the report; both decisions require an audit reason.</p></div>
        <button type="button" onClick={() => void loadServiceReports()} disabled={reportsLoading} className="rounded-lg border border-slate-300 p-2 text-slate-700 disabled:opacity-50" aria-label="Refresh service reports"><RefreshCw className={`h-4 w-4 ${reportsLoading ? 'animate-spin' : ''}`} /></button>
      </div>
      {reportsNotice && <p role="status" className="mt-3 text-sm text-emerald-700">{reportsNotice}</p>}
      {reportsError && <p role="alert" className="mt-3 text-sm text-rose-700">{reportsError}</p>}
      {reportsLoading ? <p className="mt-3 text-sm text-slate-500">Loading service reports...</p>
        : serviceReports.length === 0 ? <p className="mt-3 text-sm text-slate-500">No open service reports.</p>
          : <div className="mt-3 space-y-3">{serviceReports.map(report => <article key={report.report_id} className="rounded-lg bg-slate-50 p-3">
            <div className="flex flex-wrap justify-between gap-2"><p className="font-bold text-slate-900">{report.service_title}</p><time className="text-xs text-slate-500">{formatDate(report.reported_at)}</time></div>
            <p className="mt-1 text-xs text-slate-500">{report.service_category} · Seller {report.seller_name} · Reporter {report.reporter_id}</p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{report.report_reason}</p>
            <label className="mt-3 block text-xs font-bold text-slate-700">Administrator reason
              <textarea rows={2} maxLength={2000} value={reportReasons[report.report_id] || ''} onChange={event => setReportReasons(current => ({ ...current, [report.report_id]: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
            </label>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => void decideServiceReport(report, 'hide_service')} disabled={actingReportId !== null || (reportReasons[report.report_id] || '').trim().length < 10} className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><EyeOff className="h-4 w-4" /> Hide service</button>
              <button type="button" onClick={() => void decideServiceReport(report, 'dismiss_report')} disabled={actingReportId !== null || (reportReasons[report.report_id] || '').trim().length < 10} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50"><X className="h-4 w-4" /> Dismiss report</button>
              {actingReportId === report.report_id && <LoaderCircle className="h-4 w-4 animate-spin text-slate-500" />}
            </div>
          </article>)}{hasMoreServiceReports && <button type="button" onClick={() => void loadServiceReports(true)} disabled={reportsLoading} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">{reportsLoading ? 'Loading...' : 'Load more reports'}</button>}</div>}
    </section>

    <section className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="font-bold text-slate-900">Seller verification, suspension, and level overrides</h3><p className="mt-1 text-xs text-slate-500">Verify only after checking evidence through your approved process. Changes require an audit reason.</p></div>
        <form onSubmit={event => { event.preventDefault(); void loadSellers(sellerSearch); }} className="flex gap-2">
          <input value={sellerSearch} onChange={event => setSellerSearch(event.target.value)} placeholder="Name, email, or seller ID" className="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <button type="submit" disabled={sellersLoading} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50"><Search className="h-4 w-4" /> Search</button>
        </form>
      </div>
      {sellerNotice && <p role="status" className="mt-3 text-sm text-emerald-700">{sellerNotice}</p>}
      {sellersError && <p role="alert" className="mt-3 text-sm text-rose-700">{sellersError}</p>}
      {sellersLoading ? <p className="mt-3 text-sm text-slate-500">Loading sellers...</p>
        : sellers.length === 0 ? <p className="mt-3 text-sm text-slate-500">No seller profiles matched.</p>
          : <div className="mt-3 space-y-3">{sellers.map(seller => {
            const edit = sellerEdits[seller.seller_id];
            if (!edit) return null;
            return <article key={seller.seller_id} className="rounded-lg bg-slate-50 p-3">
              <div className="flex flex-wrap justify-between gap-2">
                <div><p className="font-bold text-slate-900">{seller.seller_name}</p><p className="text-xs text-slate-500">{seller.seller_email || seller.seller_id} · {seller.completed_order_count} completed · {seller.average_rating ?? 'No rating'}</p></div>
                <p className="text-xs text-slate-500">Current level: {seller.seller_level}</p>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={edit.verifiedIdentity} onChange={event => updateSellerEdit(seller.seller_id, { verifiedIdentity: event.target.checked })} /> Identity verified</label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={edit.verifiedSkills} onChange={event => updateSellerEdit(seller.seller_id, { verifiedSkills: event.target.checked })} /> Skills verified</label>
                <label className="text-xs font-semibold text-slate-700">Account state
                  <select value={edit.moderationStatus} onChange={event => updateSellerEdit(seller.seller_id, { moderationStatus: event.target.value as SellerEdit['moderationStatus'] })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 font-normal">
                    <option value="active">Active</option><option value="warning">Warning</option><option value="suspended">Suspended</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">Seller level override
                  <select value={edit.sellerLevelOverride || ''} onChange={event => updateSellerEdit(seller.seller_id, { sellerLevelOverride: (event.target.value || null) as SellerEdit['sellerLevelOverride'] })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 font-normal">
                    <option value="">Automatic level</option>{sellerLevels.map(level => <option key={level} value={level}>{level}</option>)}
                  </select>
                </label>
              </div>
              {Array.isArray(seller.certifications) && seller.certifications.length > 0 && <details className="mt-2 text-xs text-slate-600"><summary className="cursor-pointer font-semibold">Seller certification details</summary><pre className="mt-1 overflow-x-auto rounded bg-white p-2">{JSON.stringify(seller.certifications, null, 2)}</pre></details>}
              <label className="mt-3 block text-xs font-bold text-slate-700">Administrator reason
                <textarea rows={2} maxLength={2000} value={edit.reason} onChange={event => updateSellerEdit(seller.seller_id, { reason: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
              </label>
              <button type="button" onClick={() => void saveSellerTrust(seller)} disabled={actingSellerId !== null || edit.reason.trim().length < 10} className="mt-2 inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-700 disabled:opacity-100">
                {actingSellerId === seller.seller_id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save seller controls
              </button>
              {edit.reason.trim().length < 10 && <p className="mt-1 text-[11px] text-slate-600">Enter an administrator reason of at least 10 characters to enable saving.</p>}
            </article>;
          })}{hasMoreSellers && <button type="button" onClick={() => void loadSellers(sellerSearch, true)} disabled={sellersLoading} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">{sellersLoading ? 'Loading...' : 'Load more sellers'}</button>}</div>}
    </section>

    <section className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-bold text-slate-900">Order and payment search</h3><p className="mt-1 text-xs text-slate-500">Search order ID, users, service title, payment reference, receipt, or phone number.</p></div>
        <form onSubmit={event => { event.preventDefault(); void loadOrders(); }} className="flex flex-wrap gap-2">
          <input value={orderSearch} onChange={event => setOrderSearch(event.target.value)} placeholder="Search marketplace orders" className="min-w-[220px] rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <select value={orderStatus} onChange={event => setOrderStatus(event.target.value as MarketplaceOrderStatus | '')} className="rounded-lg border border-slate-300 px-2 py-2 text-xs">
            <option value="">All order statuses</option>{orderStatuses.map(status => <option key={status} value={status}>{prettify(status)}</option>)}
          </select>
          <select value={paymentStatus} onChange={event => setPaymentStatus(event.target.value as MarketplacePayment['status'] | '')} className="rounded-lg border border-slate-300 px-2 py-2 text-xs">
            <option value="">All payment statuses</option>{paymentStatuses.map(status => <option key={status} value={status}>{prettify(status)}</option>)}
          </select>
          <button type="submit" disabled={ordersLoading} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50"><Search className="h-4 w-4" /> Search</button>
        </form>
      </div>
      {ordersError && <p role="alert" className="mt-3 text-sm text-rose-700">{ordersError}</p>}
      {ordersLoading ? <p className="mt-3 text-sm text-slate-500">Searching orders and payments...</p>
        : orders.length === 0 ? <p className="mt-3 text-sm text-slate-500">Run a search to view matching records (up to 50 at a time).</p>
          : <div className="mt-3 space-y-2">{orders.map(order => <article key={order.order_id} className="rounded-lg bg-slate-50 p-3">
            <div className="flex flex-wrap justify-between gap-2"><p className="font-bold text-slate-900">{order.service_title}</p><p className="text-xs font-semibold text-slate-700">{prettify(order.order_status)} · {order.payment_status ? prettify(order.payment_status) : 'no payment record'}</p></div>
            <p className="mt-1 break-all text-[11px] text-slate-500">Order {order.order_id} · Buyer {order.buyer_name} · Seller {order.seller_name}</p>
            <p className="mt-1 text-xs text-slate-600">{formatAmount(order.subtotal_amount, order.currency)} · {order.package_tier} × {order.quantity} · {order.payment_reference || 'No payment reference'}</p>
            <time className="mt-1 block text-[11px] text-slate-400">{formatDate(order.created_at)}</time>
          </article>)}{hasMoreOrders && <button type="button" onClick={() => void loadOrders(true)} disabled={ordersLoading} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">{ordersLoading ? 'Loading...' : 'Load more orders'}</button>}</div>}
    </section>

    <section className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-bold text-slate-900">Disputes and refunds</h3><p className="mt-1 text-xs text-slate-500">Refund amounts are cumulative-capped at the order subtotal and every resolution is audited.</p></div>
        <button type="button" onClick={() => void loadDisputes()} disabled={disputesLoading} className="rounded-lg border border-slate-300 p-2 text-slate-700 disabled:opacity-50" aria-label="Refresh disputes"><RefreshCw className={`h-4 w-4 ${disputesLoading ? 'animate-spin' : ''}`} /></button>
      </div>
      {disputesNotice && <p role="status" className="mt-3 text-sm text-emerald-700">{disputesNotice}</p>}
      {disputesError && <p role="alert" className="mt-3 text-sm text-rose-700">{disputesError}</p>}
      {disputesLoading ? <p className="mt-3 text-sm text-slate-500">Loading disputes...</p>
        : disputes.length === 0 ? <p className="mt-3 text-sm text-slate-500">No marketplace disputes.</p>
          : <div className="mt-3 space-y-3">{disputes.map(dispute => <article key={dispute.dispute_id} className="rounded-lg bg-slate-50 p-3">
            <div className="flex flex-wrap justify-between gap-2"><p className="font-bold text-slate-900">{dispute.service_title} · {prettify(dispute.dispute_status)}</p><p className="text-xs text-slate-500">{dispute.buyer_name} vs {dispute.seller_name}</p></div>
            <p className="mt-1 break-all text-[11px] text-slate-500">Dispute {dispute.dispute_id} · Order {dispute.order_id} · Order status {prettify(dispute.order_status)}</p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{dispute.dispute_reason}</p>
            <p className="mt-1 text-xs text-slate-500">Order {formatAmount(dispute.subtotal_amount, dispute.currency)} · Already refunded {formatAmount(dispute.refunded_amount, dispute.currency)}</p>
            {dispute.dispute_status === 'open' || dispute.dispute_status === 'under_review' ? <>
              <label className="mt-3 block text-xs font-bold text-slate-700">Resolution (required)
                <textarea rows={2} maxLength={3000} value={disputeResolutions[dispute.dispute_id] || ''} onChange={event => setDisputeResolutions(current => ({ ...current, [dispute.dispute_id]: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
              </label>
              <label className="mt-2 block text-xs font-bold text-slate-700">Refund amount ({dispute.currency}); leave blank to resolve without a refund
                <input type="number" min="0" max={Number(dispute.subtotal_amount) - Number(dispute.refunded_amount)} step="0.01" value={disputeRefunds[dispute.dispute_id] || ''} onChange={event => setDisputeRefunds(current => ({ ...current, [dispute.dispute_id]: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
              </label>
              <button type="button" onClick={() => void resolveDispute(dispute)} disabled={actingDisputeId !== null || (disputeResolutions[dispute.dispute_id] || '').trim().length < 10} className="mt-2 inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                {actingDisputeId === dispute.dispute_id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Resolve dispute
              </button>
            </> : dispute.resolution && <p className="mt-2 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-600">Resolution: {dispute.resolution}</p>}
          </article>)}{hasMoreDisputes && <button type="button" onClick={() => void loadDisputes(true)} disabled={disputesLoading} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">{disputesLoading ? 'Loading...' : 'Load more disputes'}</button>}</div>}
    </section>

    <section className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-bold text-slate-900">Delivery-file moderation</h3><p className="mt-1 text-xs text-slate-500">Hidden files are no longer available to order participants; moderators can still access them for review.</p></div>
        <button type="button" onClick={() => void loadDeliveryFiles()} disabled={filesLoading} className="rounded-lg border border-slate-300 p-2 text-slate-700 disabled:opacity-50" aria-label="Refresh delivery files"><RefreshCw className={`h-4 w-4 ${filesLoading ? 'animate-spin' : ''}`} /></button>
      </div>
      {filesError && <p role="alert" className="mt-3 text-sm text-rose-700">{filesError}</p>}
      {filesLoading ? <p className="mt-3 text-sm text-slate-500">Loading delivery files...</p>
        : files.length === 0 ? <p className="mt-3 text-sm text-slate-500">No active delivery files to review.</p>
          : <div className="mt-3 space-y-3">{files.map(file => <article key={file.file_id} className="rounded-lg bg-slate-50 p-3">
            <div className="flex flex-wrap justify-between gap-2"><p className="font-bold text-slate-900">{file.file_name}</p><p className="text-xs text-slate-500">{Math.ceil(file.file_size / 1024)} KB · {file.mime_type}</p></div>
            <p className="mt-1 break-all text-[11px] text-slate-500">{file.service_title} · Order {file.order_id} · Uploaded by {file.uploader_name}</p>
            <a href={file.download_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-emerald-800 underline">Review file</a>
            <label className="mt-3 block text-xs font-bold text-slate-700">Reason to hide
              <textarea rows={2} maxLength={2000} value={fileReasons[file.file_id] || ''} onChange={event => setFileReasons(current => ({ ...current, [file.file_id]: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
            </label>
            <button type="button" onClick={() => void hideDeliveryFile(file)} disabled={actingFileId !== null || (fileReasons[file.file_id] || '').trim().length < 10} className="mt-2 inline-flex items-center gap-1 rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
              {actingFileId === file.file_id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <EyeOff className="h-4 w-4" />} Hide file
            </button>
          </article>)}{hasMoreFiles && <button type="button" onClick={() => void loadDeliveryFiles(true)} disabled={filesLoading} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">{filesLoading ? 'Loading...' : 'Load more files'}</button>}</div>}
    </section>

    <section className="rounded-xl border border-slate-200 p-4">
      <div><h3 className="font-bold text-slate-900">Marketplace categories</h3><p className="mt-1 text-xs text-slate-500">Renaming a category updates its service listings. Deactivating one removes it from seller selection.</p></div>
      {categoriesNotice && <p role="status" className="mt-3 text-sm text-emerald-700">{categoriesNotice}</p>}
      {categoriesError && <p role="alert" className="mt-3 text-sm text-rose-700">{categoriesError}</p>}
      <form onSubmit={event => { event.preventDefault(); void createCategory(); }} className="mt-3 grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
        <input required minLength={2} maxLength={80} value={newCategoryName} onChange={event => setNewCategoryName(event.target.value)} placeholder="New category name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input required minLength={10} maxLength={2000} value={newCategoryReason} onChange={event => setNewCategoryReason(event.target.value)} placeholder="Audit reason (10+ characters)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <button type="submit" disabled={actingCategoryId !== null || newCategoryReason.trim().length < 10} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Add category</button>
      </form>
      {categoriesLoading ? <p className="mt-3 text-sm text-slate-500">Loading categories...</p>
        : <div className="mt-3 space-y-2">{categories.map(category => {
          const edit = categoryEdits[category.category_id];
          if (!edit) return null;
          return <div key={category.category_id} className="grid gap-2 rounded-lg bg-slate-50 p-3 lg:grid-cols-[1.2fr_auto_1.5fr_auto]">
            <div><input value={edit.name} onChange={event => setCategoryEdits(current => ({ ...current, [category.category_id]: { ...current[category.category_id], name: event.target.value } }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /><p className="mt-1 text-[11px] text-slate-500">{category.service_count} listing(s) use this category</p></div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={edit.isActive} onChange={event => setCategoryEdits(current => ({ ...current, [category.category_id]: { ...current[category.category_id], isActive: event.target.checked } }))} /> Active</label>
            <input value={edit.reason} onChange={event => setCategoryEdits(current => ({ ...current, [category.category_id]: { ...current[category.category_id], reason: event.target.value } }))} placeholder="Audit reason (10+ characters)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
            <button type="button" onClick={() => void saveCategory(category)} disabled={actingCategoryId !== null || edit.reason.trim().length < 10 || edit.name.trim().length < 2} className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">
              {actingCategoryId === category.category_id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save
            </button>
          </div>;
        })}</div>}
    </section>
  </section>;
}
