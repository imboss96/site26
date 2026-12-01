import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock3,
  DollarSign,
  FileCheck2,
  Layers,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  UserRound,
  Wallet
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProjectIcon } from './ProjectIcon';
import type { ProjectApplication } from '../types';

type PipelineFilter = 'all' | 'invitations' | 'active' | 'review' | 'completed';

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
};

const getApplicationStatus = (application: ProjectApplication) => {
  if (application.inviteStatus === 'completed') return { label: 'Completed', className: 'bg-emerald-50 text-emerald-800' };
  if (application.inviteStatus === 'accepted') return { label: 'Active work', className: 'bg-sky-50 text-sky-800' };
  if (application.inviteStatus === 'invited') return { label: 'Invitation received', className: 'bg-amber-50 text-amber-900' };
  if (application.status === 'needs_utest_update') return { label: 'Profile update needed', className: 'bg-rose-50 text-rose-800' };
  if (application.status === 'pending') return { label: 'Under review', className: 'bg-slate-100 text-slate-700' };
  if (application.inviteStatus === 'declined' || application.status === 'rejected') return { label: 'Not selected', className: 'bg-slate-100 text-slate-600' };
  return { label: 'Approved', className: 'bg-emerald-50 text-emerald-800' };
};

export const FreelancerPipeline: React.FC<{
  onOpenWorkspace: (projectId: string) => void;
  onOpenWallet: () => void;
  onBrowseProjects: () => void;
}> = ({ onOpenWorkspace, onOpenWallet, onBrowseProjects }) => {
  const {
    testerProfile,
    applications,
    projects,
    bugReports,
    taskSubmissions,
    acceptInvite,
    setActiveTab
  } = useApp();
  const [filter, setFilter] = useState<PipelineFilter>('all');

  const myApplications = useMemo(
    () => applications
      .filter(application => application.testerId === testerProfile.id)
      .sort((left, right) => {
        const priority = (application: ProjectApplication) => application.inviteStatus === 'invited'
          ? 0
          : application.inviteStatus === 'accepted'
            ? 1
            : application.status === 'pending'
              ? 2
              : 3;
        return priority(left) - priority(right)
          || new Date(right.appliedDate).getTime() - new Date(left.appliedDate).getTime();
      }),
    [applications, testerProfile.id]
  );
  const myBugReports = bugReports.filter(report => report.testerId === testerProfile.id);
  const myTaskSubmissions = taskSubmissions.filter(submission => submission.testerId === testerProfile.id);
  const submissionsInReview = [...myBugReports, ...myTaskSubmissions]
    .filter(submission => submission.status === 'submitted' || submission.status === 'under_review').length;
  const pendingInvites = myApplications.filter(application => application.inviteStatus === 'invited').length;
  const activeProjects = myApplications.filter(application => application.inviteStatus === 'accepted').length;
  const pendingApplications = myApplications.filter(application => application.status === 'pending').length;
  const completedProjects = myApplications.filter(application => application.inviteStatus === 'completed').length;

  const getProjectSubmissions = (projectId: string) => [
    ...myBugReports.filter(report => report.projectId === projectId),
    ...myTaskSubmissions.filter(submission => submission.projectId === projectId)
  ];

  const filteredApplications = myApplications.filter(application => {
    const projectSubmissions = getProjectSubmissions(application.projectId);
    if (filter === 'invitations') return application.inviteStatus === 'invited';
    if (filter === 'active') return application.inviteStatus === 'accepted';
    if (filter === 'completed') return application.inviteStatus === 'completed';
    if (filter === 'review') {
      return application.status === 'pending'
        || projectSubmissions.some(submission => submission.status === 'submitted' || submission.status === 'under_review');
    }
    return true;
  });

  const openMarketplaceView = (view: 'browse' | 'my-services' | 'orders') => {
    const params = new URLSearchParams(window.location.search);
    params.delete('publicBrowse');
    if (view === 'browse') params.delete('marketplaceView');
    else params.set('marketplaceView', view);
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setActiveTab('marketplace');
  };

  const filterOptions: { id: PipelineFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: myApplications.length },
    { id: 'invitations', label: 'Invitations', count: pendingInvites },
    { id: 'active', label: 'Active', count: activeProjects },
    { id: 'review', label: 'In review', count: pendingApplications + submissionsInReview },
    { id: 'completed', label: 'Completed', count: completedProjects }
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <header className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="flex min-w-0 items-center gap-4">
          {testerProfile.avatar ? (
            <img src={testerProfile.avatar} alt="" className="h-14 w-14 shrink-0 rounded-2xl border border-slate-200 object-cover" referrerPolicy="no-referrer" />
          ) : (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-lg font-bold text-emerald-900">
              {(testerProfile.name || 'F').slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">Freelancer workspace</p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-950">My Work</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Track opportunities, invitations, active work, reviews, and your marketplace services.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                <UserRound className="h-3.5 w-3.5" /> {testerProfile.name || 'Freelancer'}
              </span>
              {testerProfile.country && <span>{testerProfile.country}</span>}
              <span className="inline-flex items-center gap-1 text-amber-700">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                {testerProfile.rating.toFixed(1)} ({testerProfile.totalReviews} reviews)
              </span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openMarketplaceView('my-services')}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <ShoppingBag className="h-4 w-4" /> My services
          </button>
          <button
            type="button"
            onClick={onBrowseProjects}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#1DBF73] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#19a463]"
          >
            <Search className="h-4 w-4" /> Find work
          </button>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Work overview">
        {[
          { label: 'Open invitations', value: pendingInvites, detail: 'Needs your response', icon: Sparkles, color: 'text-amber-700', tile: 'bg-amber-50' },
          { label: 'Active projects', value: activeProjects, detail: 'Accepted engagements', icon: Briefcase, color: 'text-sky-700', tile: 'bg-sky-50' },
          { label: 'Applications in review', value: pendingApplications, detail: 'Waiting for a decision', icon: Clock3, color: 'text-violet-700', tile: 'bg-violet-50' },
          { label: 'Submissions in review', value: submissionsInReview, detail: 'Work awaiting feedback', icon: FileCheck2, color: 'text-emerald-700', tile: 'bg-emerald-50' }
        ].map(({ label, value, detail, icon: Icon, color, tile }) => (
          <article key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">{label}</p>
                <p className="mt-2 text-3xl font-black tracking-tight text-slate-950">{value}</p>
                <p className="mt-1 text-xs text-slate-500">{detail}</p>
              </div>
              <span className={`grid h-10 w-10 place-items-center rounded-xl ${tile} ${color}`}>
                <Icon className="h-5 w-5" />
              </span>
            </div>
          </article>
        ))}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-950">Opportunities & project work</h2>
              <p className="mt-1 text-sm text-slate-500">Follow each opportunity from application through delivery.</p>
            </div>
            <button type="button" onClick={onBrowseProjects} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-emerald-800 hover:text-emerald-900 sm:self-auto">
              Browse opportunities <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto border-b border-slate-200 px-4 py-3 sm:px-5" role="tablist" aria-label="Filter work">
            {filterOptions.map(option => (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={filter === option.id}
                onClick={() => setFilter(option.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filter === option.id
                    ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {option.label}
                <span className={filter === option.id ? 'text-emerald-700' : 'text-slate-400'}>{option.count}</span>
              </button>
            ))}
          </div>

          {filteredApplications.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">
                <Layers className="h-6 w-6" />
              </span>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                {myApplications.length === 0 ? 'Your work pipeline is ready' : `No ${filterOptions.find(option => option.id === filter)?.label.toLowerCase()} items`}
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                {myApplications.length === 0
                  ? 'Explore available project opportunities or publish a service to start connecting with clients.'
                  : 'Try another filter to see more of your applications and project work.'}
              </p>
              {myApplications.length === 0 && (
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={onBrowseProjects} className="rounded-lg bg-[#1DBF73] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#19a463]">Find project work</button>
                  <button type="button" onClick={() => openMarketplaceView('my-services')} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Publish a service</button>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredApplications.map(application => {
                const project = projects.find(item => item.id === application.projectId);
                const submissions = getProjectSubmissions(application.projectId);
                const reviewCount = submissions.filter(submission => submission.status === 'submitted' || submission.status === 'under_review').length;
                const approvedCount = submissions.filter(submission => submission.status === 'approved').length;
                const status = getApplicationStatus(application);
                const canOpenWorkspace = application.inviteStatus === 'accepted';

                return (
                  <article key={application.id} className="p-4 sm:p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-emerald-700">
                          <ProjectIcon name={project?.companyLogo || 'card'} className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-bold text-slate-950">{project?.title || 'Project opportunity'}</h3>
                            <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${status.className}`}>{status.label}</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {project?.company || 'Connectfy client'} · Applied {formatDate(application.appliedDate)}
                          </p>
                          {application.experienceNote && (
                            <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-600">{application.experienceNote}</p>
                          )}
                        </div>
                      </div>

                      {application.inviteStatus === 'invited' ? (
                        <button
                          type="button"
                          onClick={() => acceptInvite(application.id)}
                          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                        >
                          Accept invitation <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      ) : canOpenWorkspace ? (
                        <button
                          type="button"
                          onClick={() => onOpenWorkspace(application.projectId)}
                          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          Open workspace <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      ) : application.status === 'needs_utest_update' ? (
                        <button
                          type="button"
                          onClick={() => setActiveTab('profile_settings')}
                          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
                        >
                          Update profile <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600">
                        <FileCheck2 className="h-3.5 w-3.5" /> {submissions.length} submission{submissions.length === 1 ? '' : 's'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
                        <Clock3 className="h-3.5 w-3.5" /> {reviewCount} in review
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" /> {approvedCount} approved
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">Available balance</p>
                <p className="mt-1 text-2xl font-black text-slate-950">${testerProfile.availableBalance.toFixed(2)}</p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Wallet className="h-5 w-5" /></span>
            </div>
            <p className="mt-3 text-xs text-slate-500">Pending project earnings: ${testerProfile.pendingEscrow.toFixed(2)}</p>
            <button type="button" onClick={onOpenWallet} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:text-emerald-900">
              View wallet and payouts <ArrowRight className="h-4 w-4" />
            </button>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-emerald-700" />
              <h2 className="text-sm font-bold text-slate-900">Marketplace</h2>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">Manage your service listings and see requests from potential clients.</p>
            <div className="mt-4 grid gap-2">
              <button type="button" onClick={() => openMarketplaceView('my-services')} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
                My services <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => openMarketplaceView('orders')} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
                Orders &amp; requests <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => openMarketplaceView('browse')} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
                Browse services <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-sky-700" />
              <h2 className="text-sm font-bold text-slate-900">Your capabilities</h2>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              {testerProfile.devices.length} device{testerProfile.devices.length === 1 ? '' : 's'} listed · {testerProfile.skills?.length ?? 0} skill{testerProfile.skills?.length === 1 ? '' : 's'} on your profile
            </p>
            <button type="button" onClick={() => setActiveTab('profile_settings')} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-950">
              Update profile <ArrowRight className="h-4 w-4" />
            </button>
          </section>

          <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs leading-5 text-sky-900">
            <DollarSign className="mt-0.5 h-4 w-4 shrink-0" />
            Marketplace service requests are unpaid until Connectfy checkout is available. They are tracked separately from this project balance.
          </div>
        </aside>
      </div>
    </div>
  );
};
