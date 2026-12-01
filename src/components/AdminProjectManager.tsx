import React, { useEffect, useState } from 'react';
import {
  Plus,
  Briefcase,
  Layers,
  DollarSign,
  CheckCircle2,
  Clock,
  Search,
  Filter,
  Trash2,
  AlertCircle,
  Sparkles,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  TrendingUp,
  ShieldCheck,
  Calendar,
  Smartphone,
  Eye,
  Edit3,
  Send,
  Save
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { normalizeProjectStatus } from '../lib/projectStatus';
import { Project, ProjectTrack } from '../types';
import { AddProjectModal } from './AddProjectModal';
import { EditProjectModal } from './EditProjectModal';
import { ProjectIcon } from './ProjectIcon';

export const AdminProjectManager: React.FC = () => {
  const { projects, updateProject, deleteProject, applications, setActiveAdminProjectId, setActiveTab, activeTab } = useApp();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTrackFilter, setSelectedTrackFilter] = useState<'all' | ProjectTrack>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | 'active' | 'upcoming' | 'paused' | 'closed' | 'ended' | 'hidden'>('all');
  const [editingSlotsId, setEditingSlotsId] = useState<string | null>(null);
  const [newSlotsInput, setNewSlotsInput] = useState<string>('');
  // Metrics
  const totalProjectsCount = projects.length;
  const activeProjectsCount = projects.filter((p) => normalizeProjectStatus(p.status) === 'active').length;
  const totalEscrowBudget = projects.reduce((acc, p) => acc + (p.totalBudget || 0), 0);
  const totalSlotsCapacity = projects.reduce((acc, p) => acc + (p.slotsTotal || 0), 0);
  const totalSlotsFilled = projects.reduce((acc, p) => acc + (p.slotsFilled || 0), 0);

  // Filtered projects
  const filteredProjects = projects.filter((p) => {
    const matchesTrack = selectedTrackFilter === 'all' || p.projectTrack === selectedTrackFilter;
    const matchesStatus = selectedStatusFilter === 'all' || normalizeProjectStatus(p.status) === selectedStatusFilter;
    const matchesSearch =
      searchQuery === '' ||
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTrack && matchesStatus && matchesSearch;
  });

  const handleSaveSlots = (projectId: string) => {
    const parsed = parseInt(newSlotsInput, 10);
    if (!isNaN(parsed) && parsed > 0) {
      updateProject(projectId, { slotsTotal: parsed });
    }
    setEditingSlotsId(null);
  };

  useEffect(() => {
    projects.forEach((project) => {
      const submittedApplications = applications.filter((application) => application.projectId === project.id).length;
      if (
        project.slotsFilled !== submittedApplications ||
        (project.status === 'active' && submittedApplications >= project.slotsTotal)
      ) {
        updateProject(project.id, { slotsFilled: submittedApplications });
      }
    });
  }, [applications, projects, updateProject]);

  if (activeTab !== 'service_listings') {
    return (
      <section className="mx-auto max-w-4xl space-y-5">
        <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#007AFF]">Project operations</p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">QA applications retired</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            New QA project applications, screener review, and applicant vetting are no longer available.
            Existing project assignments, workspaces, and submissions are preserved.
          </p>
        </header>
        <button
          type="button"
          onClick={() => setActiveTab('service_listings')}
          className="rounded-lg bg-[#007AFF] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0066EE]"
        >
          Manage project listings
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in text-slate-700">


      {activeTab === 'service_listings' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h1 className="text-xl font-black text-slate-900">Service Listings</h1>
              <p className="mt-1 text-xs text-slate-600">Create and manage the services and project opportunities shown in the marketplace.</p>
            </div>
            <button onClick={() => setIsAddModalOpen(true)} className="flex shrink-0 items-center justify-center space-x-2 rounded-xl bg-[#007AFF] px-4 py-2.5 text-xs font-bold text-white shadow transition hover:bg-[#0066EE]">
              <Plus className="h-4 w-4" />
              <span>New Listing</span>
            </button>
          </div>
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search listings by title, company, or domain..." className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 placeholder-slate-500 focus:outline-none focus:border-[#007AFF]" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select value={selectedTrackFilter} onChange={(e) => setSelectedTrackFilter(e.target.value as any)} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#007AFF]">
            <option value="all">All Tracks</option>
            <option value="qa_functional">Software QA Cycles</option>
            <option value="data_collection">Voice / Data Collection</option>
            <option value="ai_evaluation">AI Model Evaluation</option>
            <option value="special_field">Special In-Field Audits</option>
            <option value="ux_research">User Research Sessions</option>
            <option value="localization">Localization</option>
          </select>

          <select value={selectedStatusFilter} onChange={(e) => setSelectedStatusFilter(e.target.value as any)} className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#007AFF]">
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="upcoming">Upcoming</option>
            <option value="paused">Paused</option>
            <option value="closed">Closed</option>
            <option value="ended">Ended</option>
            <option value="hidden">Hidden</option>
          </select>

        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <span>Showing {filteredProjects.length} of {projects.length} project listings</span>
          <span>Set listing status, feature a project, or edit its slots</span>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="p-12 text-center bg-white border border-slate-200 rounded-2xl space-y-3">
            <AlertCircle className="w-8 h-8 text-slate-500 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900">No Project Listings Match Criteria</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">Try adjusting your search query or filters, or add a brand new project to the marketplace.</p>
            <button onClick={() => setIsAddModalOpen(true)} className="px-4 py-2 bg-[#007AFF] hover:bg-[#0066EE] text-white font-bold text-xs rounded-xl transition">+ Add New Project Now</button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {filteredProjects.map((project) => {
              const projectApps = applications.filter((a) => a.projectId === project.id);
              const normalizedStatus = normalizeProjectStatus(project.status);
              const isActive = normalizedStatus === 'active';
              const isEditingThis = editingSlotsId === project.id;

              return (
                <div key={project.id} className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[#007AFF]/40 transition shadow-sm">
                  <div className="flex items-start space-x-3.5">
                    <span className="text-3xl p-2.5 rounded-xl bg-slate-50 border border-slate-200 shrink-0"><ProjectIcon name={project.companyLogo} className="h-6 w-6 text-[#00A3E0]" /></span>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-bold text-slate-900">{project.title}</h3>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${isActive ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>{normalizedStatus}</span>
                        {project.isFeatured && <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-amber-100 text-amber-800 border border-amber-200">Featured</span>}
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#007AFF]/10 text-[#0F7CC9] border border-[#007AFF]/20">{project.category}</span>
                      </div>

                      <p className="text-xs text-slate-600">Client: <strong className="text-slate-900">{project.company}</strong> • Track: <span className="text-slate-700 font-medium">{(project.projectTrack || 'qa_functional').replace('_', ' ')}</span> • Created: {project.createdAt}</p>

                      <p className="text-xs text-slate-700 line-clamp-1 max-w-2xl pt-0.5">{project.shortDescription}</p>

                      <div className="flex flex-wrap gap-1 pt-1 text-[10px]">
                        {project.requiredDevices.map((d, i) => (<span key={i} className="px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-700">{d}</span>))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap md:flex-col items-end justify-between md:justify-center gap-3 shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-slate-200">
                    <div className="flex items-center gap-4 text-xs">
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block">Total Budget</span>
                        <span className="font-bold text-emerald-600 text-sm">${project.totalBudget.toLocaleString()}</span>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block">Project Slots</span>
                        {isEditingThis ? (
                          <div className="flex items-center gap-1 mt-0.5">
                            <input type="number" value={newSlotsInput} onChange={(e) => setNewSlotsInput(e.target.value)} className="w-16 bg-slate-50 border border-[#007AFF] rounded px-1.5 py-0.5 text-xs text-slate-900" autoFocus />
                            <button onClick={() => handleSaveSlots(project.id)} className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[10px] font-bold">Save</button>
                          </div>
                        ) : (
                          <button onClick={() => { setEditingSlotsId(project.id); setNewSlotsInput(String(project.slotsTotal)); }} className="font-bold text-slate-900 hover:text-[#007AFF] flex items-center gap-1 group text-sm" title="Click to edit slots">
                            <span>{projectApps.length}/{project.slotsTotal}</span>
                            <Edit3 className="w-3 h-3 text-slate-500 group-hover:text-[#007AFF]" />
                          </button>
                        )}
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block">Applicants</span>
                        <span className="font-bold text-amber-600 text-sm">{projectApps.length}</span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveAdminProjectId(project.id);
                          setActiveTab('project_operations');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#007AFF]/20 bg-[#007AFF]/5 px-2.5 py-1.5 text-[11px] font-bold text-[#007AFF] transition hover:bg-[#007AFF]/10"
                        title={`Open ${project.title} operations`}
                      >
                        <Briefcase className="h-3.5 w-3.5" />
                        Manage
                      </button>
                      <button onClick={() => setEditingProject(project)} className="p-1.5 rounded-lg bg-slate-50 hover:bg-sky-50 text-slate-500 hover:text-sky-600 transition border border-slate-200" title="Edit project listing"><Edit3 className="w-4 h-4" /></button>
                      <select aria-label={`Set status for ${project.title}`} value={normalizedStatus} onChange={(event) => updateProject(project.id, { status: event.target.value as Project['status'] })} className="max-w-36 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700">
                        <option value="active">Open</option>
                        <option value="upcoming">Coming soon</option>
                        <option value="paused">Paused</option>
                        <option value="closed">Closed</option>
                        <option value="ended">Ended</option>
                        <option value="hidden">Hidden</option>
                      </select>
                      <button onClick={() => updateProject(project.id, { isFeatured: !project.isFeatured })} className={`p-1.5 rounded-lg transition border ${project.isFeatured ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-amber-50 hover:text-amber-700'}`} title={project.isFeatured ? 'Remove featured promotion' : 'Feature project'} aria-label={project.isFeatured ? `Remove featured promotion for ${project.title}` : `Feature ${project.title}`}><Sparkles className="w-4 h-4" /></button>

                      <button onClick={() => { if (confirm(`Are you sure you want to remove "${project.title}" from the listings?`)) { deleteProject(project.id); } }} className="p-1.5 rounded-lg bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 transition border border-slate-200" title="Remove project listing"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
        </section>
      )}

      <AddProjectModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} />
      <EditProjectModal project={editingProject} onClose={() => setEditingProject(null)} />
    </div>
  );
};
