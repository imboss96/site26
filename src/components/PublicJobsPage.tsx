import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BriefcaseBusiness, Building2, CalendarDays, Check,
  ChevronDown, Clock3, DollarSign, MapPin, Search, Share2, SlidersHorizontal, X
} from 'lucide-react';
import { fetchJobListings, JobListing } from '../lib/jobBoardService';

type PublicJobsPageProps = {
  onBack: () => void;
  onApply: () => void;
  onSignIn: () => void;
  onJoin: (accountType?: 'tester' | 'client') => void;
};

const jobFilters = ['All jobs', 'Remote', 'On-site', 'Hybrid', 'Full-time', 'Contract', 'Part-time'];

function formatSalary(job: JobListing) {
  if (job.salary_min == null && job.salary_max == null) return 'Pay not listed';
  const amount = (value: number) => `${job.salary_currency} ${Number(value).toLocaleString()}`;
  const range = job.salary_min != null && job.salary_max != null
    ? `${amount(job.salary_min)} – ${amount(job.salary_max)}`
    : amount(job.salary_min ?? job.salary_max!);
  const period = {
    hourly: 'per hour',
    monthly: 'per month',
    yearly: 'per year',
    fixed: 'per project',
    unspecified: ''
  }[job.salary_period];
  return period ? `${range} ${period}` : range;
}

