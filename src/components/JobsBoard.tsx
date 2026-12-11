import React, { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { BriefcaseBusiness, Building2, CalendarDays, CheckCircle2, Coins, FileText, MapPin, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  createJobListing,
  deleteJobResume,
  acceptJobOffer,
  declineJobOffer,
  fetchJobListings,
  fetchMyLunaPointBalance,
  fetchMyJobApplications,
  fetchOrganizationJobs,
  uploadJobResume,
  JobApplication,
  JobApplicationStatus,
  JobListing,
  JobSalaryPeriod,
  submitJobApplication,
  withdrawJobApplication,
  updateJobListingStatus
} from '../lib/jobBoardService';
import { supabase } from '../lib/supabase';
import { JobTaskWorkspace } from './JobTaskWorkspace';
import { extractCvText, parseCvText } from '../lib/cvImport';
import type { CvImportProgress } from '../lib/cvImport';

const employmentTypes = ['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary'] as const;
const workplaceTypes = ['On-site', 'Hybrid', 'Remote'] as const;

const formatSalary = (job: JobListing) => {
  if (job.salary_min == null && job.salary_max == null) return 'Pay not listed';
  const format = (amount: number) => `${job.salary_currency} ${Number(amount).toLocaleString()}`;
  const range = job.salary_min != null && job.salary_max != null
    ? `${format(job.salary_min)} – ${format(job.salary_max)}`
    : format(job.salary_min ?? job.salary_max!);
  const period = {
    hourly: 'per hour',
    monthly: 'per month',
    yearly: 'per year',
    fixed: 'per project',
    unspecified: ''
  }[job.salary_period];
  return period ? `${range} ${period}` : range;
};

const statusLabels: Record<JobApplicationStatus, string> = {
  submitted: 'Application submitted',
  reviewing: 'In review',
  shortlisted: 'Shortlisted',
  approved: 'Offer received — action needed',
  accepted: 'Offer accepted',
  declined: 'Offer declined',
  rejected: 'Not selected',
  withdrawn: 'Withdrawn'
};

type JobsBoardProps = {
  onManageApplicants: (jobId: string) => void;
};

export const JobsBoard: React.FC<JobsBoardProps> = ({ onManageApplicants }) => {
  const { role, testerProfile, clientProfile, setActiveTab } = useApp();
  const canManageJobs = role === 'client' || role === 'admin';
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [applications, setApplications] = useState<(JobApplication & { job?: { id: string; title: string; organization_name: string; location: string; workplace_type: string } | null })[]>([]);
  const [lunaPoints, setLunaPoints] = useState(0);
  const [search, setSearch] = useState('');
  const [showComposer, setShowComposer] = useState(false);
  const [applyingTo, setApplyingTo] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [respondingApplicationId, setRespondingApplicationId] = useState<string | null>(null);
  const [withdrawingApplicationId, setWithdrawingApplicationId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [organizationName, setOrganizationName] = useState(clientProfile.company || '');
  const [title, setTitle] = useState('');
  const [employmentType, setEmploymentType] = useState<(typeof employmentTypes)[number]>('Full-time');
  const [workplaceType, setWorkplaceType] = useState<(typeof workplaceTypes)[number]>('Hybrid');
  const [location, setLocation] = useState('');
  const [salaryCurrency, setSalaryCurrency] = useState<'KES' | 'USD' | 'EUR' | 'GBP'>('KES');
  const [salaryPeriod, setSalaryPeriod] = useState<JobSalaryPeriod>('hourly');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [deadline, setDeadline] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');

  const [candidateName, setCandidateName] = useState(testerProfile.name || '');
  const [candidateEmail, setCandidateEmail] = useState(testerProfile.email || '');
  const [coverLetter, setCoverLetter] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [isParsingResume, setIsParsingResume] = useState(false);
  const [resumeParseProgress, setResumeParseProgress] = useState('');
  const [resumeParseError, setResumeParseError] = useState('');
  const [resumeParseNotice, setResumeParseNotice] = useState('');

  const loadBoard = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      if (!supabase) throw new Error('Jobs are unavailable because the database is not configured.');
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('Sign in to view job listings.');
      if (canManageJobs) {
        setJobs(await fetchOrganizationJobs(user.id));
        setApplications([]);
      } else {
        const [jobRows, applicationRows, pointBalance] = await Promise.all([
          fetchJobListings(),
          fetchMyJobApplications(),
          fetchMyLunaPointBalance()
        ]);
        setJobs(jobRows);
        setApplications(applicationRows);
        setLunaPoints(pointBalance);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Jobs could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, [canManageJobs]);

  useEffect(() => { void loadBoard(); }, [loadBoard]);

  useEffect(() => {
    if (!canManageJobs) return;
    setOrganizationName(current => current || clientProfile.company || '');
  }, [canManageJobs, clientProfile.company]);

  useEffect(() => {
    setCandidateName(current => current || testerProfile.name || '');
    setCandidateEmail(current => current || testerProfile.email || '');
  }, [testerProfile.email, testerProfile.name]);

  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return jobs.filter(job => !query || `${job.title} ${job.organization_name} ${job.location} ${job.description}`.toLowerCase().includes(query));
  }, [jobs, search]);

  const applicationByJob = useMemo(() => new Map(applications.map(application => [application.job_id, application])), [applications]);

  const handleCreateJob = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      const created = await createJobListing({
        organization_name: organizationName.trim(),
        title: title.trim(),
        employment_type: employmentType,
        workplace_type: workplaceType,
        location: location.trim(),
        description: description.trim(),
        requirements: requirements.trim(),
        salary_min: salaryMin ? Number(salaryMin) : null,
        salary_max: salaryMax ? Number(salaryMax) : null,
        salary_period: salaryMin || salaryMax ? salaryPeriod : 'unspecified',
        salary_currency: salaryCurrency,
        application_deadline: deadline || null
      });
      setJobs(current => [created, ...current]);
      setShowComposer(false);
      setNotice('Your job is published and open for applications.');
      setTitle(''); setLocation(''); setSalaryMin(''); setSalaryMax(''); setDeadline(''); setDescription(''); setRequirements('');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'The job could not be published.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResumeFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setResumeFile(file);
    setResumeParseError('');
    setResumeParseNotice('');
    setResumeParseProgress('');
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (extension === 'doc') {
      setResumeParseNotice('Resume attached. Automatic prefill supports PDF and DOCX; please check your application details manually.');
      input.value = '';
      return;
    }

    setIsParsingResume(true);
    try {
      const text = await extractCvText(file, (progress: CvImportProgress) => {
        setResumeParseProgress(progress.stage === 'ocr'
          ? `Reading scanned page ${progress.page} of ${progress.totalPages}${progress.percent === undefined ? '' : ` · ${progress.percent}%`}`
          : `Reading page ${progress.page} of ${progress.totalPages}`);
      });
      const extracted = parseCvText(text);
      if (extracted.name) setCandidateName(extracted.name);
      if (extracted.email) setCandidateEmail(extracted.email);
      setResumeParseNotice(extracted.name || extracted.email
        ? 'Found details in the CV. Review your name and email before submitting.'
        : 'Resume attached, but a name or email could not be identified. Please enter them manually.');
    } catch (parseError) {
      console.error('Unable to prefill application details from CV:', parseError);
      setResumeParseError(parseError instanceof Error
        ? `Resume attached, but its details could not be read: ${parseError.message}`
        : 'Resume attached, but its details could not be read. Please enter them manually.');
    } finally {
      setIsParsingResume(false);
      setResumeParseProgress('');
      input.value = '';
    }
  };

  const handleApply = async (event: FormEvent<HTMLFormElement>, job: JobListing) => {
    event.preventDefault();
    if (isParsingResume) return;
    if (lunaPoints < 10) {
      setError('You need 10 Luna Points to apply. Buy a Luna Points package to continue.');
      return;
    }
    setError('');
    setNotice('');
    setIsSaving(true);
    let uploadedResumePath: string | null = null;
    try {
      if (resumeFile) uploadedResumePath = await uploadJobResume(job.id, resumeFile);
      const application = await submitJobApplication({
        jobId: job.id,
        candidateName,
        candidateEmail,
        coverLetter,
        resumeUrl: uploadedResumePath || resumeUrl
      });
      setApplications(current => [application, ...current.filter(item => item.id !== application.id)]);
      setLunaPoints(current => Math.max(0, current - 10));
      setApplyingTo(null);
      setCoverLetter(''); setResumeUrl(''); setResumeFile(null);
      setResumeParseError(''); setResumeParseNotice('');
      setNotice(`Your application for ${job.title} was submitted.`);
    } catch (applyError) {
      if (uploadedResumePath) {
        try { await deleteJobResume(uploadedResumePath); }
        catch (cleanupError) { console.warn('Could not remove a resume after the application failed to submit:', cleanupError); }
      }
      setError(applyError instanceof Error ? applyError.message : 'Your application could not be submitted.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleWithdrawApplication = async (application: JobApplication) => {
    setError('');
    setNotice('');
    setWithdrawingApplicationId(application.id);
    try {
      await withdrawJobApplication(application.id);
      const refundedPoints = application.luna_points_spent || 0;
      setApplications(current => current.map(item => item.id === application.id
        ? { ...item, status: 'withdrawn', luna_points_refunded_at: new Date().toISOString() }
        : item));
      setLunaPoints(current => current + refundedPoints);
      setNotice(refundedPoints
        ? `Application withdrawn. ${refundedPoints} Luna Points have been returned to your balance.`
        : 'Application withdrawn.');
    } catch (withdrawError) {
      setError(withdrawError instanceof Error ? withdrawError.message : 'The application could not be withdrawn.');
    } finally {
      setWithdrawingApplicationId(null);
    }
  };

  const handleAcceptOffer = async (applicationId: string) => {
    setError('');
    setNotice('');
    setRespondingApplicationId(applicationId);
    try {
      await acceptJobOffer(applicationId);
      setApplications(current => current.map(application => application.id === applicationId ? { ...application, status: 'accepted' } : application));
      setNotice('Offer accepted. Your task workspace is now available below.');
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : 'The offer could not be accepted.');
    } finally {
      setRespondingApplicationId(null);
    }
  };

  const handleDeclineOffer = async (applicationId: string) => {
    setError('');
    setNotice('');
    setRespondingApplicationId(applicationId);
    try {
      await declineJobOffer(applicationId);
      setApplications(current => current.map(application => application.id === applicationId ? { ...application, status: 'declined' } : application));
      setNotice('You declined the offer.');
    } catch (declineError) {
      setError(declineError instanceof Error ? declineError.message : 'The offer could not be declined.');
    } finally {
      setRespondingApplicationId(null);
    }
  };

  const changeJobStatus = async (job: JobListing) => {
    const nextStatus = job.status === 'published' ? 'closed' : 'published';
    try {
      await updateJobListingStatus(job.id, nextStatus);
      setJobs(current => current.map(item => item.id === job.id ? { ...item, status: nextStatus } : item));
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Job status could not be updated.');
    }
  };

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <header className="rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50 via-white to-sky-50 p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-emerald-800"><BriefcaseBusiness className="h-4 w-4" /> Trainluna Careers</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950">{canManageJobs ? 'Manage Freelance Jobs' : 'Find Freelance Jobs'}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{canManageJobs ? 'Post roles and review applications, offers, and task progress.' : 'Explore roles posted by organizations. Applications, offers, and assigned tasks are managed here.'}</p>
          </div>
          {canManageJobs
            ? <button type="button" onClick={() => setShowComposer(value => !value)} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800">{showComposer ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{showComposer ? 'Close form' : 'Post a job'}</button>
            : <button type="button" onClick={() => setActiveTab('luna_points')} className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-white px-4 py-2.5 text-sm font-bold text-violet-900 shadow-sm transition hover:bg-violet-50"><Coins className="h-4 w-4" />{lunaPoints} Luna Points · Buy</button>}
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      {canManageJobs && showComposer && <form onSubmit={event => void handleCreateJob(event)} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Create a job listing</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700">Organization name<input required maxLength={120} value={organizationName} onChange={event => setOrganizationName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-600" placeholder="Your organization" /></label>
          <label className="text-xs font-semibold text-slate-700">Job title<input required minLength={3} maxLength={160} value={title} onChange={event => setTitle(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-600" placeholder="e.g. Customer Support Associate" /></label>
          <label className="text-xs font-semibold text-slate-700">Employment type<select value={employmentType} onChange={event => setEmploymentType(event.target.value as typeof employmentType)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal">{employmentTypes.map(type => <option key={type}>{type}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-700">Workplace<select value={workplaceType} onChange={event => setWorkplaceType(event.target.value as typeof workplaceType)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal">{workplaceTypes.map(type => <option key={type}>{type}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-700">Location<input maxLength={160} value={location} onChange={event => setLocation(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-600" placeholder="City, country or Remote" /></label>
          <label className="text-xs font-semibold text-slate-700">Application deadline<input type="date" min={new Date().toISOString().slice(0, 10)} value={deadline} onChange={event => setDeadline(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal" /></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-[130px_150px_1fr_1fr]">
          <label className="text-xs font-semibold text-slate-700">Currency<select value={salaryCurrency} onChange={event => setSalaryCurrency(event.target.value as typeof salaryCurrency)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal">{['KES', 'USD', 'EUR', 'GBP'].map(currency => <option key={currency}>{currency}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-700">Pay basis<select value={salaryPeriod} onChange={event => setSalaryPeriod(event.target.value as JobSalaryPeriod)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"><option value="hourly">Per hour</option><option value="monthly">Per month</option><option value="yearly">Per year</option><option value="fixed">Per project</option></select></label>
          <label className="text-xs font-semibold text-slate-700">Minimum pay<input type="number" min="0" step="any" value={salaryMin} onChange={event => setSalaryMin(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal" placeholder="Optional" /></label>
          <label className="text-xs font-semibold text-slate-700">Maximum pay<input type="number" min="0" step="any" value={salaryMax} onChange={event => setSalaryMax(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal" placeholder="Optional" /></label>
        </div>
        <label className="block text-xs font-semibold text-slate-700">Job description<textarea required minLength={30} maxLength={12000} rows={5} value={description} onChange={event => setDescription(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-600" placeholder="Describe the role, responsibilities, and what the successful candidate will do." /></label>
        <label className="block text-xs font-semibold text-slate-700">Requirements<textarea maxLength={8000} rows={3} value={requirements} onChange={event => setRequirements(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-600" placeholder="Skills, qualifications, and experience" /></label>
        <button type="submit" disabled={isSaving} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">{isSaving ? 'Publishing…' : 'Publish job'}</button>
      </form>}

      {!canManageJobs && <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-bold text-slate-900">Open positions</h2><p className="mt-1 text-sm text-slate-500">{filteredJobs.length} role{filteredJobs.length === 1 ? '' : 's'} available</p></div>
        <label className="relative block w-full sm:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search jobs or organizations" className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-600" /></label>
      </div>}

      {canManageJobs && <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Your listings</h2><p className="mt-1 text-sm text-slate-500">Manage roles and review applications.</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">{jobs.length} total</span></div>}

      {isLoading ? <div className="rounded-xl border border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-500">Loading jobs…</div>
        : filteredJobs.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center"><BriefcaseBusiness className="mx-auto h-8 w-8 text-slate-400" /><p className="mt-3 text-sm font-bold text-slate-800">{canManageJobs ? 'No job listings yet' : 'No open jobs found'}</p><p className="mt-1 text-sm text-slate-500">{canManageJobs ? 'Post your first opportunity to start receiving applications.' : 'Check back soon or try another search.'}</p></div>
          : <div className="grid gap-4 lg:grid-cols-2">{filteredJobs.map(job => {
            const existingApplication = applicationByJob.get(job.id);
            const application = existingApplication?.status === 'withdrawn' ? undefined : existingApplication;
            const isDeadlinePassed = Boolean(job.application_deadline && job.application_deadline < new Date().toISOString().slice(0, 10));
            return <article key={job.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800"><Building2 className="h-3.5 w-3.5" />{job.organization_name}</p><h3 className="mt-2 text-lg font-bold leading-snug text-slate-950">{job.title}</h3></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${job.status === 'published' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{job.status === 'published' ? 'Open' : 'Closed'}</span></div>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600"><span className="rounded-full bg-slate-100 px-2.5 py-1">{job.employment_type}</span><span className="rounded-full bg-slate-100 px-2.5 py-1">{job.workplace_type}</span>{job.location && <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1"><MapPin className="h-3 w-3" />{job.location}</span>}</div>
              <p className="mt-3 text-sm font-bold text-slate-800">{formatSalary(job)}</p>
              <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm leading-6 text-slate-600">{job.description}</p>
              {job.requirements && <p className="mt-3 line-clamp-2 whitespace-pre-line text-xs leading-5 text-slate-500"><strong className="text-slate-700">Requirements: </strong>{job.requirements}</p>}
              {job.application_deadline && <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-500"><CalendarDays className="h-3.5 w-3.5" />Apply by {new Date(`${job.application_deadline}T00:00:00`).toLocaleDateString()}</p>}

              {canManageJobs ? <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => onManageApplicants(job.id)} className="job-board-action-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-bold"><Users className="h-4 w-4" />Manage applicants</button>
                <button type="button" onClick={() => void changeJobStatus(job)} className="job-board-action-secondary rounded-lg border px-4 py-2.5 text-sm font-bold">{job.status === 'published' ? 'Close applications' : 'Reopen job'}</button>
              </div> : <div className="mt-4 border-t border-slate-100 pt-4">
                {application ? <div className="space-y-3">
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800"><CheckCircle2 className="h-4 w-4" />{statusLabels[application.status]}</p>
                  {application.status === 'approved' && (
                    <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
                      <p className="text-sm font-bold text-sky-950">Offer from {job.organization_name}</p>
                      <p className="mt-1 text-xs leading-5 text-sky-900">
                        Review the role details and posted compensation ({formatSalary(job)}). Accept to open your task workspace, or decline the offer. No payment is required to accept.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleAcceptOffer(application.id)}
                          disabled={respondingApplicationId === application.id}
                          className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          {respondingApplicationId === application.id ? 'Saving response…' : 'Accept offer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeclineOffer(application.id)}
                          disabled={respondingApplicationId === application.id}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          Decline offer
                        </button>
                      </div>
                    </div>
                  )}
                  {application.status === 'declined' && (
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      You declined this offer. The organization has been updated.
                    </p>
                  )}
                  {application.status === 'submitted' && (
                    <button
                      type="button"
                      onClick={() => void handleWithdrawApplication(application)}
                      disabled={Boolean(withdrawingApplicationId)}
                      className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-50 disabled:opacity-50"
                    >
                      {withdrawingApplicationId === application.id
                        ? 'Withdrawing…'
                        : application.luna_points_spent
                          ? `Withdraw application · return ${application.luna_points_spent} points`
                          : 'Withdraw application'}
                    </button>
                  )}
                  {application.status === 'accepted' && (
                    <JobTaskWorkspace applicationId={application.id} canManage={false} />
                  )}
                </div>
                  : job.status !== 'published' || isDeadlinePassed ? <p className="text-xs font-semibold text-slate-500">Applications are closed.</p>
                    : <button type="button" onClick={() => setApplyingTo(applyingTo === job.id ? null : job.id)} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800">{applyingTo === job.id ? 'Cancel application' : 'Apply now'}</button>}
              </div>}

              {applyingTo === job.id && !canManageJobs && <form onSubmit={event => void handleApply(event, job)} className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Apply to {job.organization_name}</h4>
                    <p className="mt-1 text-xs text-slate-600">This application costs 10 Luna Points. Your balance: <strong>{lunaPoints} points</strong>.</p>
                  </div>
                  {lunaPoints < 10 && <button type="button" onClick={() => setActiveTab('luna_points')} className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-bold text-white hover:bg-violet-800">Buy Luna Points</button>}
                </div>
                <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-700">Your name<input required maxLength={120} value={candidateName} onChange={event => setCandidateName(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-700">Email<input type="email" required maxLength={254} value={candidateEmail} onChange={event => setCandidateEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" /></label></div>
                <label className="block text-xs font-semibold text-slate-700">Cover letter<textarea required minLength={20} maxLength={6000} rows={4} value={coverLetter} onChange={event => setCoverLetter(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" placeholder="Introduce yourself and explain why you are a good fit." /></label>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="flex items-start gap-2.5">
                    <span className="rounded-lg bg-emerald-50 p-2 text-emerald-800"><FileText className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800">Resume <span className="font-normal text-slate-500">(optional)</span></p>
                      <p className="mt-1 text-[11px] leading-4 text-slate-500">Upload a PDF, DOC, or DOCX file up to 10 MB. Only you and the hiring organization can access it.</p>
                    </div>
                  </div>
                  <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-emerald-500 hover:bg-emerald-50">
                    <FileText className="h-4 w-4 text-emerald-700" />{resumeFile ? 'Choose a different resume' : 'Choose resume file'}
                    <input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" disabled={isParsingResume} onChange={event => void handleResumeFileChange(event)} />
                  </label>
                  {resumeFile && <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900"><span className="truncate font-semibold">{resumeFile.name} · {(resumeFile.size / (1024 * 1024)).toFixed(1)} MB</span><button type="button" onClick={() => { setResumeFile(null); setResumeParseError(''); setResumeParseNotice(''); }} aria-label="Remove resume" className="rounded p-1 hover:bg-emerald-100"><Trash2 className="h-4 w-4" /></button></div>}
                  {isParsingResume && <p role="status" className="mt-2 text-xs text-slate-600">{resumeParseProgress || 'Reading CV details…'}</p>}
                  {resumeParseNotice && <p role="status" className="mt-2 text-xs text-emerald-800">{resumeParseNotice}</p>}
                  {resumeParseError && <p role="alert" className="mt-2 text-xs text-rose-700">{resumeParseError}</p>}
                  <label className="mt-3 block text-xs font-semibold text-slate-700">Or add a resume link <span className="font-normal text-slate-500">(optional)</span><input type="url" maxLength={2048} value={resumeUrl} onChange={event => setResumeUrl(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" placeholder="https://…" /></label>
                </div>
                <button type="submit" disabled={isSaving || isParsingResume || lunaPoints < 10} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50">{isParsingResume ? 'Reading resume…' : isSaving ? resumeFile ? 'Uploading resume & submitting…' : 'Submitting…' : 'Submit application · 10 Luna Points'}</button>
              </form>}

            </article>;
          })}</div>}
    </section>
  );
};
