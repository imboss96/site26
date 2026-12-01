import React, { useEffect, useState } from 'react';
import {
  Layers,
  CheckCircle2,
  DollarSign,
  Plus,
  Bug,
  Clock,
  Sparkles,
  Paperclip,
  Star,
  X,
  AlertTriangle,
  FileText,
  ClipboardCheck,
  Smartphone,
  ChevronRight,
  ShieldCheck,
  Send,
  ThumbsUp,
  RotateCcw,
  Upload,
  Mic,
  Brain,
  MapPin,
  Eye,
  Filter,
  Search,
  Volume2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProjectIcon } from './ProjectIcon';
import {
  BugReport,
  TaskSubmission,
  Project,
  AttachmentFile,
  BugSeverity,
  DeviceType,
  ProjectCategory,
  ProjectTrack,
  PaymentModel
} from '../types';
import { DocumentViewerModal } from './DocumentViewerModal';

export const ClientDashboard: React.FC<{ reviewOnly?: boolean }> = ({ reviewOnly = false }) => {
  const {
    clientProfile,
    projects,
    bugReports,
    taskSubmissions,
    approveBugReport,
    rejectBugReport,
    requestBugRevision,
    approveTaskSubmission,
    rejectTaskSubmission,
    requestTaskRevision,
    createProject
  } = useApp();

  const [activeTab, setActiveTab] = useState<'submissions' | 'cycles'>('submissions');
  const [submissionFilter, setSubmissionFilter] = useState<'all' | 'tasks' | 'bugs'>('all');
  const [submissionSearch, setSubmissionSearch] = useState('');
  const [selectedAttachment, setSelectedAttachment] = useState<AttachmentFile | null>(null);

  useEffect(() => {
    if (reviewOnly) setActiveTab('submissions');
  }, [reviewOnly]);

  // Bug Approval modal state
  const [approvingBug, setApprovingBug] = useState<BugReport | null>(null);
  const [customBounty, setCustomBounty] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('Approved. Clear reproduction steps and accurate logs.');
  const [rating, setRating] = useState<number>(5);
  const [approvalMessage, setApprovalMessage] = useState('');
  const [approvalMessageKind, setApprovalMessageKind] = useState<'success' | 'warning' | 'error'>('success');
  const [isSavingApproval, setIsSavingApproval] = useState(false);

  // Bug Reject / Revision modal state
  const [actionBug, setActionBug] = useState<{ bug: BugReport; type: 'revision' | 'reject' } | null>(null);
  const [actionReason, setActionReason] = useState('');

  // Task Deliverable Approval modal state
  const [approvingTask, setApprovingTask] = useState<TaskSubmission | null>(null);
  const [taskBounty, setTaskBounty] = useState<string>('');
  const [taskFeedback, setTaskFeedback] = useState<string>('Approved. Pristine dataset meeting all format and quality guidelines.');
  const [taskRating, setTaskRating] = useState<number>(5);

  // Task Deliverable Reject / Revision modal state
  const [actionTask, setActionTask] = useState<{ task: TaskSubmission; type: 'revision' | 'reject' } | null>(null);
  const [actionTaskReason, setActionTaskReason] = useState('');

  // Create Project modal
  const [isCreateCycleOpen, setIsCreateCycleOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCompany, setNewCompany] = useState(clientProfile.company);
  const [newCategory, setNewCategory] = useState<ProjectCategory>('Functional');
  const [newTrack, setNewTrack] = useState<ProjectTrack>('qa_functional');
  const [newPaymentModel, setNewPaymentModel] = useState<PaymentModel>('per_approved_bug');
  const [newOverview, setNewOverview] = useState('');
  const [newTaskRate, setNewTaskRate] = useState('45');
  const [newDeliverableFormat, setNewDeliverableFormat] = useState('44.1kHz 16-bit WAV');
  const [newDeliverableCount, setNewDeliverableCount] = useState('30');
  const [newCritBounty, setNewCritBounty] = useState('75');
  const [newHighBounty, setNewHighBounty] = useState('40');
  const [newMedBounty, setNewMedBounty] = useState('20');
  const [newLowBounty, setNewLowBounty] = useState('10');
  const [newBudget, setNewBudget] = useState('4000');
  const [newSlots, setNewSlots] = useState('25');
  const [newDeadline, setNewDeadline] = useState('2026-10-30');

  // Review counts
  const pendingBugs = bugReports.filter((b) => b.status === 'under_review');
  const pendingTasks = taskSubmissions.filter((t) => t.status === 'under_review');
  const totalPendingSubmissions = pendingBugs.length + pendingTasks.length;
  const normalizedSubmissionSearch = submissionSearch.trim().toLocaleLowerCase();
  const matchingTaskSubmissions = taskSubmissions.filter((task) => {
    if (!normalizedSubmissionSearch) return true;
    const project = projects.find((item) => item.id === task.projectId);
    const searchableText = [
      task.id,
      task.testerId,
      task.testerName,
      task.title,
      task.taskType,
      task.details,
      task.status,
      task.projectId,
      project?.title,
      task.submittedAt,
      JSON.stringify(task.metadata || {}),
      ...task.attachments.map((attachment) => attachment.name)
    ].join(' ').toLocaleLowerCase();
    return searchableText.includes(normalizedSubmissionSearch);
  });
  const matchingBugReports = bugReports.filter((bug) => {
    if (!normalizedSubmissionSearch) return true;
    const project = projects.find((item) => item.id === bug.projectId);
    const searchableText = [
      bug.id,
      bug.testerId,
      bug.testerName,
      bug.title,
      bug.featureArea,
      bug.severity,
      bug.bugType,
      bug.device,
      bug.osVersion,
      bug.browserOrBuild,
      bug.expectedResult,
      bug.actualResult,
      bug.status,
      bug.projectId,
      project?.title,
      bug.submittedAt,
      ...bug.stepsToReproduce,
      ...bug.attachments.map((attachment) => attachment.name)
    ].join(' ').toLocaleLowerCase();
    return searchableText.includes(normalizedSubmissionSearch);
  });
  const visibleSubmissionCount =
    (submissionFilter === 'all' || submissionFilter === 'tasks' ? matchingTaskSubmissions.length : 0) +
    (submissionFilter === 'all' || submissionFilter === 'bugs' ? matchingBugReports.length : 0);

  const handleOpenApproveModal = (bug: BugReport) => {
    setApprovalMessage('');
    setApprovingBug(bug);
    setCustomBounty(bug.bountyEarned.toString());
    setFeedback('Approved. Excellent documentation and clean reproduction steps.');
    setRating(5);
  };

  const handleConfirmApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingBug || isSavingApproval) return;
    const bounty = parseFloat(customBounty) || approvingBug.bountyEarned;
    setIsSavingApproval(true);
    setApprovalMessage('');
    try {
      const result = await approveBugReport(approvingBug.id, bounty, feedback, rating);
      setApprovingBug(null);
      setApprovalMessageKind(result.emailSent ? 'success' : 'warning');
      setApprovalMessage(result.emailSent
        ? 'Submission approved, wallet credited, and confirmation email sent to the tester.'
        : `Submission approved and wallet credited, but the email could not be sent: ${result.emailError || 'Unknown email error'}`);
    } catch (error) {
      setApprovalMessageKind('error');
      setApprovalMessage(error instanceof Error ? error.message : 'Unable to approve this submission.');
    } finally {
      setIsSavingApproval(false);
    }
  };

  const handleConfirmAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionBug) return;
    if (actionBug.type === 'revision') {
      requestBugRevision(actionBug.bug.id, actionReason || 'Please provide additional device log details.');
    } else {
      rejectBugReport(actionBug.bug.id, actionReason || 'Defect does not match in-scope criteria.');
    }
    setActionBug(null);
    setActionReason('');
  };

  const handleOpenApproveTaskModal = (task: TaskSubmission) => {
    setApprovalMessage('');
    setApprovingTask(task);
    setTaskBounty(task.bountyEarned.toString());
    setTaskFeedback('Approved. Dataset ingested and validated successfully.');
    setTaskRating(5);
  };

  const handleConfirmTaskApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingTask || isSavingApproval) return;
    const bounty = parseFloat(taskBounty) || approvingTask.bountyEarned;
    setIsSavingApproval(true);
    setApprovalMessage('');
    try {
      const result = await approveTaskSubmission(approvingTask.id, bounty, taskFeedback, taskRating);
      setApprovingTask(null);
      setApprovalMessageKind(result.emailSent ? 'success' : 'warning');
      setApprovalMessage(result.emailSent
        ? 'Submission approved, wallet credited, and confirmation email sent to the tester.'
        : `Submission approved and wallet credited, but the email could not be sent: ${result.emailError || 'Unknown email error'}`);
    } catch (error) {
      setApprovalMessageKind('error');
      setApprovalMessage(error instanceof Error ? error.message : 'Unable to approve this submission.');
    } finally {
      setIsSavingApproval(false);
    }
  };

  const handleConfirmTaskAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTask) return;
    if (actionTask.type === 'revision') {
      requestTaskRevision(actionTask.task.id, actionTaskReason || 'Please re-upload recording with lowered noise floor.');
    } else {
      rejectTaskSubmission(actionTask.task.id, actionTaskReason || 'Deliverable does not meet project requirements.');
    }
    setActionTask(null);
    setActionTaskReason('');
  };

  const handleCreateProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    createProject({
      title: newTitle,
      company: newCompany || 'Enterprise Client',
      companyLogo: newTrack === 'data_collection' ? 'voice' : newTrack === 'ai_evaluation' ? 'ai' : newTrack === 'special_field' ? 'location' : 'speed',
      category: newCategory,
      projectTrack: newTrack,
      paymentModel: newTrack === 'qa_functional' ? 'per_approved_bug' : newPaymentModel,
      taskRate: parseFloat(newTaskRate) || 45,
      shortDescription: newOverview.substring(0, 120) || 'Active marketplace opportunity.',
      fullOverview: newOverview || 'Full freelance campaign scope.',
      deliverablesGuide: newTrack !== 'qa_functional' ? {
        instructions: `Collect and submit verified data deliverables according to standard quality gates.`,
        fileFormat: newDeliverableFormat,
        sampleCountRequired: parseInt(newDeliverableCount) || 20,
        acceptanceCriteria: [
          'High acoustic/visual fidelity',
          'Strict adherence to format guidelines',
          'Zero synthetic artifacts'
        ]
      } : undefined,
      inScope: [
        'Core functional execution flows',
        'Device state recovery',
        'High quality verified submissions'
      ],
      outOfScope: ['Off-spec data submissions', 'Third-party OS glitches'],
      requiredDevices: ['iOS Mobile', 'Android Mobile'],
      supportedCountries: ['Global'],
      slotsTotal: parseInt(newSlots) || 20,
      deadline: newDeadline,
      status: 'active',
      bountyStructure: {
        critical: parseFloat(newCritBounty) || 75,
        high: parseFloat(newHighBounty) || 40,
        medium: parseFloat(newMedBounty) || 20,
        low: parseFloat(newLowBounty) || 10,
        testCaseBounty: 15
      },
      totalBudget: parseFloat(newBudget) || 3000,
      clientId: clientProfile.id
    });

    setIsCreateCycleOpen(false);
    setActiveTab('cycles');
  };

  return (
    <div className="theme-client space-y-6">
      {/* Top Banner / Client KPI */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex items-center space-x-3">
              <ProjectIcon name={clientProfile.companyLogo} className="h-8 w-8 text-[#00A3E0]" />
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  {clientProfile.company}
                </h1>
                <p className="text-xs text-slate-400">
                  Freelance Marketplace & QA Cycle Control Hub • {clientProfile.contactPerson}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={() => setIsCreateCycleOpen(true)}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl flex items-center space-x-2 transition shadow-lg shadow-blue-900/30"
            >
              <Plus className="w-4 h-4" />
              <span>Launch New Project / Track</span>
            </button>
          </div>
        </div>

        {/* Client KPI Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-800/80 text-xs">
          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
            <span className="text-slate-400 block text-[11px]">Protected Escrow Pool</span>
            <span className="text-base sm:text-lg font-black text-white">
              ${clientProfile.escrowBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
            <span className="text-slate-400 block text-[11px]">Disbursed Slot Payouts</span>
            <span className="text-base sm:text-lg font-black text-emerald-400">
              ${clientProfile.totalPaidOut.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
            <span className="text-slate-400 block text-[11px]">Pending Submissions Queue</span>
            <span className="text-base sm:text-lg font-black text-amber-400">
              {totalPendingSubmissions} to Review
            </span>
          </div>

          <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
            <span className="text-slate-400 block text-[11px]">Active Opportunities</span>
            <span className="text-base sm:text-lg font-black text-blue-400">
              {projects.length} Campaigns
            </span>
          </div>
        </div>
      </div>

      {approvalMessage && (
        <div
          role={approvalMessageKind === 'error' ? 'alert' : 'status'}
          className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
            approvalMessageKind === 'success'
              ? 'border-emerald-800/60 bg-emerald-950/40 text-emerald-200'
              : approvalMessageKind === 'warning'
                ? 'border-amber-800/60 bg-amber-950/40 text-amber-200'
                : 'border-rose-800/60 bg-rose-950/40 text-rose-200'
          }`}
        >
          {approvalMessage}
        </div>
      )}

      {/* Main Navigation Tabs */}
      <div className="flex border-b border-slate-800 space-x-4 sm:space-x-6 text-xs sm:text-sm overflow-x-auto scrollbar-none pb-0.5">
        <button
          onClick={() => setActiveTab('submissions')}
          className={`pb-3 font-semibold flex items-center space-x-2 border-b-2 transition shrink-0 whitespace-nowrap ${
            activeTab === 'submissions'
              ? 'border-blue-500 text-blue-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>Submissions & Approvals ({totalPendingSubmissions})</span>
          {totalPendingSubmissions > 0 && (
            <span className="px-1.5 py-0.2 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-full text-[10px] font-bold">
              {totalPendingSubmissions}
            </span>
          )}
        </button>

        {!reviewOnly && <button
          onClick={() => setActiveTab('cycles')}
          className={`pb-3 font-semibold flex items-center space-x-2 border-b-2 transition shrink-0 whitespace-nowrap ${
            activeTab === 'cycles'
              ? 'border-blue-500 text-blue-400'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Projects & Escrow Budgets ({projects.length})</span>
        </button>}
      </div>

      {/* Tab 1: Submissions Review */}
      {activeTab === 'submissions' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-lg shadow-slate-950/20">
            <div className="flex flex-col gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <div className="rounded-lg border border-cyan-400/20 bg-cyan-400/10 p-2 text-cyan-300">
                    <ClipboardCheck className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-bold text-white">Submission review queue</h3>
                  <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    {totalPendingSubmissions} awaiting review
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative w-full lg:max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={submissionSearch}
                    onChange={(event) => setSubmissionSearch(event.target.value)}
                    placeholder="Search freelancer, project, submission..."
                    aria-label="Search submissions by freelancer, project, or submission details"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-10 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/10"
                  />
                  {submissionSearch && (
                    <button
                      type="button"
                      onClick={() => setSubmissionSearch('')}
                      aria-label="Clear submission search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="mr-1 flex items-center gap-1 text-slate-500">
                    <Filter className="h-3.5 w-3.5" /> Filter
                  </span>
                  <button
                    onClick={() => setSubmissionFilter('all')}
                    aria-pressed={submissionFilter === 'all'}
                    className={`rounded-lg border px-3 py-2 font-semibold transition ${
                      submissionFilter === 'all'
                        ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    All <span className="ml-1 opacity-70">({bugReports.length + taskSubmissions.length})</span>
                  </button>
                  <button
                    onClick={() => setSubmissionFilter('tasks')}
                    aria-pressed={submissionFilter === 'tasks'}
                    className={`rounded-lg border px-3 py-2 font-semibold transition ${
                      submissionFilter === 'tasks'
                        ? 'border-purple-400/40 bg-purple-400/10 text-purple-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    Deliverables <span className="ml-1 opacity-70">({taskSubmissions.length})</span>
                  </button>
                  <button
                    onClick={() => setSubmissionFilter('bugs')}
                    aria-pressed={submissionFilter === 'bugs'}
                    className={`rounded-lg border px-3 py-2 font-semibold transition ${
                      submissionFilter === 'bugs'
                        ? 'border-rose-400/40 bg-rose-400/10 text-rose-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    Bug reports <span className="ml-1 opacity-70">({bugReports.length})</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2 border-t border-slate-800 pt-2 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                <span aria-live="polite">
                  Showing <span className="font-semibold text-slate-300">{visibleSubmissionCount}</span> of{' '}
                  {bugReports.length + taskSubmissions.length} submissions
                  {normalizedSubmissionSearch && <> matching <span className="font-semibold text-cyan-300">“{submissionSearch.trim()}”</span></>}
                </span>
                {submissionSearch && (
                  <button
                    type="button"
                    onClick={() => setSubmissionSearch('')}
                    className="font-semibold text-cyan-300 transition hover:text-cyan-200"
                  >
                    Clear search
                  </button>
                )}
              </div>
            </div>
          </div>

          {bugReports.length + taskSubmissions.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/60 px-5 py-10 text-center">
              <h4 className="text-sm font-semibold text-slate-200">No submissions to review yet</h4>
              <p className="mt-1 text-xs text-slate-400">Tester bug reports and task deliverables will appear here when submitted.</p>
            </div>
          )}

          {visibleSubmissionCount === 0 && (bugReports.length + taskSubmissions.length > 0) && (
            <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 px-5 py-12 text-center">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-400">
                <Search className="h-5 w-5" />
              </div>
              <h4 className="text-sm font-semibold text-slate-200">No matching submissions</h4>
              <p className="mt-1 text-xs text-slate-400">Try another name, project, or keyword, or clear your search.</p>
              <button
                type="button"
                onClick={() => {
                  setSubmissionSearch('');
                  setSubmissionFilter('all');
                }}
                className="mt-4 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/15"
              >
                Clear filters
              </button>
            </div>
          )}

          <div className="space-y-4">
            {/* Task Deliverables List */}
            {(submissionFilter === 'all' || submissionFilter === 'tasks') &&
              matchingTaskSubmissions.map((task) => {
                const project = projects.find((p) => p.id === task.projectId);
                const isApproved = task.status === 'approved';
                const isReview = task.status === 'under_review';
                const isChanges = task.status === 'changes_requested';
                const isRejected = task.status === 'rejected';

                return (
                  <article
                    key={task.id}
                    className={`p-4 rounded-2xl border transition space-y-3 ${
                      isReview
                        ? 'bg-slate-900 border-purple-500/40 shadow-md'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start space-x-3.5">
                        <div className="p-2.5 rounded-xl shrink-0 mt-1 bg-purple-500/10 text-purple-400 border border-purple-500/20">
                          {task.taskType === 'data_collection' && <Mic className="w-5 h-5" />}
                          {task.taskType === 'ai_evaluation' && <Brain className="w-5 h-5" />}
                          {task.taskType === 'special_field' && <MapPin className="w-5 h-5" />}
                          {task.taskType === 'ux_research' && <Eye className="w-5 h-5" />}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-base font-bold text-white">
                              {task.title}
                            </h4>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800">
                              {task.taskType.replace('_', ' ').toUpperCase()}
                            </span>
                          </div>

                          <div className="text-xs text-slate-400 mt-1.5 flex flex-wrap items-center gap-3">
                            <span className="font-semibold text-purple-400">
                              Freelancer: {task.testerName}
                            </span>
                            <span>•</span>
                            <span>Project: {project?.title || task.projectId}</span>
                            <span>•</span>
                            <span>Submitted: {task.submittedAt}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3 self-end sm:self-start">
                        <div className="text-right">
                          <div className="text-base font-black text-emerald-400">
                            ${task.bountyEarned.toFixed(2)}
                          </div>
                          <span
                            className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                              isApproved
                                ? 'text-emerald-400'
                                : isReview
                                ? 'text-amber-400'
                                : isChanges
                                ? 'text-purple-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {isApproved && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {isReview && <Clock className="w-3.5 h-3.5" />}
                            {isApproved
                              ? 'Approved'
                              : isReview
                              ? 'Awaiting review'
                              : isChanges
                              ? 'Revision Requested'
                              : 'Rejected'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <details className="group rounded-xl border border-slate-800 bg-slate-950/50">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-xs font-semibold text-slate-300 [&::-webkit-details-marker]:hidden">
                        <span className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-slate-500" />
                          Full submission details
                          <span className="font-normal text-slate-500">
                            {task.attachments.length > 0 ? `· ${task.attachments.length} file${task.attachments.length === 1 ? '' : 's'}` : ''}
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-90" />
                      </summary>
                      <div className="space-y-3 border-t border-slate-800 p-3">
                        <div className="text-xs">
                          <div className="font-semibold text-slate-300">Submission notes</div>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{task.details}</p>
                        </div>

                        {task.metadata && Object.keys(task.metadata).length > 0 && (
                          <div className="flex flex-wrap gap-2 border-t border-slate-800/80 pt-3 text-[11px]">
                            {task.metadata.sampleCount && (
                              <span className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 text-slate-300">
                                Samples: <strong className="text-white">{task.metadata.sampleCount}</strong>
                              </span>
                            )}
                            {task.metadata.languageOrDialect && (
                              <span className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 text-purple-300">
                                Language: <strong className="text-white">{task.metadata.languageOrDialect}</strong>
                              </span>
                            )}
                            {task.metadata.audioEnvironment && (
                              <span className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 text-slate-300">
                                Acoustics: <strong className="text-white">{task.metadata.audioEnvironment}</strong>
                              </span>
                            )}
                            {task.metadata.storeLocationOrMerchant && (
                              <span className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 text-emerald-300">
                                Store: <strong className="text-white">{task.metadata.storeLocationOrMerchant}</strong>
                              </span>
                            )}
                            {task.metadata.deviceUsed && (
                              <span className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 text-slate-400">
                                Device: {task.metadata.deviceUsed}
                              </span>
                            )}
                          </div>
                        )}

                        {task.attachments.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
                            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                              <Paperclip className="h-3.5 w-3.5" /> Deliverables
                            </span>
                            {task.attachments.map((att) => (
                              <button
                                key={att.id}
                                type="button"
                                onClick={() => setSelectedAttachment(att)}
                                className="flex items-center space-x-1.5 rounded border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-700"
                              >
                                {att.type.startsWith('audio/')
                                  ? <Volume2 className="h-3.5 w-3.5 text-purple-400" />
                                  : <FileText className="h-3.5 w-3.5 text-blue-400" />}
                                <span className="text-[11px] font-medium">{att.name}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </details>

                    {/* Action Bar for Client */}
                    <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-400">
                        {isApproved && (
                          <span className="text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Slot payout of ${task.bountyEarned.toFixed(2)} disbursed to {task.testerName} for approved work.
                          </span>
                        )}
                        {isChanges && (
                          <span className="text-purple-400 font-semibold">
                            Revision requested from freelancer.
                          </span>
                        )}
                        {isRejected && (
                          <span className="text-rose-400 font-semibold">
                            Deliverable rejected.
                          </span>
                        )}
                      </div>

                      {isReview && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => setActionTask({ task, type: 'reject' })}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-rose-900/30 text-rose-300 hover:text-rose-200 text-xs font-semibold rounded-lg transition"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => setActionTask({ task, type: 'revision' })}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-purple-900/30 text-purple-300 hover:text-purple-200 text-xs font-semibold rounded-lg transition"
                          >
                            Request Revision
                          </button>
                          <button
                            onClick={() => handleOpenApproveTaskModal(task)}
                            className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow flex items-center space-x-1.5 transition"
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>Approve Deliverable & Credit (${task.bountyEarned.toFixed(2)})</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}

            {/* Bug Reports List */}
            {(submissionFilter === 'all' || submissionFilter === 'bugs') &&
              matchingBugReports.map((bug) => {
                const project = projects.find((p) => p.id === bug.projectId);
                const isApproved = bug.status === 'approved';
                const isReview = bug.status === 'under_review';
                const isChanges = bug.status === 'changes_requested';
                const isRejected = bug.status === 'rejected';

                return (
                  <article
                    key={bug.id}
                    className={`p-4 rounded-2xl border transition space-y-3 ${
                      isReview
                        ? 'bg-slate-900 border-rose-500/40 shadow-md'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start space-x-3.5">
                        <div
                          className={`p-2.5 rounded-xl shrink-0 mt-1 ${
                            bug.severity === 'Critical'
                              ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                              : bug.severity === 'High'
                              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                          }`}
                        >
                          <Bug className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-base font-bold text-white">
                              {bug.title}
                            </h4>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-rose-300 border border-slate-700">
                              {bug.severity}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                              {bug.bugType}
                            </span>
                          </div>

                          <div className="text-xs text-slate-400 mt-1.5 flex flex-wrap items-center gap-3">
                            <span className="font-semibold text-blue-400">
                              Tester: {bug.testerName}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Smartphone className="w-3.5 h-3.5 text-slate-500" />
                              {bug.device}
                            </span>
                            <span>•</span>
                            <span>{project?.title || bug.featureArea}</span>
                            <span>•</span>
                            <span>Submitted: {bug.submittedAt}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3 self-end sm:self-start">
                        <div className="text-right">
                          <div className="text-base font-black text-emerald-400">
                            ${bug.bountyEarned.toFixed(2)}
                          </div>
                          <span
                            className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                              isApproved
                                ? 'text-emerald-400'
                                : isReview
                                ? 'text-amber-400'
                                : isChanges
                                ? 'text-purple-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {isApproved && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {isReview && <Clock className="w-3.5 h-3.5" />}
                            {isApproved
                              ? 'Approved'
                              : isReview
                              ? 'Awaiting review'
                              : isChanges
                              ? 'Clarification Requested'
                              : 'Rejected'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <details className="group rounded-xl border border-slate-800 bg-slate-950/50">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-xs font-semibold text-slate-300 [&::-webkit-details-marker]:hidden">
                        <span className="flex items-center gap-2">
                          <Bug className="h-4 w-4 text-slate-500" />
                          Reproduction details
                          <span className="font-normal text-slate-500">
                            {bug.attachments.length > 0 ? `· ${bug.attachments.length} file${bug.attachments.length === 1 ? '' : 's'}` : ''}
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-90" />
                      </summary>
                      <div className="space-y-3 border-t border-slate-800 p-3">
                        <div>
                          <div className="text-xs font-semibold text-slate-300">Steps to reproduce</div>
                          <ol className="mt-1 list-inside list-decimal space-y-1 text-[11px] text-slate-400">
                            {bug.stepsToReproduce.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ol>
                        </div>

                        <div className="grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-3 text-[11px] sm:grid-cols-2">
                          <div className="rounded-lg bg-slate-900 p-2">
                            <span className="mb-0.5 block font-semibold text-slate-400">Expected result</span>
                            <span className="text-slate-200">{bug.expectedResult}</span>
                          </div>
                          <div className="rounded-lg bg-slate-900 p-2">
                            <span className="mb-0.5 block font-semibold text-rose-400">Actual result</span>
                            <span className="text-slate-200">{bug.actualResult}</span>
                          </div>
                        </div>

                        {bug.attachments.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
                            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                              <Paperclip className="h-3.5 w-3.5" /> Uploaded proof
                            </span>
                            {bug.attachments.map((att) => (
                              <button
                                key={att.id}
                                type="button"
                                onClick={() => setSelectedAttachment(att)}
                                className="flex items-center space-x-1.5 rounded border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-700"
                              >
                                <FileText className="h-3.5 w-3.5 text-blue-400" />
                                <span className="text-[11px] font-medium">{att.name}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </details>

                    {/* Action Bar for Client */}
                    <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-400">
                        {isApproved && (
                          <span className="text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Slot payout of ${bug.bountyEarned.toFixed(2)} credited to {bug.testerName} for the approved defect.
                          </span>
                        )}
                        {isChanges && (
                          <span className="text-purple-400 font-semibold">
                            Clarification requested from tester.
                          </span>
                        )}
                        {isRejected && (
                          <span className="text-rose-400 font-semibold">
                            Defect rejected.
                          </span>
                        )}
                      </div>

                      {isReview && (
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => setActionBug({ bug, type: 'reject' })}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-rose-900/30 text-rose-300 hover:text-rose-200 text-xs font-semibold rounded-lg transition"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => setActionBug({ bug, type: 'revision' })}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-purple-900/30 text-purple-300 hover:text-purple-200 text-xs font-semibold rounded-lg transition"
                          >
                            Request Revision
                          </button>
                          <button
                            onClick={() => handleOpenApproveModal(bug)}
                            className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow flex items-center space-x-1.5 transition"
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>Approve Defect & Credit Bounty</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
          </div>
        </div>
      )}

      {/* Tab 3: Projects & Escrow Budgets */}
      {!reviewOnly && activeTab === 'cycles' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Your Commissioned Projects & Track Budgets</h3>
              <p className="text-xs text-slate-400">
                Track slot fill ratios, disburse escrow bounties, and inspect real-time progress
              </p>
            </div>
            <button
              onClick={() => setIsCreateCycleOpen(true)}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg flex items-center space-x-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Launch Project</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((proj) => {
              const disbursedPercent = Math.round((proj.budgetDisbursed / proj.totalBudget) * 100);

              return (
                <div
                  key={proj.id}
                  className="p-5 bg-slate-900 border border-slate-800 rounded-2xl space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center space-x-2.5">
                        <span className="text-2xl p-1.5 bg-slate-950 rounded-lg border border-slate-800">
                          <ProjectIcon name={proj.companyLogo} className="h-7 w-7 text-[#00A3E0]" />
                        </span>
                        <div>
                          <h4 className="font-bold text-white text-sm">{proj.title}</h4>
                          <span className="text-[11px] text-blue-400 font-medium">{proj.category}</span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        {proj.status.toUpperCase()}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                      {proj.shortDescription}
                    </p>

                    <div className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 space-y-2 text-xs">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Escrow Budget Disbursed:</span>
                        <span className="font-bold text-emerald-400">
                          ${proj.budgetDisbursed.toLocaleString()} / ${proj.totalBudget.toLocaleString()}
                        </span>
                      </div>
                      <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                          style={{ width: `${disbursedPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                    <span>Slots: {proj.slotsFilled}/{proj.slotsTotal} filled</span>
                    <span>Closes: {proj.deadline}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Approve Bug Modal */}
      {approvingBug && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <ThumbsUp className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-white text-base">Approve Defect & Credit Wallet</h3>
              </div>
              <button
                onClick={() => setApprovingBug(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmApproval} className="space-y-4 text-xs">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-1">
                <span className="text-slate-400 block">Target Bug:</span>
                <p className="font-semibold text-white">{approvingBug.title}</p>
                <p className="text-blue-400">Tester: {approvingBug.testerName}</p>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Approved Bounty Amount ($ USD)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-500 font-bold">$</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={customBounty}
                    onChange={(e) => setCustomBounty(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-7 pr-3 py-2 text-white font-bold text-sm focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Tester Quality Rating for this Report:
                </label>
                <div className="flex items-center space-x-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className={`p-1 transition ${
                        star <= rating ? 'text-amber-400' : 'text-slate-600'
                      }`}
                    >
                      <Star className="w-6 h-6 fill-current" />
                    </button>
                  ))}
                  <span className="text-xs text-slate-400 ml-2">({rating} of 5 Stars)</span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Review Feedback & Commendation Note:
                </label>
                <textarea
                  rows={3}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                />
              </div>

              <div className="p-3 bg-emerald-950/20 border border-emerald-800/40 rounded-xl text-emerald-300 text-[11px] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>
                  Confirming will approve the submission, credit ${parseFloat(customBounty || '0').toFixed(2)} to {approvingBug.testerName}'s wallet, and email the tester.
                </span>
              </div>

              <div className="flex justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => !isSavingApproval && setApprovingBug(null)}
                  disabled={isSavingApproval}
                  className="px-4 py-2 bg-slate-800 text-slate-300 font-semibold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingApproval}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg shadow"
                >
                  {isSavingApproval ? 'Approving...' : 'Approve, Credit & Email'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Approve Task Deliverable Modal */}
      {approvingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <ThumbsUp className="w-5 h-5 text-purple-400" />
                <h3 className="font-bold text-white text-base">Approve Task Deliverable</h3>
              </div>
              <button
                onClick={() => setApprovingTask(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmTaskApproval} className="space-y-4 text-xs">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-1">
                <span className="text-slate-400 block">Deliverable Batch:</span>
                <p className="font-semibold text-white">{approvingTask.title}</p>
                <p className="text-purple-400">Freelancer: {approvingTask.testerName}</p>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Approved Deliverable Bounty ($ USD)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-500 font-bold">$</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={taskBounty}
                    onChange={(e) => setTaskBounty(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-7 pr-3 py-2 text-white font-bold text-sm focus:outline-none focus:border-purple-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Deliverable Quality Rating:
                </label>
                <div className="flex items-center space-x-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setTaskRating(star)}
                      className={`p-1 transition ${
                        star <= taskRating ? 'text-amber-400' : 'text-slate-600'
                      }`}
                    >
                      <Star className="w-6 h-6 fill-current" />
                    </button>
                  ))}
                  <span className="text-xs text-slate-400 ml-2">({taskRating} of 5 Stars)</span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Client Verification Feedback:
                </label>
                <textarea
                  rows={3}
                  value={taskFeedback}
                  onChange={(e) => setTaskFeedback(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                />
              </div>

              <div className="p-3 bg-purple-950/20 border border-purple-800/40 rounded-xl text-purple-300 text-[11px] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-purple-400" />
                <span>
                  Confirming will approve the submission, credit ${parseFloat(taskBounty || '0').toFixed(2)} to {approvingTask.testerName}'s wallet, and email the tester.
                </span>
              </div>

              <div className="flex justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => !isSavingApproval && setApprovingTask(null)}
                  disabled={isSavingApproval}
                  className="px-4 py-2 bg-slate-800 text-slate-300 font-semibold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingApproval}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-lg shadow"
                >
                  {isSavingApproval ? 'Approving...' : 'Approve, Credit & Email'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject / Revision Bug Modal */}
      {actionBug && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="font-bold text-white text-base">
                {actionBug.type === 'revision' ? 'Request Defect Clarification' : 'Reject Defect Report'}
              </h3>
              <button
                onClick={() => setActionBug(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAction} className="space-y-4 text-xs">
              <p className="text-slate-300">
                {actionBug.type === 'revision'
                  ? 'Ask the tester for additional logs, screen recordings, or clarified reproduction steps:'
                  : 'Please state the reason for rejecting this defect (e.g. works as designed, out of scope, duplicate):'}
              </p>

              <textarea
                rows={4}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Enter feedback rationale..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                required
              />

              <div className="flex justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActionBug(null)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 font-semibold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-white font-bold rounded-lg shadow ${
                    actionBug.type === 'revision'
                      ? 'bg-purple-600 hover:bg-purple-500'
                      : 'bg-rose-600 hover:bg-rose-500'
                  }`}
                >
                  {actionBug.type === 'revision' ? 'Send Request' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject / Revision Task Modal */}
      {actionTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 text-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="font-bold text-white text-base">
                {actionTask.type === 'revision' ? 'Request Deliverable Revision' : 'Reject Task Deliverable'}
              </h3>
              <button
                onClick={() => setActionTask(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmTaskAction} className="space-y-4 text-xs">
              <p className="text-slate-300">
                {actionTask.type === 'revision'
                  ? 'Specify what modifications or acoustic/format corrections are required from the freelancer:'
                  : 'Specify the reason this deliverable does not satisfy project standards:'}
              </p>

              <textarea
                rows={4}
                value={actionTaskReason}
                onChange={(e) => setActionTaskReason(e.target.value)}
                placeholder="Enter feedback for the freelancer..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                required
              />

              <div className="flex justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActionTask(null)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 font-semibold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-white font-bold rounded-lg shadow ${
                    actionTask.type === 'revision'
                      ? 'bg-purple-600 hover:bg-purple-500'
                      : 'bg-rose-600 hover:bg-rose-500'
                  }`}
                >
                  {actionTask.type === 'revision' ? 'Request Revision' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {isCreateCycleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Plus className="w-5 h-5 text-blue-400" />
                <h3 className="font-bold text-white text-base">Launch Marketplace Project / Track</h3>
              </div>
              <button
                onClick={() => setIsCreateCycleOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProjectSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Project Track / Category Type *</label>
                <select
                  value={newTrack}
                  onChange={(e) => {
                    const tr = e.target.value as ProjectTrack;
                    setNewTrack(tr);
                    if (tr === 'qa_functional') {
                      setNewPaymentModel('per_approved_bug');
                    } else {
                      setNewPaymentModel('per_task');
                    }
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white font-semibold"
                >
                  <option value="qa_functional">Software QA & Defect Bounty Cycle</option>
                  <option value="data_collection">Voice / Speech & Multimodal Data Collection</option>
                  <option value="ai_evaluation">AI Red Teaming & Prompt Alignment Eval</option>
                  <option value="special_field">Mystery Shopping & Physical POS Audits</option>
                  <option value="ux_research">User Research & Usability Video Sessions</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Project Title *</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Conversational Voice Utterance Collection - Swahili Dialect"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Company / Organization</label>
                  <input
                    type="text"
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Domain Focus</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  >
                    <option value="Payment & Checkout">Payment & Checkout</option>
                    <option value="Functional">Functional</option>
                    <option value="Usability">Usability</option>
                    <option value="Localization">Localization</option>
                    <option value="Security">Security</option>
                    <option value="Exploratory">Exploratory</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Campaign Scope Description</label>
                <textarea
                  rows={3}
                  value={newOverview}
                  onChange={(e) => setNewOverview(e.target.value)}
                  placeholder="Detail the target demographics, technical requirements, and acceptance guidelines..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
                />
              </div>

              {/* Conditional: QA Bounty vs Non-QA Task Rate */}
              {newTrack === 'qa_functional' ? (
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                  <span className="font-semibold text-slate-300 block">Bounty Payout Structure ($ USD)</span>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div>
                      <label className="text-[10px] text-rose-500 block mb-0.5 font-bold">Critical</label>
                      <input
                        type="number"
                        value={newCritBounty}
                        onChange={(e) => setNewCritBounty(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-center text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-amber-600 block mb-0.5 font-bold">High</label>
                      <input
                        type="number"
                        value={newHighBounty}
                        onChange={(e) => setNewHighBounty(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-center text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-blue-600 block mb-0.5 font-bold">Medium</label>
                      <input
                        type="number"
                        value={newMedBounty}
                        onChange={(e) => setNewMedBounty(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-center text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-600 block mb-0.5 font-bold">Low</label>
                      <input
                        type="number"
                        value={newLowBounty}
                        onChange={(e) => setNewLowBounty(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-center text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 bg-purple-950/20 rounded-xl border border-purple-800/40 space-y-3">
                  <span className="font-semibold text-purple-300 block">Deliverables & Contractor Rate</span>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-600 block mb-0.5 font-bold">Rate per Validated Batch ($)</label>
                      <input
                        type="number"
                        value={newTaskRate}
                        onChange={(e) => setNewTaskRate(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2 py-1 font-bold text-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-600 block mb-0.5 font-bold">File Format</label>
                      <input
                        type="text"
                        value={newDeliverableFormat}
                        onChange={(e) => setNewDeliverableFormat(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-600 block mb-0.5 font-bold">Sample Count</label>
                      <input
                        type="number"
                        value={newDeliverableCount}
                        onChange={(e) => setNewDeliverableCount(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Total Budget ($)</label>
                  <input
                    type="number"
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Freelancer Slots</label>
                  <input
                    type="number"
                    value={newSlots}
                    onChange={(e) => setNewSlots(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Deadline Date</label>
                  <input
                    type="date"
                    value={newDeadline}
                    onChange={(e) => setNewDeadline(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsCreateCycleOpen(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 font-semibold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg shadow"
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Document & Screenshot Viewer */}
      <DocumentViewerModal
        attachment={selectedAttachment}
        onClose={() => setSelectedAttachment(null)}
      />
    </div>
  );
};