export const PublicJobsPage: React.FC<PublicJobsPageProps> = ({ onBack, onApply, onSignIn, onJoin }) => {
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('All jobs');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(
    () => new URLSearchParams(window.location.search).get('jobId')
  );
  const [showJobDetailsOnMobile, setShowJobDetailsOnMobile] = useState(
    () => Boolean(new URLSearchParams(window.location.search).get('jobId'))
      && window.matchMedia('(max-width: 920px)').matches
  );
  const [shareMessage, setShareMessage] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetchJobListings()
      .then(rows => { if (active) setJobs(rows); })
      .catch(loadError => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Jobs could not be loaded.');
      })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, []);

  const visibleJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return jobs.filter(job => {
      const matchesSearch = !query || [job.title, job.organization_name, job.location, job.description, job.requirements]
        .some(value => String(value || '').toLowerCase().includes(query));
      const matchesFilter = activeFilter === 'All jobs'
        || job.workplace_type === activeFilter
        || job.employment_type === activeFilter;
      return matchesSearch && matchesFilter;
    });
  }, [activeFilter, jobs, search]);

  const selectedJob = visibleJobs.find(job => job.id === selectedJobId) || null;

  useEffect(() => {
    if (isLoading || !selectedJobId || selectedJob) return;
    setSelectedJobId(null);
    setShowJobDetailsOnMobile(false);
  }, [isLoading, selectedJob, selectedJobId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (selectedJobId) params.set('jobId', selectedJobId);
    else params.delete('jobId');
    const query = params.toString();
    window.history.replaceState(
      {},
      document.title,
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    );
  }, [selectedJobId]);

  const selectJob = (jobId: string) => {
    setShareMessage('');
    setSelectedJobId(jobId);
    setShowJobDetailsOnMobile(true);
  };

  const closeJobDetails = () => {
    setSelectedJobId(null);
    setShowJobDetailsOnMobile(false);
  };

  const shareJob = async (job: JobListing) => {
    const url = new URL(window.location.href);
    url.searchParams.set('publicJobs', '1');
    url.searchParams.set('jobId', job.id);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable in this browser.');
      await navigator.clipboard.writeText(url.toString());
      setShareMessage('Job link copied.');
    } catch (shareError) {
      console.error('Unable to copy public job link:', shareError);
      setShareMessage('Could not copy the job link. Try opening the share menu in your browser.');
    }
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => event.preventDefault();

  const renderJobCard = (job: JobListing) => (
    <article key={job.id} className={`public-job-card ${selectedJobId === job.id ? 'is-selected' : ''}`}>
      <div className="public-job-card-main">
        <div className="public-job-card-badges">
          <span className="public-job-open-badge"><span className="public-job-open-dot" aria-hidden="true" />Open</span>
          <span className="public-job-salary-badge"><DollarSign className="h-3.5 w-3.5" />{formatSalary(job)}</span>
        </div>
        <h3>{job.title}</h3>
        <p className="public-job-card-organization"><Building2 className="h-3.5 w-3.5" />{job.organization_name}</p>
        <p className="public-job-description">{job.description}</p>
        <div className="public-job-tags">
          <span>{job.employment_type}</span>
          {job.requirements && <span>Requirements listed</span>}
        </div>
        <div className="public-job-card-footer">
          <div className="public-job-deadline">
            {job.workplace_type} · {job.location || 'Location not specified'}
          </div>
          <button
            type="button"
            className="public-job-details-button"
            onClick={() => selectJob(job.id)}
            aria-label={`View details for ${job.title}`}
            aria-pressed={selectedJobId === job.id}
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );

  return <div className="public-jobs-page">
    <header className="public-jobs-header">
      <div className="public-jobs-header-main">
        <button type="button" className="public-jobs-logo" onClick={onBack} aria-label="Trainluna home"><span>trainluna</span><i>.</i></button>
        <nav className="public-jobs-header-actions" aria-label="Account navigation">
          <button type="button" className="public-jobs-nav-link public-jobs-join-menu-trigger" onClick={() => setMenuOpen(value => !value)} aria-expanded={menuOpen}>
            Join Trainluna <ChevronDown className="h-4 w-4" />
          </button>
          {menuOpen && <div className="public-jobs-join-menu">
            <button type="button" onClick={() => { setMenuOpen(false); onJoin('tester'); }}>Join as a freelancer</button>
            <button type="button" onClick={() => { setMenuOpen(false); onJoin('client'); }}>Join as an organization</button>
          </div>}
          <button type="button" className="public-jobs-nav-link public-jobs-signin" onClick={onSignIn}>Sign in</button>
          <button type="button" className="public-jobs-join-button" onClick={onJoin}>Join</button>
        </nav>
      </div>
      <nav className="public-jobs-category-bar" aria-label="Browse Trainluna">
        <button type="button" className="is-active"><BriefcaseBusiness className="h-4 w-4" />Find jobs</button>
        <button type="button" onClick={onBack}>Browse services</button>
        <span>Roles posted by organizations</span>
      </nav>
    </header>

    <main className="public-jobs-main">
      <section className="public-jobs-results" aria-label="Open jobs">
        <div className="public-jobs-results-heading">
          <div>
            <h1>Explore freelance jobs <span>{visibleJobs.length} {visibleJobs.length === 1 ? 'role' : 'roles'}</span></h1>
            <p>{isLoading ? 'Finding current openings…' : 'Find remote and flexible work from organizations on Trainluna.'}</p>
          </div>
          <div className="public-jobs-sort-label"><SlidersHorizontal className="h-4 w-4" />Newest first</div>
        </div>

        <form className="public-jobs-search" onSubmit={submitSearch} role="search">
          <Search className="public-jobs-search-icon" aria-hidden="true" />
          <input aria-label="Search jobs" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search roles or skills" />
          <button type="submit" aria-label="Search jobs"><Search className="h-5 w-5" /></button>
        </form>

        <div className="public-jobs-filter-row" role="group" aria-label="Filter jobs">
          {jobFilters.map(filter => <button key={filter} type="button" aria-pressed={activeFilter === filter} onClick={() => setActiveFilter(filter)}>{activeFilter === filter && <Check className="h-3.5 w-3.5" />}{filter}</button>)}
        </div>

        {isLoading ? <div className="public-jobs-state"><span className="public-jobs-spinner" />Loading open jobs…</div>
          : error ? <div role="alert" className="public-jobs-state public-jobs-error">{error}</div>
            : visibleJobs.length === 0 ? <div className="public-jobs-empty"><BriefcaseBusiness className="h-8 w-8" /><h3>{jobs.length ? 'No roles match those filters' : 'No open jobs right now'}</h3><p>{jobs.length ? 'Try another search or clear your filters.' : 'Check back soon. Organizations post new opportunities regularly.'}</p>{jobs.length > 0 && <button type="button" onClick={() => { setSearch(''); setActiveFilter('All jobs'); }}>Clear filters</button>}</div>
              : selectedJob ? <div className="public-jobs-split">
                <div className={`public-jobs-list-panel ${showJobDetailsOnMobile ? 'is-mobile-hidden' : ''}`} aria-label="Matching jobs">
                  {visibleJobs.map(renderJobCard)}
                </div>

                <section className={`public-job-detail-panel ${showJobDetailsOnMobile ? 'is-mobile-visible' : ''}`} aria-label="Job details">
                  {selectedJob ? (
                    <>
                      <div className="public-job-detail-toolbar">
                        <button type="button" className="public-job-mobile-back" onClick={() => setShowJobDetailsOnMobile(false)}>
                          <ArrowLeft className="h-4 w-4" /> Back to jobs
                        </button>
                        <div className="public-job-detail-actions">
                          <button type="button" className="public-job-share-button" onClick={() => void shareJob(selectedJob)} aria-label="Copy job link">
                            <Share2 className="h-4 w-4" />
                          </button>
                          <button type="button" className="public-job-apply-button" onClick={onApply}>Apply now <ArrowRight className="h-4 w-4" /></button>
                          <button type="button" className="public-job-close-button" onClick={closeJobDetails} aria-label="Close job details">
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      {shareMessage && <p role="status" className="public-job-share-message">{shareMessage}</p>}
                      <span className="public-job-detail-badge"><BriefcaseBusiness className="h-3.5 w-3.5" />Open opportunity</span>
                      <h2>{selectedJob.title}</h2>
                      <p className="public-job-detail-organization"><Building2 className="h-4 w-4" />{selectedJob.organization_name}</p>
                      <div className="public-job-detail-meta">
                        <span><MapPin className="h-4 w-4" />{selectedJob.workplace_type}</span>
                        <span><Clock3 className="h-4 w-4" />{selectedJob.employment_type}</span>
                        <span><DollarSign className="h-4 w-4" />{selectedJob.salary_period === 'unspecified' ? 'Compensation' : `Paid ${selectedJob.salary_period}`}</span>
                        <span><MapPin className="h-4 w-4" />{selectedJob.location || 'Location not specified'}</span>
                      </div>
                      <div className="public-job-detail-section">
                        <h3>Compensation</h3>
                        <p>{formatSalary(selectedJob)}</p>
                      </div>
                      {selectedJob.application_deadline && (
                        <div className="public-job-detail-section">
                          <h3>Application deadline</h3>
                          <p><CalendarDays className="h-4 w-4" />{new Date(`${selectedJob.application_deadline}T00:00:00`).toLocaleDateString()}</p>
                        </div>
                      )}
                      {selectedJob.requirements && (
                        <div className="public-job-detail-section">
                          <h3>Required skills and qualifications</h3>
                          <p className="public-job-detail-preline">{selectedJob.requirements}</p>
                        </div>
                      )}
                      <div className="public-job-detail-section">
                        <h3>Job description</h3>
                        <p className="public-job-detail-subheading">Role overview</p>
                        <p className="public-job-detail-preline">{selectedJob.description}</p>
                      </div>
                    </>
                  ) : (
                    <div className="public-job-detail-empty">
                      <BriefcaseBusiness className="h-7 w-7" />
                      <h3>Select a job to view details</h3>
                      <p>Choose an opportunity from the list to see its description and application details.</p>
                    </div>
                  )}
                </section>
              </div>
              : <div className={`public-jobs-card-grid ${visibleJobs.length === 1 ? 'has-single-job' : ''}`}>{visibleJobs.map(renderJobCard)}</div>}
      </section>
    </main>

    <footer className="public-jobs-footer">
      <div className="public-jobs-footer-columns">
        <div><button type="button" className="public-jobs-footer-logo" onClick={onBack}>trainluna<i>.</i></button><p>Find great work. Build your future.</p></div>
        <div><h2>Explore</h2><button type="button" onClick={onBack}>Browse services</button><span>Find jobs</span><button type="button" onClick={onJoin}>Join Trainluna</button></div>
        <div><h2>For clients</h2><button type="button" onClick={() => onJoin('client')}>Post a job</button><button type="button" onClick={onSignIn}>Sign in</button></div>
        <div><h2>For freelancers</h2><button type="button" onClick={onJoin}>Create your profile</button><button type="button" onClick={onSignIn}>Track applications</button></div>
        <div><h2>Company</h2><a href="/terms">Terms of Service</a><a href="/privacy">Privacy Policy</a></div>
      </div>
      <div className="public-jobs-footer-bottom"><span>© Trainluna 2026. All rights reserved.</span><span>Opportunities for everyone.</span></div>
    </footer>
  </div>;
};
