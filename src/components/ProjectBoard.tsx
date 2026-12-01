import React, { useEffect, useState } from 'react';
import {
  Search,
  Filter,
  DollarSign,
  Smartphone,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Calendar,
  X,
  AlertCircle,
  Mic,
  Brain,
  MapPin,
  Eye,
  Bug,
  Info,
  Layers,
  FileCheck,
  Plus,
  ExternalLink,
  Link2,
  Image as ImageIcon,
  Edit3
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getProjectAvailabilityLabel, isProjectVisibleToTesters } from '../lib/projectStatus';
import { Project, DeviceType, ProjectCategory, ProjectTrack } from '../types';
import { AddProjectModal } from './AddProjectModal';
import { EditProjectModal } from './EditProjectModal';
import { ProjectIcon } from './ProjectIcon';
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
    role,
    adminAccessLevel
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [isAddProjectModalOpen, setIsAddProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDevice, setSelectedDevice] = useState<string>('all');
  
  // Project detail modal
  const [viewingProject, setViewingProject] = useState<Project | null>(null);
  
  const [shareFeedback, setShareFeedback] = useState<{ projectId: string; url: string; error: boolean } | null>(null);
  const tracks: { id: string; label: string; icon: any }[] = [
    { id: 'all', label: 'All Opportunities', icon: Layers },
    { id: 'data_collection', label: 'AI Data Collection', icon: Mic },
    { id: 'ai_evaluation', label: 'AI Red Teaming & Eval', icon: Brain },
    { id: 'qa_functional', label: 'Functional QA & Bug Bounty', icon: Bug },
    { id: 'special_field', label: 'In-Field & Mystery Audits', icon: MapPin },
    { id: 'ux_research', label: 'UX Research Sessions', icon: Eye }
  ];

  const categories: ProjectCategory[] = [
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

  const featuredProject = filteredProjects.find((project) => project.isFeatured === true);
  const regularProjects = filteredProjects.filter((project) => project.id !== featuredProject?.id);
  const featuredApplication = featuredProject
    ? applications.find((application) => application.projectId === featuredProject.id && application.testerId === testerProfile.id)
    : undefined;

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
    const params = new URLSearchParams(window.location.search);
    const projectId = params.get('project');
    if (!projectId) return;

    const project = projects.find((item) => item.id === projectId);
    if (!project || !isProjectVisibleToTesters(project)) return;

    setViewingProject(project);

    params.delete('apply');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  }, [projects]);

  const getTrackBadge = (track?: ProjectTrack) => {
    switch (track) {
      case 'data_collection':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20 flex items-center gap-1">
            <Mic className="w-3 h-3" /> Data Collection
          </span>
        );
      case 'ai_evaluation':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 flex items-center gap-1">
            <Brain className="w-3 h-3" /> AI Red Teaming
          </span>
        );
      case 'special_field':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
            <MapPin className="w-3 h-3" /> Field Audit
          </span>
        );
      case 'ux_research':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center gap-1">
            <Eye className="w-3 h-3" /> UX Research
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#00A3E0]/15 text-[#00A3E0] border border-[#00A3E0]/30 flex items-center gap-1">
            <Bug className="w-3 h-3 text-[#00A3E0]" /> Functional QA
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Search Bar */}
      <div className="bg-[#0B132B] border border-[#1E2E4E] rounded-2xl p-4 sm:p-6 relative overflow-hidden w-full max-w-full shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-2xl font-black text-white tracking-tight break-words">
                Freelance Opportunities & Test Cycles
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#00A3E0]/15 text-[#00A3E0] border border-[#00A3E0]/30 shrink-0">
                {projects.length} Active Cycles
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              Browse freelance testing, AI prompt evaluation, voice data recording, and mystery shopping audits. Apply, get invited, submit deliverables, and get credited.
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
            <option value="all">All Specialties</option>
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
        </div>
      )}

      {/* Projects Grid */}
      <div className="grid w-full min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
        {featuredProject && (
          <div className="flex h-full min-h-[380px] min-w-0 flex-col rounded-[28px] border border-[#9ddce9] bg-[radial-gradient(circle_at_top_left,_rgba(64,206,255,0.18),_rgba(255,255,255,0.96)_38%)] p-5 shadow-[0_30px_60px_rgba(15,47,64,0.08)] sm:p-6">
            <div className="mb-4 flex flex-col items-start gap-2">
              <span className="inline-flex items-center rounded-full border border-[#00A3E0]/30 bg-[#00A3E0]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#006f9a]">
                Featured Project
              </span>
              <span className="text-[11px] font-semibold text-[#006f9a]">
                {Math.max(0, featuredProject.slotsTotal - featuredProject.slotsFilled)} slots remaining • {featuredProject.slotsFilled}/{featuredProject.slotsTotal} filled
              </span>
            </div>

            <div className="flex flex-1 flex-col gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="break-words text-xl font-black tracking-[-0.03em] text-slate-900">{featuredProject.title}</h2>
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700">{getProjectAvailabilityLabel(featuredProject.status, featuredProject.startsAt, featuredProject.slotsFilled, featuredProject.slotsTotal)}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {featuredProject.shortDescription}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {featuredProject.requiredDevices.map((device) => (
                    <span key={device} className="rounded-full border border-[#dfeaf0] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700">
                      {device}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-auto flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void copyProjectDetailsUrl(featuredProject.id)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#00A3E0]/20 bg-white px-4 py-2.5 text-xs font-bold text-[#006f9a] transition hover:border-[#00A3E0]/40 hover:bg-[#f1fbff]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Share project details
                </button>
                <button
                  onClick={() => setViewingProject(featuredProject)}
                  className="w-full rounded-xl border border-[#00A3E0]/20 bg-white px-4 py-2.5 text-xs font-bold text-[#006f9a] transition hover:border-[#00A3E0]/40 hover:bg-[#f1fbff]"
                >
                  View Scope
                </button>
                {featuredApplication?.inviteStatus === 'accepted' ? (
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace(featuredProject.id)}
                    className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-500"
                  >
                    Open Workspace
                  </button>
                ) : featuredApplication?.inviteStatus === 'invited' ? (
                  <button
                    type="button"
                    onClick={() => acceptInvite(featuredApplication.id)}
                    className="w-full rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
                  >
                    Accept Project Invitation
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-slate-600">New QA project applications are closed.</span>
                )}
              </div>
            </div>
          </div>
        )}

        {regularProjects.map((project) => {
          const app = getApplicationForProject(project.id);
          const hasApplied = !!app;
          const isApproved = app?.status === 'approved';
          const isInvited = app?.inviteStatus === 'invited';
          const isAccepted = app?.inviteStatus === 'accepted';
          const isRejected = app?.status === 'rejected';
          const isQA = !project.projectTrack || project.projectTrack === 'qa_functional';

          const slotsRemaining = Math.max(0, project.slotsTotal - project.slotsFilled);
          const slotPercentage = project.slotsTotal > 0
            ? Math.min(100, Math.round((project.slotsFilled / project.slotsTotal) * 100))
            : 100;

          return (
            <div
              key={project.id}
              className="flex h-full min-h-[380px] min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-[#1E2E4E] bg-[#0B132B] p-4 shadow-md transition group hover:border-[#00A3E0]/50 hover:shadow-xl sm:p-5"
            >
              <div>
                {/* Card Top Header */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center space-x-3">
                    <span className="text-2xl p-2 bg-[#080D1A] rounded-xl border border-[#1E2E4E] shrink-0">
                      <ProjectIcon name={project.companyLogo} className="h-6 w-6 text-[#00A3E0]" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        {getTrackBadge(project.projectTrack)}
                        <span className="text-[11px] text-slate-400 font-medium">
                          {project.category}
                        </span>
                      </div>
                      <h3 className="font-bold text-white text-base group-hover:text-[#00A3E0] transition leading-snug">
                        {project.title}
                      </h3>
                      <span className="inline-flex mt-1 rounded-full border border-[#1E2E4E] bg-[#111C33] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                        {getProjectAvailabilityLabel(project.status, project.startsAt, project.slotsFilled, project.slotsTotal)}
                      </span>
                      <p className="mt-1">
                        <span className="inline-flex max-w-full flex-wrap items-center gap-x-1 rounded-md border border-[#9ACFC1] bg-[#DDF3EE] px-2 py-1 text-[11px] font-medium leading-relaxed text-[#185C52]">
                          <span>{project.company}</span>
                          <span aria-hidden="true">•</span>
                          <span>{project.supportedCountries.join(', ') || 'Global'}</span>
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed line-clamp-2 mb-4">
                  {project.shortDescription}
                </p>

                {/* Device tags */}
                <div className="flex flex-wrap items-center gap-1.5 mb-4">
                  {project.requiredDevices.map((d) => (
                    <span
                      key={d}
                      className="px-2 py-0.5 rounded-md bg-[#080D1A] border border-[#1E2E4E] text-[11px] text-slate-300 flex items-center gap-1"
                    >
                      <Smartphone className="w-3 h-3 text-[#00A3E0]" />
                      {d}
                    </span>
                  ))}
                </div>

                {/* Slot payout rate display */}
                {isQA ? (
                  <div className="slot-payout-highlight p-3 rounded-xl border border-[#E7C47B] mb-4 text-xs">
                    <div className="text-[11px] font-semibold text-slate-300 mb-1.5 flex justify-between">
                      <span>Slot payout per approved defect:</span>
                      <span className="text-emerald-800 font-bold">
                        Up to ${project.bountyStructure.critical}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                      <div className="bg-[#FCEAEA] p-1 rounded border border-[#E6AAAA]">
                        <span className="text-[#B94F4F] block font-bold">Crit</span>
                        <span className="text-white font-semibold">${project.bountyStructure.critical}</span>
                      </div>
                      <div className="bg-[#FFF9E8] p-1 rounded border border-[#EAD9B0]">
                        <span className="text-[#9A6714] block font-bold">High</span>
                        <span className="text-white font-semibold">${project.bountyStructure.high}</span>
                      </div>
                      <div className="bg-[#E3F4F5] p-1 rounded border border-[#91D2D5]">
                        <span className="text-[#087F8C] block font-bold">Med</span>
                        <span className="text-white font-semibold">${project.bountyStructure.medium}</span>
                      </div>
                      <div className="bg-[#E7F4EC] p-1 rounded border border-[#A7D2B7]">
                        <span className="text-[#287A59] block font-bold">Run</span>
                        <span className="text-white font-semibold">${project.bountyStructure.testCaseBounty}</span>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Slot Capacity & Deadline */}
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-4">
                  <div className="flex items-center space-x-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#00A3E0]" />
                    <span>{project.status === 'upcoming' ? getProjectAvailabilityLabel(project.status, project.startsAt, project.slotsFilled, project.slotsTotal) : `Closes: ${project.deadline || 'Not set'}`}</span>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <span className="font-semibold text-slate-300">
                      {slotsRemaining} slots remaining
                    </span>
                    <div className="w-16 bg-[#080D1A] rounded-full h-1.5 overflow-hidden border border-[#1E2E4E]">
                      <div
                        className="bg-[#007AFF] h-full rounded-full"
                        style={{ width: `${slotPercentage}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Actions based on Freelance Scope */}
              <div className="pt-3 border-t border-[#1E2E4E] flex flex-col items-stretch gap-2.5">
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 sm:justify-start">
                  <button
                    onClick={() => setViewingProject(project)}
                    className="text-xs text-[#00A3E0] hover:text-[#38BDF8] transition font-medium py-1"
                  >
                    View Scope & Guide
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyProjectDetailsUrl(project.id)}
                    className="inline-flex items-center gap-1.5 py-1 text-xs font-medium text-slate-300 transition hover:text-white"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Share project details
                  </button>
                </div>

                {/* Status-adaptive action button */}
                {isAccepted ? (
                  <button
                    onClick={() => onOpenWorkspace(project.id)}
                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center justify-center space-x-1.5 transition shadow"
                  >
                    <span>Open Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : isInvited ? (
                  <button
                    onClick={() => acceptInvite(app.id)}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold rounded-xl flex items-center justify-center space-x-1.5 transition shadow animate-pulse"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Invite Ready! Accept & Start</span>
                  </button>
                ) : hasApplied && isApproved ? (
                  <span className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-emerald-400 py-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                  </span>
                ) : hasApplied && isRejected ? (
                  <span className="text-xs font-semibold text-slate-500 text-center sm:text-left py-1">
                    Not Selected
                  </span>
                ) : hasApplied ? (
                  <div className="space-y-2">
                    <span className="inline-flex items-center justify-center sm:justify-start gap-1 text-xs font-semibold text-amber-400/90 py-1">
                      <Clock className="w-3.5 h-3.5" /> Application Pending
                    </span>
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-slate-400">New QA project applications are closed.</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Project Details Modal */}
      {viewingProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-[2px] p-4 animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden text-slate-800">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <ProjectIcon name={viewingProject.companyLogo} className="h-7 w-7 text-[#00A3E0]" />
                <div>
                  <div className="flex items-center gap-2">
                    {getTrackBadge(viewingProject.projectTrack)}
                    <span className="text-xs text-slate-500">{viewingProject.company}</span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {viewingProject.title}
                  </h3>
                  <p className="mt-1 text-[11px] font-semibold text-slate-500">
                    {Math.max(0, viewingProject.slotsTotal - viewingProject.slotsFilled)} of {viewingProject.slotsTotal} slots remaining
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingProject(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs bg-white">
              <div>
                <h4 className="font-semibold text-slate-800 mb-1">Campaign Overview</h4>
                <p className="text-slate-600 leading-relaxed">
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
                <div className="p-4 bg-[#f3ebff] border border-[#d8c8ff] rounded-xl space-y-3 text-slate-800">
                  <div className="flex items-center space-x-2 text-violet-700 font-semibold">
                    <Info className="w-4 h-4" />
                    <span>Deliverable Specifications & Quality Gates</span>
                  </div>
                  <p className="leading-relaxed text-[11px] text-slate-700">
                    {viewingProject.deliverablesGuide.instructions}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] pt-1">
                    <div className="p-2 bg-white/80 rounded-lg border border-violet-200">
                      <span className="text-slate-600 block">Format:</span>
                      <strong className="text-slate-900">{viewingProject.deliverablesGuide.fileFormat}</strong>
                    </div>
                    <div className="p-2 bg-white/80 rounded-lg border border-violet-200">
                      <span className="text-slate-600 block">Required Samples:</span>
                      <strong className="text-slate-900">{viewingProject.deliverablesGuide.sampleCountRequired} items</strong>
                    </div>
                    <div className="p-2 bg-white/80 rounded-lg border border-violet-200">
                      <span className="text-slate-600 block">Settlement Rate:</span>
                      <strong className="text-emerald-700">${viewingProject.taskRate?.toFixed(2)} / batch</strong>
                    </div>
                  </div>
                  <div className="pt-1">
                    <span className="font-semibold text-violet-700 block mb-1 text-[11px]">Acceptance Criteria:</span>
                    <ul className="space-y-1 text-slate-700 text-[11px]">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="font-semibold text-emerald-600 block mb-1.5">
                    In-Scope Requirements:
                  </span>
                  <ul className="space-y-1 text-slate-700 list-disc list-inside">
                    {viewingProject.inScope.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="font-semibold text-rose-600 block mb-1.5">
                    Out of Scope:
                  </span>
                  <ul className="space-y-1 text-slate-600 list-disc list-inside">
                    {viewingProject.outOfScope.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Payment breakdown */}
              {viewingProject.projectTrack === 'qa_functional' ? (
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
                  <h4 className="mb-1 font-semibold text-[#76500F]">Bundle / Slot Payout</h4>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Slot payout per task bundle</span>
                    <span className="font-black text-emerald-700">
                      ${viewingProject.taskRate?.toFixed(2) || viewingProject.bountyStructure.testCaseBounty || '45.00'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap justify-between items-center gap-3">
              <span className="text-xs text-slate-600">
                Total Project Budget: ${viewingProject.totalBudget.toLocaleString()}
              </span>
              {(role === 'admin' || adminAccessLevel === 'project_manager') && adminAccessLevel !== 'reviewer' ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[11px] font-semibold text-slate-600">Admin task controls</span>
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
                      setViewingProject(null);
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
                        setViewingProject(null);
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
                  ) : (
                    <span className="text-xs font-semibold text-slate-600">New QA project applications are closed.</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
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
