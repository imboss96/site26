import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Search,
  Filter,
  DollarSign,
  Smartphone,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Mic,
  Brain,
  MapPin,
  Eye,
  Bug,
  Info,
  Layers,
  Briefcase,
  FileCheck,
  Plus,
  ExternalLink,
  Link2,
  Image as ImageIcon,
  Edit3
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getProjectAvailabilityLabel, isProjectOpenForApplications, isProjectVisibleToTesters } from '../lib/projectStatus';
import { Project, DeviceType, ProjectCategory, ProjectTrack } from '../types';
import { AddProjectModal } from './AddProjectModal';
import { EditProjectModal } from './EditProjectModal';
import { ProjectIcon } from './ProjectIcon';
import { ProjectApplicationModal } from './ProjectApplicationModal';
import { fetchMyProjectApplicationFormOpens, recordProjectApplicationFormOpen } from '../lib/projectRepository';
import { normalizeGoogleFormsUrl } from '../lib/googleForms';
import evidenceImage from '../../evidence.png';

interface ProjectBoardProps {
  onOpenWorkspace: (projectId: string) => void;
}

export const ProjectBoard: React.FC<ProjectBoardProps> = ({ onOpenWorkspace }) => {
  const {
    projects,
    applications,
    testerProfile,
    acceptInvite,
    submitProjectApplication,
    role,
    adminAccessLevel
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [isAddProjectModalOpen, setIsAddProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDevice, setSelectedDevice] = useState<string>('all');
  
  // Project details page
  const [viewingProject, setViewingProject] = useState<Project | null>(null);
  const [showProjectDetailsOnMobile, setShowProjectDetailsOnMobile] = useState(false);
  const [applyingProject, setApplyingProject] = useState<Project | null>(null);
  const projectDetailsPanelRef = useRef<HTMLElement | null>(null);
  
  const [shareFeedback, setShareFeedback] = useState<{ projectId: string; url: string; error: boolean } | null>(null);
  const [openedFormProjectIds, setOpenedFormProjectIds] = useState<Set<string>>(() => new Set());
  const [formOpenNotice, setFormOpenNotice] = useState('');
  const [formOpenError, setFormOpenError] = useState('');
  const tracks: { id: string; label: string; icon: any }[] = [
    { id: 'all', label: 'All Opportunities', icon: Layers },
    { id: 'general', label: 'General Projects', icon: Briefcase },
    { id: 'data_collection', label: 'AI Data Collection', icon: Mic },
    { id: 'ai_evaluation', label: 'AI Red Teaming & Eval', icon: Brain },
    { id: 'qa_functional', label: 'Functional QA & Bug Bounty', icon: Bug },
    { id: 'special_field', label: 'In-Field & Mystery Audits', icon: MapPin },
    { id: 'ux_research', label: 'UX Research Sessions', icon: Eye }
  ];

  const categories: ProjectCategory[] = [
    'General',
    'Software Development',
    'Research & Surveys',
    'Content & Writing',
    'Design & Creative',
    'Data & Analytics',
    'Marketing',
    'Translation',
    'Other',
    'Payment & Checkout',
    'Functional',
    'Usability',
    'Localization',
    'Security',
    'Exploratory'
  ];

  const devicesList: DeviceType[] = [
    'iOS Mobile',
    'Android Mobile',
    'macOS',
    'Windows',
    'iPad / Tablet',
    'Smart TV',
    'Wearable'
  ];

  // Filtering
  const filteredProjects = projects.filter((proj) => {
    if (!isProjectVisibleToTesters(proj)) return false;

    const matchesSearch =
      proj.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      proj.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
      proj.shortDescription.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesTrack =
      selectedTrack === 'all' || proj.projectTrack === selectedTrack;

    const matchesCategory =
      selectedCategory === 'all' || proj.category === selectedCategory;

    const matchesDevice =
      selectedDevice === 'all' ||
      proj.requiredDevices.includes(selectedDevice as DeviceType);

    return matchesSearch && matchesTrack && matchesCategory && matchesDevice;
  });

  const orderedProjects = [...filteredProjects].sort(
    (left, right) => Number(Boolean(right.isFeatured)) - Number(Boolean(left.isFeatured))
  );

  const getApplicationForProject = (projectId: string) => {
    return applications.find(
      (a) => a.projectId === projectId && a.testerId === testerProfile.id
    );
  };

  const createProjectDetailsUrl = (projectId: string) => {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('project', projectId);
    url.hash = '';
    return url.toString();
  };

  const openProjectDetails = (project: Project) => {
    const url = new URL(window.location.href);
    url.searchParams.set('project', project.id);
    url.searchParams.delete('apply');
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    if (viewingProject) {
      const currentState = window.history.state && typeof window.history.state === 'object'
        ? window.history.state
        : {};
      window.history.replaceState({ ...currentState, projectDetails: true }, '', nextUrl);
    } else {
      window.history.pushState({ projectDetails: true }, '', nextUrl);
    }
    setFormOpenNotice('');
    setFormOpenError('');
    setViewingProject(project);
  };

  const closeProjectDetails = () => {
    if (window.history.state?.projectDetails === true) {
      window.history.back();
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.delete('project');
    url.searchParams.delete('apply');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    setViewingProject(null);
    setShowProjectDetailsOnMobile(false);
  };

  const copyProjectDetailsUrl = async (projectId: string) => {
    const url = createProjectDetailsUrl(projectId);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable in this browser.');
      await navigator.clipboard.writeText(url);
      setShareFeedback({ projectId, url, error: false });
    } catch (error) {
      console.warn('Unable to copy project link:', error);
      setShareFeedback({ projectId, url, error: true });
    }
  };

  useEffect(() => {
    let active = true;
    if (role !== 'tester' || !testerProfile.id) {
      setOpenedFormProjectIds(new Set());
      return () => {
        active = false;
      };
    }

    void fetchMyProjectApplicationFormOpens(testerProfile.id)
      .then((projectIds) => {
        if (active) setOpenedFormProjectIds(new Set(projectIds));
      })
      .catch((error: unknown) => {
        console.error('Unable to load Google Form open history:', error);
        if (active) {
          setFormOpenError(error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
            ? error.message
            : 'Could not load Google Form open history.');
        }
      });

    return () => {
      active = false;
    };
  }, [role, testerProfile.id]);

  const recordFormOpen = (projectId: string) => {
    setFormOpenNotice('');
    setFormOpenError('');
    void recordProjectApplicationFormOpen(projectId)
      .then(() => {
        setOpenedFormProjectIds((previous) => new Set(previous).add(projectId));
        setFormOpenNotice('Google Form opened in a new tab. Trainluna records the open, not whether the form was submitted.');
      })
      .catch((error: unknown) => {
        console.error('Unable to record Google Form open:', error);
        setFormOpenError(error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
          ? error.message
          : 'Could not record this Google Form open.');
      });
  };

  const renderApplyAction = (project: Project, className: string) => {
    const formUrl = normalizeGoogleFormsUrl(project.applicationFormUrl || '');
    if (!formUrl) {
      return (
        <button
          type="button"
          onClick={() => setApplyingProject(project)}
          className={className}
        >
          Apply to this project
        </button>
      );
    }

    return (
      <div className="space-y-1">
        <a
          href={formUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => recordFormOpen(project.id)}
          className={`${className} inline-flex items-center justify-center gap-1.5`}
        >
          {openedFormProjectIds.has(project.id) ? 'Open Google Form again' : 'Apply with Google Form'}
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        {openedFormProjectIds.has(project.id) && (
          <p className="text-center text-[11px] font-medium text-slate-500">Form opened · submission not confirmed</p>
        )}
      </div>
    );
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const projectId = params.get('project');
    if (!projectId) return;

    const project = projects.find((item) => item.id === projectId);
    if (!project || !isProjectVisibleToTesters(project)) return;

    const alreadyApplied = applications.some((application) =>
      application.projectId === project.id && application.testerId === testerProfile.id
    );
    const shouldOpenApplication = params.get('apply') === '1' && role === 'tester'
      && !alreadyApplied && isProjectOpenForApplications(project)
      && !normalizeGoogleFormsUrl(project.applicationFormUrl || '');
    setViewingProject(project);
    if (shouldOpenApplication) {
      setApplyingProject(project);
    }

    params.delete('apply');
    const query = params.toString();
    window.history.replaceState(window.history.state, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  }, [projects, applications, testerProfile.id, role]);

  useEffect(() => {
    const handlePopState = () => {
      const projectId = new URLSearchParams(window.location.search).get('project');
      const project = projects.find((item) => item.id === projectId);
      setViewingProject(project && isProjectVisibleToTesters(project) ? project : null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [projects]);

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 920px)');
    const updateMobileDetails = () => setShowProjectDetailsOnMobile(Boolean(viewingProject) && mobileQuery.matches);
    updateMobileDetails();
    mobileQuery.addEventListener('change', updateMobileDetails);
    return () => mobileQuery.removeEventListener('change', updateMobileDetails);
  }, [viewingProject]);

  useEffect(() => {
    projectDetailsPanelRef.current?.scrollTo(0, 0);
  }, [viewingProject?.id]);

  const getTrackBadge = (track?: ProjectTrack) => {
    const badgeClass = 'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold';
    switch (track) {
      case 'data_collection':
        return (
          <span className={`${badgeClass} border-violet-200 bg-violet-50 text-violet-700`}>
            <Mic className="w-3 h-3" /> Data Collection
          </span>
        );
      case 'ai_evaluation':
        return (
          <span className={`${badgeClass} border-indigo-200 bg-indigo-50 text-indigo-700`}>
            <Brain className="w-3 h-3" /> AI Red Teaming
          </span>
        );
      case 'special_field':
        return (
          <span className={`${badgeClass} border-emerald-200 bg-emerald-50 text-emerald-700`}>
            <MapPin className="w-3 h-3" /> Field Audit
          </span>
        );
      case 'ux_research':
        return (
          <span className={`${badgeClass} border-amber-200 bg-amber-50 text-amber-800`}>
            <Eye className="w-3 h-3" /> UX Research
          </span>
        );
      case 'general':
        return (
          <span className={`${badgeClass} border-sky-200 bg-sky-50 text-sky-700`}>
            <Briefcase className="h-3 w-3" /> General Project
          </span>
        );
      case 'qa_functional':
        return (
          <span className={`${badgeClass} border-blue-200 bg-blue-50 text-blue-700`}>
            <Bug className="h-3 w-3" /> Software QA
          </span>
        );
      default:
        return (
          <span className={`${badgeClass} border-slate-200 bg-slate-100 text-slate-700`}>
            <Layers className="w-3 h-3" /> Project
          </span>
        );
    }
  };

  return (
    <div className={viewingProject ? 'space-y-0' : 'space-y-6'}>
      <div
        aria-hidden={Boolean(viewingProject)}
        className={`${viewingProject ? 'hidden' : ''} bg-[#0B132B] border border-[#1E2E4E] rounded-2xl p-4 sm:p-6 relative overflow-hidden w-full max-w-full shadow-lg`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-2xl font-black text-white tracking-tight break-words">
                Freelance Projects
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#00A3E0]/15 text-[#00A3E0] border border-[#00A3E0]/30 shrink-0">
                {projects.length} Projects
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              Find freelance work across software, research, writing, design, data, and specialist fields. Apply directly, track your status, and submit your work.
            </p>
          </div>

          <div className="flex items-center space-x-2 w-full md:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#00A3E0] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search projects, companies..."
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#00A3E0]"
              />
            </div>

            {role !== 'tester' && (
              <button
                onClick={() => setIsAddProjectModalOpen(true)}
                className="px-3.5 py-2 bg-[#007AFF] hover:bg-[#0066EE] text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 transition shadow-md shadow-[#007AFF]/25 shrink-0 whitespace-nowrap active:scale-95"
                title="Add a new project to listings"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Post Project</span>
              </button>
            )}
          </div>
        </div>

        {/* Track Category Filter Bar */}
        <div className="mt-4 pt-3 border-t border-[#1E2E4E] w-full max-w-full overflow-hidden">
          <div className="flex items-center space-x-2 overflow-x-auto pb-2 scrollbar-none w-full min-w-0">
            {tracks.map((t) => {
              const Icon = t.icon;
              const isSelected = selectedTrack === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTrack(t.id)}
                  className={`market-track-filter ${isSelected ? 'market-track-filter-selected' : ''} px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition shrink-0 whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#007AFF] text-white shadow-sm shadow-[#007AFF]/30'
                      : 'bg-[#080D1A] text-slate-300 border border-[#1E2E4E] hover:text-white hover:border-[#00A3E0]/50'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-[#00A3E0]'}`} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Secondary Filter Dropdowns */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs w-full min-w-0">
          <span className="text-slate-400 flex items-center gap-1 mr-1 shrink-0">
            <Filter className="w-3.5 h-3.5 text-[#00A3E0]" /> Filter by:
          </span>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="bg-[#080D1A] border border-[#1E2E4E] text-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#00A3E0] flex-1 sm:flex-none min-w-[130px]"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={selectedDevice}
            onChange={(e) => setSelectedDevice(e.target.value)}
            className="bg-[#080D1A] border border-[#1E2E4E] text-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#00A3E0] flex-1 sm:flex-none min-w-[130px]"
          >
            <option value="all">All Hardware</option>
            {devicesList.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          {(selectedTrack !== 'all' || selectedCategory !== 'all' || selectedDevice !== 'all' || searchTerm) && (
            <button
              onClick={() => {
                setSelectedTrack('all');
                setSelectedCategory('all');
                setSelectedDevice('all');
                setSearchTerm('');
              }}
              className="text-xs text-[#00A3E0] hover:text-[#38BDF8] underline ml-1 shrink-0 font-medium"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {shareFeedback && (
        <div role={shareFeedback.error ? 'alert' : 'status'} className={`rounded-xl border p-3 text-xs ${shareFeedback.error ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
          <p className="font-semibold">
            {shareFeedback.error
            ? 'Could not copy automatically. Copy the project link below.'
            : 'Project link copied.'}
          </p>
          {shareFeedback.error && (
            <input
            aria-label="Project link"
              readOnly
              value={shareFeedback.url}
              onFocus={(event) => event.currentTarget.select()}
              className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono text-[11px] text-slate-800"
            />
          )}
          {formOpenError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">Google Form opened, but click tracking failed: {formOpenError}</p>}
          {formOpenNotice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{formOpenNotice}</p>}
        </div>
      )}

      <div className={viewingProject ? 'project-view-split' : 'project-board-grid w-full min-w-0 auto-rows-fr gap-4 sm:gap-5'}>
        <div
          role="region"
          aria-label="Project listings"
          className={viewingProject ? `project-view-list-panel ${showProjectDetailsOnMobile ? 'is-mobile-hidden' : ''}` : 'contents'}
        >
      {/* Projects Grid */}
        {orderedProjects.map((project) => {
          const isQA = !project.projectTrack || project.projectTrack === 'qa_functional';
          const paymentAmount = isQA
            ? project.bountyStructure.critical
            : project.taskRate || project.bountyStructure.testCaseBounty;
          const paymentBasis = isQA
            ? 'per approved defect'
            : `per ${project.taskUnitName?.replace(/^per\s+/i, '') || 'approved submission'}`;
          const paymentLabel = isQA
            ? `Up to $${Number(paymentAmount).toLocaleString()}`
            : `$${Number(paymentAmount).toFixed(2)}`;

          return (
            <article
              key={project.id}
              onClick={() => openProjectDetails(project)}
              className={`group flex min-h-[260px] min-w-0 cursor-pointer flex-col rounded-2xl border bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lg ${viewingProject?.id === project.id ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {project.isFeatured && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                      <Sparkles className="h-3 w-3" /> Featured
                    </span>
                  )}
                  {getTrackBadge(project.projectTrack)}
                </div>
                <div className="shrink-0 text-right">
                  <span
                    title={paymentBasis}
                    aria-label={`${paymentLabel} ${paymentBasis}`}
                    className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <DollarSign className="h-3.5 w-3.5" />{paymentLabel}
                  </span>
                </div>
              </div>

              <h3 className="mt-4 line-clamp-2 min-h-[3.5rem] text-lg font-bold leading-7 text-slate-950 transition group-hover:text-blue-700">
                {project.title}
              </h3>
              <p className="mt-2 line-clamp-2 min-h-[3rem] text-sm leading-6 text-slate-600">
                {project.shortDescription}
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {[project.category, ...project.requiredDevices.slice(0, 1)].map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                    {tag !== project.category && <Smartphone className="h-3 w-3 text-emerald-700" />}
                    {tag}
                  </span>
                ))}
              </div>

              <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
                <p className="flex min-w-0 items-center gap-1.5 truncate text-xs font-medium text-slate-600">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {project.supportedCountries.join(', ') || 'Global'}
                </p>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    openProjectDetails(project);
                  }}
                  aria-label={`View ${project.title} details`}
                  title="View project details"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-800 transition hover:bg-slate-200"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Project details */}
      {viewingProject && (
        <article
          ref={projectDetailsPanelRef}
          aria-labelledby="project-details-title"
          className={`project-view-detail-panel overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-sm ${showProjectDetailsOnMobile ? 'is-mobile-visible' : 'is-mobile-hidden'}`}
        >
          <header className="border-b border-slate-200 bg-slate-50 px-4 py-4 sm:px-5 sm:py-5">
            <button type="button" onClick={closeProjectDetails} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-slate-950">
              <ArrowLeft className="h-4 w-4" /> Back to projects
            </button>
            <div className="mt-3 flex items-start gap-3 sm:gap-4">
              <ProjectIcon name={viewingProject.companyLogo} className="mt-1 h-8 w-8 shrink-0 text-[#00A3E0]" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {getTrackBadge(viewingProject.projectTrack)}
                  <span className="truncate text-sm font-medium text-slate-500">{viewingProject.company}</span>
                </div>
                <h1 id="project-details-title" className="mt-2 break-words text-2xl font-bold leading-tight text-slate-950 sm:text-3xl">
                  {viewingProject.title}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-500">
                    {Math.max(0, viewingProject.slotsTotal - viewingProject.slotsFilled)} of {viewingProject.slotsTotal} slots remaining
                  </span>
                  <span className="inline-flex rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600">
                    {getProjectAvailabilityLabel(viewingProject.status, viewingProject.startsAt, viewingProject.slotsFilled, viewingProject.slotsTotal)}
                  </span>
                </div>
              </div>
            </div>
          </header>

          <div className="project-view-detail-content">
            <div className="project-view-overview min-w-0 space-y-5 text-sm">
              <div>
                <h2 className="mb-2 text-lg font-bold text-slate-900">Campaign Overview</h2>
                <p className="text-sm leading-7 text-slate-600">
                  {viewingProject.fullOverview}
                </p>
              </div>

              {viewingProject.resources && viewingProject.resources.length > 0 && (
                <div className="p-3 bg-sky-50 rounded-xl border border-sky-200">
                  <h4 className="font-semibold text-sky-800 mb-2">Project Resources</h4>
                  <div className="space-y-1.5">
                    {viewingProject.resources.map((resource) => (
                      <a key={`${resource.label}-${resource.url}`} href={resource.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sky-700 hover:text-sky-900 underline underline-offset-2">
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>{resource.label}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Deliverables Guide if non-QA */}
              {viewingProject.deliverablesGuide && (
                <div className="space-y-3 rounded-xl border border-[#d8c8ff] bg-[#f3ebff] p-4 text-slate-800">
                  <div className="flex items-center space-x-2 text-violet-700 font-semibold">
                    <Info className="w-4 h-4" />
                    <h2>Deliverable Specifications & Quality Gates</h2>
                  </div>
                  <p className="text-sm leading-6 text-slate-700">
                    {viewingProject.deliverablesGuide.instructions}
                  </p>
                  <div className="grid grid-cols-1 gap-2 pt-1 text-sm sm:grid-cols-3">
                    <div className="p-2 bg-white/80 rounded-lg border border-violet-200">
                      <span className="text-slate-600 block">Format:</span>
                      <strong className="text-slate-900">{viewingProject.deliverablesGuide.fileFormat}</strong>
                    </div>
                    <div className="p-2 bg-white/80 rounded-lg border border-violet-200">
                      <span className="text-slate-600 block">Work Items:</span>
                      <strong className="text-slate-900">{viewingProject.deliverablesGuide.sampleCountRequired} items</strong>
                    </div>
                    <div className="p-2 bg-white/80 rounded-lg border border-violet-200">
                      <span className="text-slate-600 block">Payment per Unit:</span>
                      <strong className="text-emerald-700">${viewingProject.taskRate?.toFixed(2)}</strong>
                    </div>
                  </div>
                  <div className="pt-1">
                    <span className="mb-2 block font-semibold text-violet-700">Acceptance Criteria</span>
                    <ul className="space-y-2 text-sm text-slate-700">
                      {viewingProject.deliverablesGuide.acceptanceCriteria.map((c, i) => (
                        <li key={i} className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h2 className="mb-2 block font-semibold text-emerald-700">
                    In-Scope Requirements:
                  </h2>
                  <ul className="list-inside list-disc space-y-2 text-sm leading-6 text-slate-700">
                    {viewingProject.inScope.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h2 className="mb-2 block font-semibold text-rose-700">
                    Out of Scope:
                  </h2>
                  <ul className="list-inside list-disc space-y-2 text-sm leading-6 text-slate-600">
                    {viewingProject.outOfScope.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Payment breakdown */}
              {!viewingProject.projectTrack || viewingProject.projectTrack === 'qa_functional' ? (
                <div className="slot-payout-highlight rounded-xl border border-[#E7C47B] p-3">
                  <h4 className="mb-2 font-semibold text-slate-900">Slot Payout Rates</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    <div className="rounded-lg border border-[#E6AAAA] bg-[#FCEAEA] p-2">
                      <span className="block text-[11px] text-[#9E4141]">Critical Defect</span>
                      <span className="text-sm font-bold text-[#B94F4F]">
                        ${viewingProject.bountyStructure.critical}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[#EAD9B0] bg-[#FFF9E8] p-2">
                      <span className="block text-[11px] text-[#806018]">High Defect</span>
                      <span className="text-sm font-bold text-[#9A6714]">
                        ${viewingProject.bountyStructure.high}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[#91D2D5] bg-[#E3F4F5] p-2">
                      <span className="block text-[11px] text-[#28676A]">Medium Defect</span>
                      <span className="text-sm font-bold text-[#087F8C]">
                        ${viewingProject.bountyStructure.medium}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[#A7D2B7] bg-[#E7F4EC] p-2">
                      <span className="block text-[11px] text-[#3E6C52]">Test Run Slot Payout</span>
                      <span className="text-sm font-bold text-[#287A59]">
                        ${viewingProject.bountyStructure.testCaseBounty}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="slot-payout-highlight rounded-xl border border-[#E7C47B] p-3">
                  <h4 className="mb-1 font-semibold text-[#76500F]">Compensation</h4>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Payment per {viewingProject.taskUnitName?.replace(/^per\s+/i, '') || 'approved submission'}</span>
                    <span className="font-black text-emerald-700">
                      ${viewingProject.taskRate?.toFixed(2) || viewingProject.bountyStructure.testCaseBounty || '45.00'}
                    </span>
                  </div>
                </div>
              )}

              {shareFeedback?.projectId === viewingProject.id && (
                <div role={shareFeedback.error ? 'alert' : 'status'} className={`rounded-xl border p-3 text-sm ${shareFeedback.error ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                  <p className="font-semibold">{shareFeedback.error ? 'Could not copy automatically. Copy the project link below.' : 'Project link copied.'}</p>
                  {shareFeedback.error && (
                    <input
                      aria-label="Project link"
                      readOnly
                      value={shareFeedback.url}
                      onFocus={(event) => event.currentTarget.select()}
                      className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono text-xs text-slate-800"
                    />
                  )}
                </div>
              )}
              {formOpenError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Google Form opened, but click tracking failed: {formOpenError}</p>}
              {formOpenNotice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{formOpenNotice}</p>}
            </div>

            <aside className="project-view-glance space-y-4">
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h2 className="text-base font-bold text-slate-900">Project at a glance</h2>
                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Category</dt>
                    <dd className="mt-1 font-medium text-slate-800">{viewingProject.category}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Supported locations</dt>
                    <dd className="mt-1 font-medium text-slate-800">{viewingProject.supportedCountries.join(', ') || 'Global'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Required devices</dt>
                    <dd className="mt-1 font-medium text-slate-800">{viewingProject.requiredDevices.join(', ') || 'No specific device'}</dd>
                  </div>
                  {viewingProject.startsAt && (
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Starts</dt>
                      <dd className="mt-1 font-medium text-slate-800">{viewingProject.startsAt}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Application deadline</dt>
                    <dd className="mt-1 font-medium text-slate-800">{viewingProject.deadline || 'Not specified'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Open slots</dt>
                    <dd className="mt-1 font-medium text-slate-800">{Math.max(0, viewingProject.slotsTotal - viewingProject.slotsFilled)} of {viewingProject.slotsTotal}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total project budget</dt>
                    <dd className="mt-1 font-medium text-slate-800">${viewingProject.totalBudget.toLocaleString()}</dd>
                  </div>
                </dl>
              </section>
            </aside>
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 p-4 sm:px-8 sm:py-5">
              {(role === 'admin' || adminAccessLevel === 'project_manager') && adminAccessLevel !== 'reviewer' ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-semibold text-slate-600">Admin task controls</span>
                  <button
                    type="button"
                    onClick={() => void copyProjectDetailsUrl(viewingProject.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Share project details
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProject(viewingProject);
                      closeProjectDetails();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#007AFF] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0066EE]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit task
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyProjectDetailsUrl(viewingProject.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Share project details
                  </button>
                  {getApplicationForProject(viewingProject.id)?.inviteStatus === 'accepted' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenWorkspace(viewingProject.id);
                        closeProjectDetails();
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-xs font-bold text-white transition hover:bg-emerald-500"
                    >
                      Open Workspace
                    </button>
                  ) : getApplicationForProject(viewingProject.id)?.inviteStatus === 'invited' ? (
                    <button
                      type="button"
                      onClick={() => acceptInvite(getApplicationForProject(viewingProject.id)!.id)}
                      className="px-4 py-2 rounded-xl bg-amber-500 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
                    >
                      Accept Project Invitation
                    </button>
                  ) : getApplicationForProject(viewingProject.id) ? (
                    <span className="self-center text-xs font-semibold text-amber-700">
                      Application {getApplicationForProject(viewingProject.id)?.status === 'rejected' ? 'not selected' : 'under review'}
                    </span>
                  ) : role === 'tester' && isProjectOpenForApplications(viewingProject) ? (
                    renderApplyAction(viewingProject, 'rounded-xl bg-[#007AFF] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0066EE]')
                  ) : (
                    <span className="self-center text-xs font-semibold text-slate-600">
                      {isProjectOpenForApplications(viewingProject) ? 'Sign in as a freelancer to apply.' : 'Applications are closed.'}
                    </span>
                  )}
                </div>
              )}
          </footer>
        </article>
      )}
      </div>

      {applyingProject && (
        <ProjectApplicationModal
          project={applyingProject}
          onClose={() => setApplyingProject(null)}
          onSubmit={({ experienceNote, portfolioUrl }) =>
            submitProjectApplication(applyingProject.id, experienceNote, portfolioUrl)
          }
        />
      )}

      {/* Add Project Modal for Admins & PMs */}
      <AddProjectModal
        isOpen={isAddProjectModalOpen}
        onClose={() => setIsAddProjectModalOpen(false)}
      />
      <EditProjectModal project={editingProject} onClose={() => setEditingProject(null)} />
    </div>
  );
};
