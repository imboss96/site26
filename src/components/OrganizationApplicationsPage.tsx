import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  FileText,
  Mail,
  RefreshCw,
  Search,
  Send,
  Users
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  fetchJobApplicationsForJobs,
  fetchOrganizationJobs,
  JobApplication,
  JobApplicationStatus,
  JobListing,
  updateJobApplicationStatus
} from '../lib/jobBoardService';
import { supabase } from '../lib/supabase';
import { JobTaskWorkspace } from './JobTaskWorkspace';

type PipelineApplication = JobApplication & { job: JobListing };
type StatusFilter = 'all' | 'closed' | JobApplicationStatus;

const statusLabels: Record<JobApplicationStatus, string> = {
  submitted: 'New application',
  reviewing: 'In review',
  shortlisted: 'Shortlisted',
  approved: 'Offer sent',
  accepted: 'Offer accepted',
  declined: 'Offer declined',
  rejected: 'Not selected',
  withdrawn: 'Withdrawn'
};

const statusFilters: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'All applications' },
  { value: 'submitted', label: 'New' },
  { value: 'reviewing', label: 'In review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'approved', label: 'Offers sent' },
  { value: 'accepted', label: 'Active work' },
  { value: 'closed', label: 'Closed' }
];

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
};

export const OrganizationApplicationsPage: React.FC = () => {
  const { role, setActiveTab } = useApp();
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [applications, setApplications] = useState<PipelineApplication[]>([]);
  const [selectedJobId, setSelectedJobId] = useState(() => (
    new URLSearchParams(window.location.search).get('applicationJob') || 'all'
  ));
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [expandedTasksApplicationId, setExpandedTasksApplicationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingApplicationId, setUpdatingApplicationId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadPipeline = useCallback(async () => {
    setIsLoading(true);
    setError('');
    setNotice('');
    setJobs([]);
    setApplications([]);
    setExpandedTasksApplicationId(null);
    try {
      if (role !== 'client' && role !== 'admin') {
        throw new Error('The application pipeline is available to organization accounts only.');
      }
      if (!supabase) throw new Error('Applications are unavailable because the database is not configured.');
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('Sign in with an organization account to review applications.');

      const organizationJobs = await fetchOrganizationJobs(user.id);
      const applicationRows = await fetchJobApplicationsForJobs(organizationJobs.map(job => job.id));
      const jobsById = new Map(organizationJobs.map(job => [job.id, job]));
      setJobs(organizationJobs);
      setApplications(applicationRows.flatMap(application => {
        const job = jobsById.get(application.job_id);
        return job ? [{ ...application, job }] : [];
      }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Applications could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, [role]);

  useEffect(() => {
    void loadPipeline();
  }, [loadPipeline]);

  useEffect(() => {
    if (!isLoading && selectedJobId !== 'all' && !jobs.some(job => job.id === selectedJobId)) {
      setSelectedJobId('all');
    }
  }, [isLoading, jobs, selectedJobId]);

  const filteredApplications = useMemo(() => {
    const query = search.trim().toLowerCase();
    return applications.filter(application => {
      const matchesJob = selectedJobId === 'all' || application.job_id === selectedJobId;
      const matchesStatus = statusFilter === 'all'
        || (statusFilter === 'closed'
          ? application.status === 'declined' || application.status === 'rejected' || application.status === 'withdrawn'
          : application.status === statusFilter);
      const matchesSearch = !query || [
        application.candidate_name,
        application.candidate_email,
        application.job.title,
        application.cover_letter
      ].join(' ').toLowerCase().includes(query);
      return matchesJob && matchesStatus && matchesSearch;
    });
  }, [applications, search, selectedJobId, statusFilter]);

  const changeApplicationStatus = async (
    applicationId: string,
    status: Exclude<JobApplicationStatus, 'submitted' | 'accepted' | 'declined' | 'withdrawn'>
  ) => {
    setError('');
    setNotice('');
    setUpdatingApplicationId(applicationId);
    try {
      await updateJobApplicationStatus(applicationId, status);
      setApplications(current => current.map(application => (
        application.id === applicationId ? { ...application, status } : application
      )));
      setNotice(status === 'approved'
        ? 'Offer sent. The freelancer can accept or decline it from their account.'
        : 'Application status updated.');
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Application status could not be updated.');
    } finally {
      setUpdatingApplicationId(null);
    }
  };

  const counts = useMemo(() => ({
    total: applications.length,
    new: applications.filter(application => application.status === 'submitted').length,
    reviewing: applications.filter(application => application.status === 'reviewing' || application.status === 'shortlisted').length,
    offersAndActive: applications.filter(application => application.status === 'approved' || application.status === 'accepted').length
  }), [applications]);

  if (role !== 'client' && role !== 'admin') {
    return (
      <section className="mx-auto w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <BriefcaseBusiness className="mx-auto h-9 w-9 text-slate-400" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">Organization pipeline</h1>
        <p className="mt-2 text-sm text-slate-600">Sign in with an organization account to manage job applicants.</p>
        <button type="button" onClick={() => setActiveTab('jobs')} className="mt-5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800">
          Return to jobs
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <header className="rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50 via-white to-sky-50 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <button type="button" onClick={() => setActiveTab('jobs')} className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-800">
              <ArrowLeft className="h-3.5 w-3.5" />Back to job listings
            </button>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">
              <Users className="h-4 w-4" /> Hiring workspace
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">Application Pipeline</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Review candidates, move applications through approval, send offers, and manage tasks after acceptance.
            </p>
          </div>
          <button type="button" onClick={() => void loadPipeline()} disabled={isLoading} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />Refresh
          </button>
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total applications', value: counts.total, icon: Users },
          { label: 'New to review', value: counts.new, icon: FileText },
          { label: 'In review / shortlisted', value: counts.reviewing, icon: Clock3 },
          { label: 'Offers / active work', value: counts.offersAndActive, icon: CheckCircle2 }
        ].map(({ label, value, icon: Icon }) => (
          <article key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-slate-500">{label}</p>
              <Icon className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-2xl font-black text-slate-950">{value}</p>
          </article>
        ))}
      </div>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <label className="relative block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search candidates, roles, or cover letters" className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-600" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Job listing
            <select value={selectedJobId} onChange={event => setSelectedJobId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800">
              <option value="all">All roles</option>
              {jobs.map(job => <option key={job.id} value={job.id}>{job.title}</option>)}
            </select>
          </label>
        </div>

        <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-2" role="group" aria-label="Filter applications by stage">
          {statusFilters.map(filter => (
            <button key={filter.value} type="button" aria-pressed={statusFilter === filter.value} onClick={() => setStatusFilter(filter.value)} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${statusFilter === filter.value ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              {filter.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading your application pipeline…</div>
        ) : filteredApplications.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-12 text-center">
            <BriefcaseBusiness className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-bold text-slate-800">{applications.length ? 'No matching applications' : 'No applications yet'}</p>
            <p className="mt-1 text-sm text-slate-500">{applications.length ? 'Adjust the search or filters to see other candidates.' : 'Applications for your job listings will appear here.'}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredApplications.map(application => (
              <article key={application.id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-sm font-black text-emerald-800">
                      {application.candidate_name.trim().slice(0, 1).toUpperCase() || '?'}
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-slate-950">{application.candidate_name}</h2>
                      <a href={`mailto:${application.candidate_email}`} className="mt-0.5 inline-flex items-center gap-1 text-xs text-emerald-800 underline">
                        <Mail className="h-3 w-3" />{application.candidate_email}
                      </a>
                      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <BriefcaseBusiness className="h-3.5 w-3.5" />{application.job.title}
                        <span aria-hidden="true">·</span>{application.job.organization_name}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">Applied {formatDate(application.created_at)}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                      application.status === 'accepted' ? 'bg-emerald-100 text-emerald-800'
                        : application.status === 'approved' ? 'bg-sky-100 text-sky-800'
                          :                           application.status === 'rejected' || application.status === 'declined' || application.status === 'withdrawn' ? 'bg-slate-100 text-slate-600'
                            : 'bg-amber-50 text-amber-800'
                    }`}>{statusLabels[application.status]}</span>
                    <select
                      aria-label={`Application status for ${application.candidate_name}`}
                      value={application.status}
                      disabled={application.status === 'accepted' || application.status === 'declined' || application.status === 'withdrawn' || Boolean(updatingApplicationId)}
                      onChange={event => void changeApplicationStatus(
                        application.id,
                        event.target.value as Exclude<JobApplicationStatus, 'submitted' | 'accepted' | 'declined' | 'withdrawn'>
                      )}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 disabled:bg-slate-100"
                    >
                      <option value="submitted" disabled>New application</option>
                      <option value="reviewing">In review</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="approved">Offer sent</option>
                      <option value="accepted" disabled>Offer accepted</option>
                      <option value="declined" disabled>Offer declined</option>
                      <option value="rejected">Not selected</option>
                      <option value="withdrawn" disabled>Withdrawn</option>
                    </select>
                    {application.status !== 'accepted' && application.status !== 'approved' && application.status !== 'declined' && application.status !== 'withdrawn' && (
                      <button type="button" onClick={() => void changeApplicationStatus(application.id, 'approved')} disabled={Boolean(updatingApplicationId)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-50">
                        <Send className="h-3.5 w-3.5" />{updatingApplicationId === application.id ? 'Sending offer…' : 'Send offer'}
                      </button>
                    )}
                  </div>
                </div>

                {application.status === 'approved' && (
                  <p className="mt-3 rounded-lg bg-sky-50 px-3 py-2.5 text-xs leading-5 text-sky-900">
                    Offer sent — waiting for the freelancer to accept or decline it from their account.
                  </p>
                )}
                {application.status === 'declined' && (
                  <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-600">The freelancer declined this offer.</p>
                )}
                <div className="mt-4 rounded-lg bg-slate-50 p-3.5">
                  <h3 className="text-xs font-bold text-slate-700">Cover letter</h3>
                  <p className="mt-1 whitespace-pre-line text-sm leading-6 text-slate-700">{application.cover_letter}</p>
                  {application.resume_url && (
                    <a href={application.resume_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 underline">
                      <FileText className="h-3.5 w-3.5" />Open resume
                    </a>
                  )}
                </div>

                {application.status === 'accepted' && (
                  <div className="mt-4">
                    <button type="button" onClick={() => setExpandedTasksApplicationId(current => current === application.id ? null : application.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100">
                      <CheckCircle2 className="h-3.5 w-3.5" />{expandedTasksApplicationId === application.id ? 'Hide task workspace' : 'Manage assigned tasks'}
                    </button>
                    {expandedTasksApplicationId === application.id && <JobTaskWorkspace applicationId={application.id} canManage />}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
};
