import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BriefcaseBusiness, Building2, CalendarDays, Check,
  ChevronDown, Clock3, MapPin, Search, SlidersHorizontal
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
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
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

  const submitSearch = (event: FormEvent<HTMLFormElement>) => event.preventDefault();

  return <div className="public-jobs-page">
    <header className="public-jobs-header">
      <div className="public-jobs-header-main">
        <button type="button" className="public-jobs-logo" onClick={onBack} aria-label="Trainluna home"><span>trainluna</span><i>.</i></button>
        <form className="public-jobs-search" onSubmit={submitSearch} role="search">
          <Search className="public-jobs-search-icon" aria-hidden="true" />
          <input aria-label="Search jobs" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search jobs, titles, or organizations" />
          <button type="submit" aria-label="Search jobs"><Search className="h-5 w-5" /></button>
        </form>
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
      <div className="public-jobs-breadcrumb"><button type="button" onClick={onBack}><ArrowLeft className="h-4 w-4" /> Trainluna home</button><span>/</span><span>Jobs</span></div>
      <section className="public-jobs-hero">
        <div>
          <p className="public-jobs-eyebrow">Trainluna opportunities</p>
          <h1>Find work that moves you forward.</h1>
          <p className="public-jobs-hero-copy">Explore roles posted by organizations on Trainluna. Create a freelancer profile to apply and track your applications.</p>
        </div>
        <div className="public-jobs-hero-count"><strong>{jobs.length}</strong><span>open {jobs.length === 1 ? 'role' : 'roles'}</span><BriefcaseBusiness className="h-5 w-5" /></div>
      </section>

      <section className="public-jobs-results" aria-label="Open jobs">
        <div className="public-jobs-results-heading">
          <div><h2>Open opportunities</h2><p>{isLoading ? 'Finding current openings…' : `${visibleJobs.length} ${visibleJobs.length === 1 ? 'role' : 'roles'} to explore`}</p></div>
          <div className="public-jobs-sort-label"><SlidersHorizontal className="h-4 w-4" />Newest first</div>
        </div>

        <div className="public-jobs-filter-row" role="group" aria-label="Filter jobs">
          {jobFilters.map(filter => <button key={filter} type="button" aria-pressed={activeFilter === filter} onClick={() => setActiveFilter(filter)}>{activeFilter === filter && <Check className="h-3.5 w-3.5" />}{filter}</button>)}
        </div>

        {isLoading ? <div className="public-jobs-state"><span className="public-jobs-spinner" />Loading open jobs…</div>
          : error ? <div role="alert" className="public-jobs-state public-jobs-error">{error}</div>
            : visibleJobs.length === 0 ? <div className="public-jobs-empty"><BriefcaseBusiness className="h-8 w-8" /><h3>{jobs.length ? 'No roles match those filters' : 'No open jobs right now'}</h3><p>{jobs.length ? 'Try another search or clear your filters.' : 'Check back soon. Organizations post new opportunities regularly.'}</p>{jobs.length > 0 && <button type="button" onClick={() => { setSearch(''); setActiveFilter('All jobs'); }}>Clear filters</button>}</div>
              : <div className="public-jobs-list">{visibleJobs.map(job => {
                const expanded = expandedJobId === job.id;
                return <article key={job.id} className="public-job-card">
                  <div className="public-job-card-main">
                    <div className="public-job-company-line"><span className="public-job-company-icon"><Building2 className="h-4 w-4" /></span><span>{job.organization_name}</span><i aria-hidden="true" /></div>
                    <h3>{job.title}</h3>
                    <div className="public-job-tags"><span>{job.employment_type}</span><span>{job.workplace_type}</span>{job.location && <span><MapPin className="h-3.5 w-3.5" />{job.location}</span>}</div>
                    <p className="public-job-salary">{formatSalary(job)}</p>
                    <p className={`public-job-description ${expanded ? 'is-expanded' : ''}`}>{job.description}</p>
                    {expanded && job.requirements && <p className="public-job-requirements"><strong>Requirements</strong><br />{job.requirements}</p>}
                    <div className="public-job-card-footer">
                      <div className="public-job-deadline">{job.application_deadline ? <><CalendarDays className="h-4 w-4" />Apply by {new Date(`${job.application_deadline}T00:00:00`).toLocaleDateString()}</> : <><Clock3 className="h-4 w-4" />Applications open</>}</div>
                      <div className="public-job-card-actions">
                        {(job.requirements || job.description.length > 220) && <button type="button" className="public-job-details-button" onClick={() => setExpandedJobId(expanded ? null : job.id)}>{expanded ? 'Show less' : 'View details'}</button>}
                        <button type="button" className="public-job-apply-button" onClick={onApply}>Apply now <ArrowRight className="h-4 w-4" /></button>
                      </div>
                    </div>
                  </div>
                </article>;
              })}</div>}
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
