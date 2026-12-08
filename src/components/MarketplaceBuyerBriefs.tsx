import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, LoaderCircle, MessageCircle, Plus, Send, X } from 'lucide-react';
import {
  closeMarketplaceBuyerBrief,
  createMarketplaceBuyerBrief,
  fetchMarketplaceBriefProposals,
  fetchMarketplaceBuyerBriefs,
  MarketplaceBriefProposal,
  MarketplaceBuyerBrief,
  respondToMarketplaceBriefProposal,
  submitMarketplaceBriefProposal
} from '../lib/freelancerMarketplaceService';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';

type Props = {
  isSeller: boolean;
  categories: string[];
  onOpenConversation: (conversationId: string) => void;
  onOpenOrders: () => void;
};

type ProposalDraft = {
  proposalText: string;
  priceAmount: string;
  deliveryDays: string;
};

const emptyProposal = (): ProposalDraft => ({ proposalText: '', priceAmount: '', deliveryDays: '7' });

const errorText = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'The brief action could not be completed.';
};

export default function MarketplaceBuyerBriefs({ isSeller, categories, onOpenConversation, onOpenOrders }: Props) {
  const [briefs, setBriefs] = useState<MarketplaceBuyerBrief[]>([]);
  const [proposals, setProposals] = useState<Record<string, MarketplaceBriefProposal[]>>({});
  const [drafts, setDrafts] = useState<Record<string, ProposalDraft>>({});
  const [expandedBriefId, setExpandedBriefId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(categories[0] || '');
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');

  const loadBriefs = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      setBriefs(await fetchMarketplaceBuyerBriefs(!isSeller));
    } catch (error) {
      console.error('Marketplace briefs could not be loaded:', error);
      setErrorMessage(errorText(error));
    } finally {
      setIsLoading(false);
    }
  }, [isSeller]);

  useEffect(() => {
    void loadBriefs();
  }, [loadBriefs]);

  useEffect(() => {
    if (categories.length && !categories.includes(category)) setCategory(categories[0]);
  }, [categories, category]);

  const loadProposals = async (briefId: string) => {
    setErrorMessage('');
    try {
      const items = await fetchMarketplaceBriefProposals(briefId);
      setProposals(current => ({ ...current, [briefId]: items }));
    } catch (error) {
      console.error('Marketplace brief proposals could not be loaded:', error);
      setErrorMessage(errorText(error));
    }
  };

  const submitBrief = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const minAmount = Number(budgetMin);
    const maxAmount = Number(budgetMax);
    if (!Number.isInteger(minAmount) || !Number.isInteger(maxAmount) || minAmount < 1 || maxAmount < minAmount || maxAmount > 1000000) {
      setErrorMessage('Enter a whole-KES budget range from KES 1 to KES 1,000,000.');
      return;
    }
    setIsSaving(true);
    setErrorMessage('');
    setNotice('');
    try {
      await createMarketplaceBuyerBrief({
        title,
        description,
        category,
        budgetMin: minAmount,
        budgetMax: maxAmount
      });
      setTitle('');
      setDescription('');
      setBudgetMin('');
      setBudgetMax('');
      setNotice('Your brief is open for proposals for 30 days.');
      await loadBriefs();
    } catch (error) {
      console.error('Marketplace brief could not be published:', error);
      setErrorMessage(errorText(error));
    } finally {
      setIsSaving(false);
    }
  };

  const submitProposal = async (event: FormEvent<HTMLFormElement>, brief: MarketplaceBuyerBrief) => {
    event.preventDefault();
    const draft = drafts[brief.id] || emptyProposal();
    const price = Number(draft.priceAmount);
    const deliveryDays = Number(draft.deliveryDays);
    if (draft.proposalText.trim().length < 20 || !Number.isInteger(price) || price < brief.budget_min || price > brief.budget_max
      || !Number.isInteger(deliveryDays) || deliveryDays < 1 || deliveryDays > 365) {
      setErrorMessage('Write at least 20 characters, quote a whole-KES price within the buyer budget, and enter delivery days from 1 to 365.');
      return;
    }
    setIsSaving(true);
    setErrorMessage('');
    setNotice('');
    try {
      const proposal = await submitMarketplaceBriefProposal({
        briefId: brief.id,
        proposalText: draft.proposalText,
        priceAmount: price,
        deliveryDays
      });
      setDrafts(current => ({ ...current, [brief.id]: emptyProposal() }));
      setNotice('Your proposal was sent. You can message the buyer from this brief.');
      await loadBriefs();
      onOpenConversation(proposal.conversation_id);
    } catch (error) {
      console.error('Marketplace brief proposal could not be submitted:', error);
      setErrorMessage(errorText(error));
    } finally {
      setIsSaving(false);
    }
  };

  const respond = async (proposal: MarketplaceBriefProposal, action: 'accept' | 'reject') => {
    setIsSaving(true);
    setErrorMessage('');
    setNotice('');
    try {
      await respondToMarketplaceBriefProposal(proposal.id, action);
      if (action === 'accept') {
        setNotice('Proposal accepted and an unpaid KES order was created.');
        await loadBriefs();
        onOpenOrders();
      } else {
        setNotice('Proposal declined.');
        await loadProposals(proposal.brief_id);
        await loadBriefs();
      }
    } catch (error) {
      console.error('Marketplace brief proposal response failed:', error);
      setErrorMessage(errorText(error));
    } finally {
      setIsSaving(false);
    }
  };

  const closeBrief = async (brief: MarketplaceBuyerBrief) => {
    if (!window.confirm('Close this brief? Freelancers will no longer be able to submit proposals.')) return;
    setIsSaving(true);
    setErrorMessage('');
    try {
      await closeMarketplaceBuyerBrief(brief.id);
      setNotice('The brief is closed.');
      await loadBriefs();
    } catch (error) {
      console.error('Marketplace brief could not be closed:', error);
      setErrorMessage(errorText(error));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleProposals = async (brief: MarketplaceBuyerBrief) => {
    if (expandedBriefId === brief.id) {
      setExpandedBriefId(null);
      return;
    }
    setExpandedBriefId(brief.id);
    if (!proposals[brief.id]) await loadProposals(brief.id);
  };

  const updateDraft = (briefId: string, patch: Partial<ProposalDraft>) => {
    setDrafts(current => ({ ...current, [briefId]: { ...(current[briefId] || emptyProposal()), ...patch } }));
  };

  return (
    <section className="space-y-5">
      <header>
        <h2 className="text-xl font-black text-slate-900">{isSeller ? 'Find project briefs' : 'Project briefs'}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {isSeller
            ? 'Browse buyer requests and send a fixed-price KES proposal. Accepted proposals become regular marketplace orders.'
            : 'Describe a project, compare freelancer proposals, and accept one to create a regular marketplace order.'}
        </p>
      </header>

      {!isSeller && (
        <form onSubmit={event => void submitBrief(event)} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="flex items-center gap-2 font-bold text-slate-900"><Plus className="h-4 w-4" /> Publish a brief</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-700">Project title
              <input value={title} onChange={event => setTitle(event.target.value)} minLength={5} maxLength={120} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-700">Category
              <select value={category} onChange={event => setCategory(event.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                {categories.map(item => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-700">Project details
            <textarea value={description} onChange={event => setDescription(event.target.value)} minLength={20} maxLength={3000} required rows={4} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Describe the work, deliverables, and any important requirements." />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-700">Minimum budget (KES)
              <input type="number" min={1} max={1000000} step={1} value={budgetMin} onChange={event => setBudgetMin(event.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-700">Maximum budget (KES)
              <input type="number" min={1} max={1000000} step={1} value={budgetMax} onChange={event => setBudgetMax(event.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
          </div>
          <button type="submit" disabled={isSaving || !categories.length} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
            {isSaving && <LoaderCircle className="h-4 w-4 animate-spin" />} Publish brief
          </button>
        </form>
      )}

      {errorMessage && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{errorMessage}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><LoaderCircle className="h-5 w-5 animate-spin" />Loading briefs…</div>
      ) : briefs.length === 0 && !errorMessage ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
          {isSeller ? 'There are no open briefs right now. Check back soon.' : 'You have not published any project briefs yet.'}
        </div>
      ) : briefs.length > 0 ? (
        <div className="space-y-3">
          {briefs.map(brief => {
            const draft = drafts[brief.id] || emptyProposal();
            const isExpanded = expandedBriefId === brief.id;
            const isOpen = brief.status === 'open' && new Date(brief.closes_at).getTime() > Date.now();
            return (
              <article key={brief.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900">{brief.title}</h3>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                        {isOpen ? 'Open' : brief.status === 'awarded' ? 'Awarded' : 'Closed'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{brief.category} · {formatMarketplacePrice(brief.budget_min, 'KES')}–{formatMarketplacePrice(brief.budget_max, 'KES')} · {brief.proposal_count} {brief.proposal_count === 1 ? 'proposal' : 'proposals'}</p>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{brief.description}</p>
                    <p className="mt-2 text-[11px] text-slate-400">Closes {new Date(brief.closes_at).toLocaleDateString()}</p>
                  </div>
                  {!isSeller && isOpen && (
                    <button type="button" disabled={isSaving} onClick={() => void closeBrief(brief)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                      <X className="h-3.5 w-3.5" /> Close brief
                    </button>
                  )}
                  {!isSeller && (
                    <button type="button" onClick={() => void toggleProposals(brief)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      {isExpanded ? 'Hide proposals' : 'View proposals'}
                    </button>
                  )}
                </div>

                {isSeller && brief.my_proposal_id ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                    <span className="text-sm font-semibold text-slate-700">Proposal {brief.my_proposal_status}</span>
                    {brief.my_conversation_id && <button type="button" onClick={() => onOpenConversation(brief.my_conversation_id!)} className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"><MessageCircle className="h-3.5 w-3.5" /> Message buyer</button>}
                  </div>
                ) : isSeller && isOpen ? (
                  <form onSubmit={event => void submitProposal(event, brief)} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                    <label className="block text-xs font-semibold text-slate-700">Proposal
                      <textarea value={draft.proposalText} onChange={event => updateDraft(brief.id, { proposalText: event.target.value })} minLength={20} maxLength={2000} required rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Explain how you would deliver this project." />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="text-xs font-semibold text-slate-700">Your price (KES)
                        <input type="number" min={brief.budget_min} max={brief.budget_max} step={1} value={draft.priceAmount} onChange={event => updateDraft(brief.id, { priceAmount: event.target.value })} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-semibold text-slate-700">Delivery days
                        <input type="number" min={1} max={365} step={1} value={draft.deliveryDays} onChange={event => updateDraft(brief.id, { deliveryDays: event.target.value })} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                      </label>
                    </div>
                    <button type="submit" disabled={isSaving} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                      {isSaving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send proposal
                    </button>
                  </form>
                ) : null}

                {!isSeller && isExpanded && (
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                    {(proposals[brief.id] || []).length === 0 ? <p className="text-sm text-slate-500">No proposals have been submitted yet.</p> : (proposals[brief.id] || []).map(proposal => (
                      <div key={proposal.id} className="rounded-xl border border-slate-200 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-slate-900">{proposal.seller_name}</p>
                            <p className="text-xs text-slate-500">{formatMarketplacePrice(proposal.price_amount, 'KES')} · {proposal.delivery_days} day delivery · {proposal.status}</p>
                          </div>
                          {proposal.status === 'submitted' && isOpen && <div className="flex gap-2">
                            <button type="button" disabled={isSaving} onClick={() => void respond(proposal, 'accept')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><Check className="h-3.5 w-3.5" /> Accept</button>
                            <button type="button" disabled={isSaving} onClick={() => void respond(proposal, 'reject')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">Decline</button>
                          </div>}
                        </div>
                        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{proposal.proposal_text}</p>
                        <button type="button" onClick={() => onOpenConversation(proposal.conversation_id)} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"><MessageCircle className="h-3.5 w-3.5" /> Message freelancer</button>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
