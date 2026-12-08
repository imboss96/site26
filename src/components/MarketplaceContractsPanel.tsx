import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, Clock3, FileText, LoaderCircle, Plus, RefreshCw, X } from 'lucide-react';
import {
  cancelMarketplaceContract,
  completeMarketplaceHourlyContract,
  createMarketplaceContract,
  createMarketplaceContractMilestoneOrder,
  fetchMarketplaceContracts,
  respondToMarketplaceContract,
  reviewMarketplaceContractTimeEntry,
  submitMarketplaceContractTimeEntry
} from '../lib/freelancerMarketplaceService';
import type {
  MarketplaceContract,
  MarketplaceContractMilestone,
  MarketplaceContractTimeEntry,
  MarketplaceContractType
} from '../lib/freelancerMarketplaceService';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';

type Props = {
  conversationId: string;
  viewerRole: 'buyer' | 'seller';
  onOpenOrders: () => void;
};

type MilestoneDraft = { title: string; description: string; amount: string; deliveryDays: string };

const emptyMilestone = (): MilestoneDraft => ({ title: '', description: '', amount: '', deliveryDays: '7' });

const contractStatusLabel = (contract: MarketplaceContract) =>
  contract.status === 'sent' && new Date(contract.expires_at).getTime() <= Date.now()
    ? 'expired'
    : contract.status.replaceAll('_', ' ');

const milestoneStatusLabel: Record<MarketplaceContractMilestone['status'], string> = {
  pending: 'Ready for payment',
  awaiting_payment: 'Awaiting payment',
  paid: 'In progress',
  completed: 'Completed'
};

const timeStatusLabel: Record<MarketplaceContractTimeEntry['status'], string> = {
  submitted: 'Awaiting buyer review',
  rejected: 'Rejected',
  approved: 'Approved · invoice needed',
  invoiced: 'Awaiting payment',
  paid: 'Paid · awaiting delivery',
  completed: 'Completed'
};

const displayError = (error: unknown) =>
  error instanceof Error ? error.message : 'The contract action could not be completed.';

