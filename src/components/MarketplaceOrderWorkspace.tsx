import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, CheckCircle2, Download, FileText, LoaderCircle, RefreshCcw, Send, Star, X } from 'lucide-react';
import {
  acceptMarketplaceDelivery,
  createMarketplaceReview,
  editMarketplaceReview,
  fetchMarketplaceCancellationRequest,
  fetchMarketplaceOrderWorkspace,
  MarketplaceOrderWorkspace as OrderWorkspaceData,
  openMarketplaceDispute,
  requestMarketplaceCancellation,
  respondToMarketplaceCancellation,
  requestMarketplaceRevision,
  replyToMarketplaceReview,
  ServiceOrderRequest,
  submitMarketplaceDelivery,
  validateMarketplaceDeliveryFiles
} from '../lib/freelancerMarketplaceService';

type Props = {
  order: ServiceOrderRequest;
  onOrderChanged: () => Promise<void>;
};

const actionableStatuses = new Set(['paid', 'accepted', 'in_progress', 'delivered', 'revision_requested', 'completed']);

const getOrderActionErrorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string' && error.message) {
    return error.message;
  }
  return 'The order action could not be completed.';
};

export default function MarketplaceOrderWorkspace({ order, onOrderChanged }: Props) {
  const [workspace, setWorkspace] = useState<OrderWorkspaceData>({ deliveries: [], revisions: [], review: null });
  const [note, setNote] = useState('');
  const [deliveryFiles, setDeliveryFiles] = useState<File[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [resolutionReason, setResolutionReason] = useState('');
  const [cancellationRequest, setCancellationRequest] = useState<Awaited<ReturnType<typeof fetchMarketplaceCancellationRequest>>>(null);
  const [editingReview, setEditingReview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setWorkspace(await fetchMarketplaceOrderWorkspace(order.id));
      setCancellationRequest(await fetchMarketplaceCancellationRequest(order.id));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the order workspace.');
    } finally {
      setLoading(false);
    }
  }, [order.id]);

  useEffect(() => { void loadWorkspace(); }, [loadWorkspace]);

  if (!actionableStatuses.has(order.status)) return null;

  const submit = async (action: 'delivery' | 'revision' | 'accept' | 'review' | 'reply' | 'cancel' | 'dispute' | 'respond-cancellation' | 'reject-cancellation') => {
    if (action === 'review' && reviewBody.trim().length < 10) {
      setError('Write at least 10 characters about your experience.');
      return;
    }
    if ((action === 'delivery' || action === 'revision') && note.trim().length < 10) {
      setError(action === 'delivery' ? 'Add at least 10 characters describing the delivery.' : 'Explain what needs to be revised in at least 10 characters.');
      return;
    }
    if ((action === 'cancel' || action === 'dispute') && resolutionReason.trim().length < 10) {
      setError(`Explain the ${action === 'cancel' ? 'cancellation' : 'dispute'} in at least 10 characters.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (action === 'delivery') await submitMarketplaceDelivery(order.id, note, deliveryFiles);
      if (action === 'revision') await requestMarketplaceRevision(order.id, note);
      if (action === 'accept') await acceptMarketplaceDelivery(order.id);
      if (action === 'review') {
        if (workspace.review && editingReview) await editMarketplaceReview(workspace.review.id, reviewRating, reviewBody);
        else await createMarketplaceReview(order.id, reviewRating, reviewBody);
      }
      if (action === 'reply' && workspace.review) await replyToMarketplaceReview(workspace.review.id, replyBody);
      if (action === 'cancel') await requestMarketplaceCancellation(order.id, resolutionReason);
      if (action === 'dispute') await openMarketplaceDispute(order.id, resolutionReason);
      if (action === 'respond-cancellation' && cancellationRequest) await respondToMarketplaceCancellation(cancellationRequest.id, true);
      if (action === 'reject-cancellation' && cancellationRequest) await respondToMarketplaceCancellation(cancellationRequest.id, false);
      setNote('');
      setReviewBody('');
      setReplyBody('');
      setResolutionReason('');
      setEditingReview(false);
      setDeliveryFiles([]);
      await onOrderChanged();
      await loadWorkspace();
    } catch (actionError) {
      setError(getOrderActionErrorMessage(actionError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">Order workspace</p>
          <p className="text-xs text-slate-500">Delivery notes and revision history stay attached to this order.</p>
        </div>
        <button type="button" onClick={() => void loadWorkspace()} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-900" aria-label="Refresh order workspace">
          <RefreshCcw className="h-4 w-4" />
        </button>
      </div>

      {loading ? <div className="mt-4 flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading workspace…</div> : (
        <>
          {workspace.deliveries.length > 0 && <div className="mt-4 space-y-2">
            {workspace.deliveries.map(delivery => <div key={delivery.id} className="rounded-xl bg-white p-3 text-sm text-slate-700">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Delivery · {new Date(delivery.created_at).toLocaleString()}</p>
              <p className="whitespace-pre-wrap">{delivery.delivery_note}</p>
              {(delivery.files || []).length > 0 && <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
                {(delivery.files || []).map(file => file.download_url ? <a key={file.id} href={file.download_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"><Download className="h-3.5 w-3.5" />{file.file_name}<span className="ml-auto font-normal text-slate-400">{Math.ceil(file.file_size / 1024)} KB</span></a> : <div key={file.id} className="flex items-center gap-2 text-xs text-slate-500"><FileText className="h-3.5 w-3.5" />{file.file_name}</div>)}
              </div>}
            </div>)}
          </div>}
          {workspace.revisions.length > 0 && <div className="mt-3 space-y-2">
            {workspace.revisions.map(revision => <div key={revision.id} className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-700">Revision · {revision.status}</p>
              <p className="whitespace-pre-wrap">{revision.note}</p>
            </div>)}
          </div>}
          {order.status === 'completed' && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            {workspace.review ? <div className="text-sm text-emerald-900"><div className="flex items-center gap-2 font-semibold"><BadgeCheck className="h-4 w-4" /> Verified marketplace review <span className="text-amber-600">{'★'.repeat(workspace.review.rating)}</span></div><p className="mt-1 whitespace-pre-wrap">{workspace.review.review_body}</p>{workspace.review.reply && <div className="mt-3 rounded-lg bg-white/70 p-2 text-sm"><p className="font-semibold">Seller reply</p><p className="mt-1 whitespace-pre-wrap">{workspace.review.reply.reply_body}</p></div>}{order.viewer_role === 'buyer' && new Date(workspace.review.edited_until).getTime() > Date.now() && <button type="button" onClick={() => { setEditingReview(true); setReviewRating(workspace.review!.rating); setReviewBody(workspace.review!.review_body); }} className="mt-2 text-xs font-semibold text-emerald-800 underline">Edit review</button>}{order.viewer_role === 'seller' && <div className="mt-3"><textarea value={replyBody} onChange={event => setReplyBody(event.target.value)} rows={2} maxLength={2000} placeholder="Reply to the buyer's review…" className="w-full rounded-lg border border-emerald-200 bg-white px-2 py-1.5 text-sm" /><button type="button" disabled={saving || replyBody.trim().length < 3} onClick={() => void submit('reply')} className="mt-2 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{workspace.review.reply ? 'Update reply' : 'Reply to review'}</button></div>}</div> : <div>
              <p className="text-sm font-semibold text-emerald-950">Review this completed order</p>
              <div className="mt-2 flex items-center gap-1" aria-label="Choose a rating">
                {[1, 2, 3, 4, 5].map(value => <button key={value} type="button" onClick={() => setReviewRating(value)} aria-label={`${value} star${value === 1 ? '' : 's'}`} className="p-1"><Star className={`h-5 w-5 ${value <= reviewRating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`} /></button>)}
              </div>
              <textarea value={reviewBody} onChange={event => setReviewBody(event.target.value)} rows={3} maxLength={2000} placeholder="How was the freelancer's work?" className="mt-2 w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-400" />
              <button type="button" disabled={saving} onClick={() => void submit('review')} className="mt-2 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"><Star className="h-4 w-4" /> {editingReview ? 'Save review' : 'Publish review'}</button>
            </div>}
          </div>}
        </>
      )}

      {order.viewer_role === 'seller' && ['paid', 'accepted', 'in_progress', 'revision_requested'].includes(order.status) && <div className="mt-4">
        <textarea value={note} onChange={event => setNote(event.target.value)} rows={3} maxLength={5000} placeholder="Describe what you delivered and where the buyer can find it…" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400" />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <FileText className="h-4 w-4" /> Attach files
            <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.gif,.webp,.txt,.zip,.doc,.docx" className="sr-only" onChange={event => {
              const files = Array.from(event.target.files || []);
              try { validateMarketplaceDeliveryFiles(files); setDeliveryFiles(files); setError(null); } catch (fileError) { setError(fileError instanceof Error ? fileError.message : 'These files cannot be attached.'); }
              event.currentTarget.value = '';
            }} />
          </label>
          {deliveryFiles.map(file => <span key={`${file.name}-${file.size}`} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-xs text-indigo-800"><span className="max-w-[180px] truncate">{file.name}</span><button type="button" onClick={() => setDeliveryFiles(current => current.filter(item => item !== file))} aria-label={`Remove ${file.name}`}><X className="h-3 w-3" /></button></span>)}
        </div>
        <button type="button" disabled={saving} onClick={() => void submit('delivery')} className="mt-2 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"><Send className="h-4 w-4" /> Submit delivery</button>
      </div>}

      {order.viewer_role === 'buyer' && order.status === 'delivered' && <div className="mt-4 flex flex-wrap items-end gap-2">
        <textarea value={note} onChange={event => setNote(event.target.value)} rows={3} maxLength={5000} placeholder="Optional revision instructions (required only for a revision)…" className="min-w-[240px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400" />
        <div className="flex gap-2">
          <button type="button" disabled={saving} onClick={() => void submit('revision')} className="inline-flex items-center gap-2 rounded-xl border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-60"><RefreshCcw className="h-4 w-4" /> Request revision</button>
          <button type="button" disabled={saving} onClick={() => void submit('accept')} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"><CheckCircle2 className="h-4 w-4" /> Accept delivery</button>
        </div>
      </div>}

      {!['completed', 'cancelled', 'refunded', 'disputed'].includes(order.status) && <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
        {cancellationRequest ? <div>
          <p className="text-sm font-semibold text-slate-900">Cancellation requested</p>
          <p className="mt-1 text-xs text-slate-600">{cancellationRequest.reason}</p>
          {cancellationRequest.requested_by === (order.viewer_role === 'buyer' ? order.buyer_id : order.seller_id)
            ? <p className="mt-3 text-xs text-slate-500">Waiting for the {order.viewer_role === 'buyer' ? 'seller' : 'buyer'} to accept or reject your request.</p>
            : <div className="mt-3 flex gap-2">
              <button type="button" disabled={saving} onClick={() => void submit('respond-cancellation')} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">Accept cancellation</button>
              <button type="button" disabled={saving} onClick={() => void submit('reject-cancellation')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-60">Reject</button>
            </div>}
        </div> : <div>
          <textarea value={resolutionReason} onChange={event => setResolutionReason(event.target.value)} rows={2} maxLength={3000} placeholder="Reason for cancellation or dispute…" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400" />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={saving} onClick={() => void submit('cancel')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-60">Request cancellation</button>
            {order.viewer_role === 'buyer' && <button type="button" disabled={saving} onClick={() => void submit('dispute')} className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 disabled:opacity-60">Open dispute</button>}
          </div>
        </div>}
      </div>}

      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
    </div>
  );
}