export default function MarketplaceContractsPanel({ conversationId, viewerRole, onOpenOrders }: Props) {
  const [contracts, setContracts] = useState<MarketplaceContract[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [contractType, setContractType] = useState<MarketplaceContractType>('milestone');
  const [title, setTitle] = useState('');
  const [scope, setScope] = useState('');
  const [hourlyRate, setHourlyRate] = useState('1000');
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([emptyMilestone()]);
  const [entryHours, setEntryHours] = useState<Record<string, string>>({});
  const [entryDescriptions, setEntryDescriptions] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');

  async function loadContracts() {
    setIsLoading(true);
    try {
      setContracts(await fetchMarketplaceContracts(conversationId));
    } catch (error) {
      console.error('Marketplace contracts could not be loaded:', error);
      setErrorMessage('Contracts could not be loaded right now.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadContracts();
  }, [conversationId]);

  async function runAction(action: () => Promise<unknown>, successMessage: string, openOrders = false) {
    setIsSaving(true);
    setErrorMessage('');
    setNotice('');
    try {
      await action();
      setNotice(successMessage);
      await loadContracts();
      if (openOrders) onOpenOrders();
      return true;
    } catch (error) {
      console.error('Marketplace contract action failed:', error);
      setErrorMessage(displayError(error));
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  async function submitContract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const hourlyRateValue = Number(hourlyRate);
    if (contractType === 'hourly' && (!Number.isInteger(hourlyRateValue) || hourlyRateValue < 1 || hourlyRateValue > 100000)) {
      setErrorMessage('Enter a whole-shilling hourly rate between KES 1 and KES 100,000.');
      return;
    }
    if (contractType === 'milestone' && milestones.some(item =>
      !item.title.trim() || item.description.trim().length < 10
      || !Number.isInteger(Number(item.amount)) || Number(item.amount) < 1
      || !Number.isInteger(Number(item.deliveryDays)) || Number(item.deliveryDays) < 1
    )) {
      setErrorMessage('Complete every milestone with a title, scope, whole-shilling price, and delivery days.');
      return;
    }
    const created = await runAction(async () => {
      await createMarketplaceContract({
        conversationId,
        title,
        scope,
        contractType,
        hourlyRateKes: contractType === 'hourly' ? hourlyRateValue : undefined,
        milestones: contractType === 'milestone' ? milestones.map(item => ({
          title: item.title,
          description: item.description,
          amount_kes: Number(item.amount),
          delivery_days: Number(item.deliveryDays)
        })) : [],
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
      });
    }, 'Contract proposal sent.');
    if (!created) return;
    setShowForm(false);
    setTitle('');
    setScope('');
    setMilestones([emptyMilestone()]);
  }

  async function createMilestoneOrder(contract: MarketplaceContract, milestone: MarketplaceContractMilestone) {
    await runAction(
      () => createMarketplaceContractMilestoneOrder(contract.id, milestone.id),
      'Milestone order created. Pay it from Orders to begin the milestone.',
      true
    );
  }

  async function submitTimeEntry(contract: MarketplaceContract) {
    const hoursValue = Number(entryHours[contract.id]);
    const description = entryDescriptions[contract.id] || '';
    if (!Number.isFinite(hoursValue) || hoursValue <= 0 || hoursValue > 24 || hoursValue * 4 !== Math.trunc(hoursValue * 4)) {
      setErrorMessage('Enter time in 15-minute increments, up to 24 hours per entry.');
      return;
    }
    if (description.trim().length < 10) {
      setErrorMessage('Describe the work in at least 10 characters.');
      return;
    }
    await runAction(
      () => submitMarketplaceContractTimeEntry(contract.id, hoursValue, description),
      'Time entry submitted for buyer approval.'
    );
    setEntryHours(current => ({ ...current, [contract.id]: '' }));
    setEntryDescriptions(current => ({ ...current, [contract.id]: '' }));
  }

  function getNextMilestone(contract: MarketplaceContract) {
    return [...contract.milestones].sort((left, right) => left.position - right.position)
      .find(milestone => milestone.status !== 'completed');
  }

  const form = showForm && viewerRole === 'seller' ? <form onSubmit={event => void submitContract(event)} className="mb-3 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-bold text-emerald-950">New contract proposal · KES</p>
      <button type="button" onClick={() => setShowForm(false)} aria-label="Close contract form" className="rounded p-1 text-slate-500 hover:bg-white"><X className="h-4 w-4" /></button>
    </div>
    <input required minLength={5} maxLength={120} value={title} onChange={event => setTitle(event.target.value)} placeholder="Contract title" className="w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-2 text-xs" />
    <textarea required minLength={10} maxLength={3000} rows={3} value={scope} onChange={event => setScope(event.target.value)} placeholder="Describe the overall scope and expectations" className="w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-2 text-xs" />
    <label className="block text-[11px] font-semibold text-slate-700">Contract type
      <select value={contractType} onChange={event => setContractType(event.target.value as MarketplaceContractType)} className="mt-1 w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-2 text-xs">
        <option value="milestone">Milestone · pay each milestone separately</option>
        <option value="hourly">Hourly · buyer approves time before invoicing</option>
      </select>
    </label>
    {contractType === 'hourly' ? <label className="block text-[11px] font-semibold text-slate-700">Hourly rate (KES)
      <input required type="number" min="1" max="100000" step="1" value={hourlyRate} onChange={event => setHourlyRate(event.target.value)} className="mt-1 w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-2 text-xs" />
    </label> : <div className="space-y-2">
      {milestones.map((milestone, index) => <fieldset key={index} className="space-y-1.5 rounded-lg border border-emerald-200 bg-white p-2">
        <legend className="px-1 text-[11px] font-bold text-emerald-900">Milestone {index + 1}</legend>
        <input required minLength={3} maxLength={120} value={milestone.title} onChange={event => setMilestones(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item))} placeholder="Milestone title" className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs" />
        <textarea required minLength={10} maxLength={3000} rows={2} value={milestone.description} onChange={event => setMilestones(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item))} placeholder="Deliverables and acceptance scope" className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs" />
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[10px] font-semibold text-slate-600">Price (KES)
            <input required type="number" min="1" max="1000000" step="1" value={milestone.amount} onChange={event => setMilestones(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, amount: event.target.value } : item))} className="mt-1 w-full rounded border border-slate-200 px-2 py-1.5 text-xs" />
          </label>
          <label className="text-[10px] font-semibold text-slate-600">Delivery days
            <input required type="number" min="1" max="365" step="1" value={milestone.deliveryDays} onChange={event => setMilestones(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, deliveryDays: event.target.value } : item))} className="mt-1 w-full rounded border border-slate-200 px-2 py-1.5 text-xs" />
          </label>
        </div>
        {milestones.length > 1 && <button type="button" onClick={() => setMilestones(current => current.filter((_, itemIndex) => itemIndex !== index))} className="text-[10px] font-semibold text-rose-700">Remove milestone</button>}
      </fieldset>)}
      {milestones.length < 10 && <button type="button" onClick={() => setMilestones(current => [...current, emptyMilestone()])} className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800"><Plus className="h-3 w-3" /> Add milestone</button>}
    </div>}
    {contractType === 'hourly' && <p className="text-[10px] leading-4 text-slate-600">Time entries use 15-minute increments. Invoice totals are rounded to the nearest whole KES.</p>}
    <p className="text-[10px] leading-4 text-slate-600">The buyer has 7 days to respond. Milestone and hourly invoices use the existing manual KES checkout.</p>
    <button type="submit" disabled={isSaving} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{isSaving ? 'Sending…' : 'Send contract proposal'}</button>
  </form> : null;

  return <section className="mb-4 rounded-xl border border-slate-200 bg-white p-3">
    <div className="mb-3 flex items-start justify-between gap-2">
      <div>
        <h3 className="text-xs font-bold text-slate-900">Contracts</h3>
        <p className="mt-1 text-[10px] leading-4 text-slate-500">Milestones and buyer-approved hourly work are paid manually through Orders.</p>
      </div>
      <div className="flex shrink-0 gap-1">
        <button type="button" onClick={() => void loadContracts()} disabled={isLoading || isSaving} aria-label="Refresh contracts" className="rounded-lg border border-slate-300 p-1.5 text-slate-600 disabled:opacity-50"><RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} /></button>
        {viewerRole === 'seller' && <button type="button" onClick={() => setShowForm(value => !value)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[10px] font-bold text-white"><Plus className="h-3 w-3" /> New contract</button>}
      </div>
    </div>
    {errorMessage && <p role="alert" className="mb-2 rounded-lg bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">{errorMessage}</p>}
    {notice && <p role="status" className="mb-2 rounded-lg bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-800">{notice}</p>}
    {form}
    {isLoading ? <p className="text-xs text-slate-500">Loading contracts…</p>
      : contracts.length === 0 ? <p className="text-xs text-slate-500">No contract proposals in this conversation yet.</p>
        : <div className="space-y-3">{contracts.map(contract => {
          const nextMilestone = getNextMilestone(contract);
          const sortedMilestones = [...contract.milestones].sort((left, right) => left.position - right.position);
          const hasOpenTimeEntries = contract.time_entries.some(entry => ['submitted', 'approved', 'invoiced', 'paid'].includes(entry.status));
          const hasOpenMilestones = contract.milestones.some(milestone => ['awaiting_payment', 'paid'].includes(milestone.status));
          return <article key={contract.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-900">{contract.title}</p>
                <p className="mt-0.5 text-[10px] capitalize text-slate-500">{contract.contract_type} contract{contract.hourly_rate_kes ? ` · ${formatMarketplacePrice(contract.hourly_rate_kes, 'KES')}/hr` : ''}</p>
              </div>
              <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[9px] font-bold uppercase text-slate-600">{contractStatusLabel(contract)}</span>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-[11px] leading-4 text-slate-700">{contract.scope}</p>
            {contract.status === 'sent' && viewerRole === 'buyer' && new Date(contract.expires_at).getTime() > Date.now() && <div className="mt-2 flex gap-2">
              <button type="button" disabled={isSaving} onClick={() => void runAction(() => respondToMarketplaceContract(contract.id, 'accept'), 'Contract accepted.')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[10px] font-bold text-white disabled:opacity-50"><CheckCircle2 className="h-3 w-3" /> Accept</button>
              <button type="button" disabled={isSaving} onClick={() => void runAction(() => respondToMarketplaceContract(contract.id, 'reject'), 'Contract declined.')} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 disabled:opacity-50">Decline</button>
            </div>}
            {contract.status === 'sent' && viewerRole === 'seller' && new Date(contract.expires_at).getTime() > Date.now() && <button type="button" disabled={isSaving} onClick={() => void runAction(() => cancelMarketplaceContract(contract.id), 'Contract proposal withdrawn.')} className="mt-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 disabled:opacity-50">Withdraw proposal</button>}
            {contract.status === 'active' && !hasOpenMilestones && !hasOpenTimeEntries && <button type="button" disabled={isSaving} onClick={() => void runAction(() => cancelMarketplaceContract(contract.id), 'Contract cancelled.')} className="mt-3 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-rose-700 disabled:opacity-50">Cancel contract</button>}
            {contract.status === 'active' && contract.contract_type === 'milestone' && <div className="mt-3 space-y-2">
              {sortedMilestones.map(milestone => <div key={milestone.id} className="rounded-lg border border-slate-200 bg-white p-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="text-[11px] font-semibold text-slate-800">{milestone.position}. {milestone.title}</p><p className="mt-0.5 text-[10px] text-slate-500">{milestone.delivery_days} days · {formatMarketplacePrice(milestone.amount_kes, 'KES')}</p></div>
                  <span className="shrink-0 text-[9px] font-semibold text-slate-500">{milestoneStatusLabel[milestone.status]}</span>
                </div>
                {viewerRole === 'buyer' && milestone.status === 'pending' && nextMilestone?.id === milestone.id && <button type="button" disabled={isSaving} onClick={() => void createMilestoneOrder(contract, milestone)} className="mt-2 rounded-md bg-emerald-700 px-2 py-1.5 text-[10px] font-bold text-white disabled:opacity-50">Create payment order</button>}
                {viewerRole === 'buyer' && milestone.status === 'awaiting_payment' && <button type="button" onClick={onOpenOrders} className="mt-2 rounded-md border border-emerald-300 px-2 py-1.5 text-[10px] font-bold text-emerald-800">Pay from Orders</button>}
                {viewerRole === 'seller' && milestone.status === 'awaiting_payment' && <p className="mt-1 text-[10px] text-slate-500">Waiting for the buyer to pay in Orders.</p>}
              </div>)}
            </div>}
            {contract.status === 'active' && contract.contract_type === 'hourly' && <div className="mt-3 space-y-2">
              {viewerRole === 'seller' && <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
                <p className="text-[10px] font-bold text-slate-700">Submit time for buyer approval</p>
                <div className="grid grid-cols-[90px_1fr] gap-2">
                  <label className="text-[9px] font-semibold text-slate-500">Hours
                    <input type="number" min="0.25" max="24" step="0.25" value={entryHours[contract.id] || ''} onChange={event => setEntryHours(current => ({ ...current, [contract.id]: event.target.value }))} className="mt-1 w-full rounded border border-slate-200 px-2 py-1.5 text-xs" />
                  </label>
                  <label className="text-[9px] font-semibold text-slate-500">Work summary
                    <input maxLength={1000} value={entryDescriptions[contract.id] || ''} onChange={event => setEntryDescriptions(current => ({ ...current, [contract.id]: event.target.value }))} placeholder="What work was completed?" className="mt-1 w-full rounded border border-slate-200 px-2 py-1.5 text-xs" />
                  </label>
                </div>
                <button type="button" disabled={isSaving} onClick={() => void submitTimeEntry(contract)} className="rounded-md bg-emerald-700 px-2 py-1.5 text-[10px] font-bold text-white disabled:opacity-50">Submit time</button>
              </div>}
              {contract.time_entries.length > 0 && <div className="space-y-2">
                {[...contract.time_entries].sort((left, right) => right.created_at.localeCompare(left.created_at)).map(entry => <div key={entry.id} className="rounded-lg border border-slate-200 bg-white p-2">
                  <div className="flex items-start justify-between gap-2"><p className="text-[10px] font-semibold text-slate-800">{entry.hours} hours · {formatMarketplacePrice(entry.amount_kes, 'KES')}</p><span className="text-[9px] text-slate-500">{timeStatusLabel[entry.status]}</span></div>
                  <p className="mt-1 whitespace-pre-wrap text-[10px] leading-4 text-slate-600">{entry.description}</p>
                  {viewerRole === 'buyer' && entry.status === 'submitted' && <div className="mt-2 flex gap-2">
                    <button type="button" disabled={isSaving} onClick={() => void runAction(() => reviewMarketplaceContractTimeEntry(entry.id, 'approve'), 'Time approved and invoice order created.', true)} className="rounded-md bg-emerald-700 px-2 py-1.5 text-[10px] font-bold text-white disabled:opacity-50">Approve & create order</button>
                    <button type="button" disabled={isSaving} onClick={() => void runAction(() => reviewMarketplaceContractTimeEntry(entry.id, 'reject'), 'Time entry rejected.')} className="rounded-md border border-rose-200 px-2 py-1.5 text-[10px] font-semibold text-rose-700 disabled:opacity-50">Reject</button>
                  </div>}
                  {viewerRole === 'buyer' && entry.status === 'approved' && <button type="button" disabled={isSaving} onClick={() => void runAction(() => reviewMarketplaceContractTimeEntry(entry.id, 'invoice'), 'Invoice order created. Pay it from Orders.', true)} className="mt-2 rounded-md bg-emerald-700 px-2 py-1.5 text-[10px] font-bold text-white disabled:opacity-50">Create payment order</button>}
                  {viewerRole === 'buyer' && entry.status === 'invoiced' && <button type="button" onClick={onOpenOrders} className="mt-2 rounded-md border border-emerald-300 px-2 py-1.5 text-[10px] font-bold text-emerald-800">Pay from Orders</button>}
                </div>)}
              </div>}
              <button type="button" disabled={isSaving || hasOpenTimeEntries} onClick={() => void runAction(() => completeMarketplaceHourlyContract(contract.id), 'Hourly contract completed.')} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"><Clock3 className="h-3 w-3" /> Complete contract</button>
              {hasOpenTimeEntries && <p className="text-[9px] text-slate-500">Resolve submitted time and open invoices before completing.</p>}
            </div>}
            {contract.status === 'completed' && <p className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800"><FileText className="h-3 w-3" /> Contract complete</p>}
          </article>;
        })}</div>}
    {isSaving && <p className="mt-2 inline-flex items-center gap-1 text-[10px] text-slate-500"><LoaderCircle className="h-3 w-3 animate-spin" /> Saving contract changes…</p>}
  </section>;
}
