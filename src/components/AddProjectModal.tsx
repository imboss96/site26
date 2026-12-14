import React, { useState } from 'react';
import {
  X,
  Plus,
  Sparkles,
  DollarSign,
  Smartphone,
  Calendar,
  Users,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getDeliverableFormatOptions } from '../lib/deliverableFormats';
import { DeliverableFormatSelect } from './DeliverableFormatSelect';
import { normalizeGoogleFormsUrl } from '../lib/googleForms';
import {
  Project,
  ProjectCategory,
  ProjectTrack,
  PaymentModel,
  DeviceType,
  ProjectBountyStructure
} from '../types';

interface AddProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTrack?: ProjectTrack;
}

const ALL_DEVICES: DeviceType[] = [
  'iOS Mobile',
  'Android Mobile',
  'macOS',
  'Windows',
  'iPad / Tablet',
  'Smart TV',
  'Wearable'
];

export const AddProjectModal: React.FC<AddProjectModalProps> = ({
  isOpen,
  onClose,
  defaultTrack = 'general'
}) => {
  const { createProject, clientProfile } = useApp();

  // Basic Details
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState(clientProfile.company || '');
  const [companyLogo, setCompanyLogo] = useState('');
  const [track, setTrack] = useState<ProjectTrack>(defaultTrack);
  const [category, setCategory] = useState<ProjectCategory>(defaultTrack === 'qa_functional' ? 'Functional' : 'General');
  const [shortDescription, setShortDescription] = useState('');
  const [fullOverview, setFullOverview] = useState('');
  const [applicationFormUrl, setApplicationFormUrl] = useState('');
  const [resourcesText, setResourcesText] = useState('');
  
  // Scope
  const [inScopeText, setInScopeText] = useState('');
  const [outOfScopeText, setOutOfScopeText] = useState('');

  // Devices & Countries
  const [selectedDevices, setSelectedDevices] = useState<DeviceType[]>([]);
  const [supportedCountriesText, setSupportedCountriesText] = useState('Global');

  // Slots & Budget
  const [slotsTotal, setSlotsTotal] = useState('1');
  const [totalBudget, setTotalBudget] = useState('');
  const [deadline, setDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return d.toISOString().split('T')[0];
  });

  // Bounty structure for QA
  const [criticalBounty, setCriticalBounty] = useState('75');
  const [highBounty, setHighBounty] = useState('40');
  const [medBounty, setMedBounty] = useState('20');
  const [lowBounty, setLowBounty] = useState('10');
  const [testCaseBounty, setTestCaseBounty] = useState('15');

  // Deliverables & Task Rate for Non-QA tracks
  const [taskRate, setTaskRate] = useState('');
  const [taskUnitName, setTaskUnitName] = useState('Per approved deliverable');
  const [deliverableFormat, setDeliverableFormat] = useState('No file required');
  const [deliverableCount, setDeliverableCount] = useState('1');
  const [deliverablesInstructions, setDeliverablesInstructions] = useState('');

  const [formError, setFormError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDeviceToggle = (dev: DeviceType) => {
    if (selectedDevices.includes(dev)) {
      setSelectedDevices(selectedDevices.filter((d) => d !== dev));
    } else {
      setSelectedDevices([...selectedDevices, dev]);
    }
  };

  const isBugBountyProject = track === 'qa_functional';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Please enter a project title.');
      return;
    }
    if (!company.trim()) {
      setFormError('Please enter the organization / client name.');
      return;
    }
    if (!shortDescription.trim()) {
      setFormError('Add a short summary so freelancers know what the project involves.');
      return;
    }
    const normalizedApplicationFormUrl = normalizeGoogleFormsUrl(applicationFormUrl);
    if (applicationFormUrl.trim() && !normalizedApplicationFormUrl) {
      setFormError('Enter a secure Google Forms link from docs.google.com/forms or forms.gle.');
      return;
    }

    const budgetNum = Number(totalBudget);
    if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
      setFormError('Enter a project budget greater than zero.');
      return;
    }
    const slotsNum = Number(slotsTotal);
    if (!Number.isSafeInteger(slotsNum) || slotsNum < 1) {
      setFormError('Enter at least one available project slot.');
      return;
    }
    const parsedTaskRate = Number(taskRate);
    if (!isBugBountyProject && (!Number.isFinite(parsedTaskRate) || parsedTaskRate <= 0)) {
      setFormError('Enter a payment rate greater than zero for each approved deliverable.');
      return;
    }
    if (!isBugBountyProject && !taskUnitName.trim()) {
      setFormError('Describe what one paid deliverable or work unit represents.');
      return;
    }
    const parsedDeliverableCount = Number(deliverableCount);
    if (!isBugBountyProject && (!Number.isSafeInteger(parsedDeliverableCount) || parsedDeliverableCount < 1)) {
      setFormError('Enter at least one work item per submission.');
      return;
    }

    const inScopeList = inScopeText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const outOfScopeList = outOfScopeText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const countriesList = supportedCountriesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const resources = resourcesText
      .split('\n')
      .map((line) => {
        const [label, ...urlParts] = line.split('|');
        return { label: label.trim(), url: urlParts.join('|').trim() };
      })
      .filter((resource) => resource.label && /^https?:\/\//i.test(resource.url));

    const bountyStructure: ProjectBountyStructure = {
      critical: parseFloat(criticalBounty) || 75,
      high: parseFloat(highBounty) || 40,
      medium: parseFloat(medBounty) || 20,
      low: parseFloat(lowBounty) || 10,
      testCaseBounty: isBugBountyProject ? parseFloat(testCaseBounty) || 15 : parsedTaskRate
    };

    try {
      await createProject({
      title: title.trim(),
      company: company.trim(),
      companyLogo: companyLogo || 'briefcase',
      category,
      projectTrack: track,
      paymentModel: isBugBountyProject ? 'per_approved_bug' : 'per_task',
      taskUnitName: !isBugBountyProject ? taskUnitName : undefined,
      taskRate: !isBugBountyProject ? parsedTaskRate : undefined,
      deliverablesGuide: !isBugBountyProject
        ? {
            overview: shortDescription,
            instructions: deliverablesInstructions,
            fileFormat: deliverableFormat,
            sampleCountRequired: isBugBountyProject ? parseInt(deliverableCount, 10) || 1 : parsedDeliverableCount,
            acceptanceCriteria: [
              'The submitted work meets the project brief and acceptance criteria.',
              ...(deliverableFormat === 'No file required'
                ? ['No file attachment is required.']
                : [`Files conform to the specified ${deliverableFormat} format.`])
            ]
          }
        : undefined,
      shortDescription: shortDescription.trim(),
      fullOverview: fullOverview.trim() || shortDescription.trim(),
      applicationFormUrl: normalizedApplicationFormUrl || undefined,
      resources,
      inScope: inScopeList,
      outOfScope: outOfScopeList,
      requiredDevices: selectedDevices,
      supportedCountries: countriesList.length > 0 ? countriesList : ['Global'],
      slotsTotal: slotsNum,
      deadline,
      status: 'active',
      bountyStructure,
      totalBudget: budgetNum,
      clientId: clientProfile.id || 'client-primary'
      });

      onClose();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to publish this project. Please try again.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5 animate-fade-in">
      <div className="bg-[#0B132B] border border-[#1E2E4E] rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
        
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-[#1E2E4E] flex items-center justify-between bg-[#080D1A]/80">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-[#007AFF]/10 border border-[#007AFF]/30 text-[#00A3E0]">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-white text-base sm:text-lg tracking-tight">
                  Create a Project
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                Describe the work, requirements, compensation, and application deadline.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#111C33] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-5 text-xs">
          {formError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Section 1: Track & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-200 mb-1.5">
                Work Type *
              </label>
              <select
                value={track}
                onChange={(e) => {
                  const tr = e.target.value as ProjectTrack;
                  setTrack(tr);
                  if (tr === 'general') {
                    setCategory('General');
                  } else if (tr === 'qa_functional') {
                    setCategory('Functional');
                  } else if (tr === 'data_collection') {
                    setCategory('AI Data Collection');
                  } else if (tr === 'ai_evaluation') {
                    setCategory('AI Model Evaluation');
                  } else if (tr === 'special_field') {
                    setCategory('Special In-Field');
                  } else if (tr === 'ux_research') {
                    setCategory('Research & Surveys');
                  } else if (tr === 'localization') {
                    setCategory('Translation');
                  }
                }}
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl px-3 py-2.5 text-white font-bold focus:outline-none focus:border-[#007AFF]"
              >
                <option value="general">General Freelance Project</option>
                <option value="qa_functional">Software QA & Defect Review</option>
                <option value="data_collection">Data Collection</option>
                <option value="ai_evaluation">AI Evaluation</option>
                <option value="special_field">Field Work</option>
                <option value="ux_research">User Research</option>
                <option value="localization">Localization & Translation</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-200 mb-1.5">Project Category *</label>
              <select
                onChange={(e) => setCategory(e.target.value as ProjectCategory)}
                value={category}
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl px-3 py-2.5 text-white font-bold focus:outline-none focus:border-[#007AFF]"
              >
                <optgroup label="General work">
                  <option value="General">General</option>
                  <option value="Software Development">Software Development</option>
                  <option value="Research & Surveys">Research & Surveys</option>
                  <option value="Content & Writing">Content & Writing</option>
                  <option value="Design & Creative">Design & Creative</option>
                  <option value="Data & Analytics">Data & Analytics</option>
                  <option value="Marketing">Marketing</option>
                  <option value="Translation">Translation</option>
                  <option value="Other">Other</option>
                </optgroup>
                <optgroup label="Specialist work">
                <option value="Payment & Checkout">Payment & Checkout</option>
                <option value="Functional">Software QA</option>
                <option value="Usability">Usability</option>
                <option value="Security">Security Testing</option>
                <option value="Performance">Performance Testing</option>
                <option value="Localization">Localization</option>
                <option value="AI Data Collection">AI Data Collection</option>
                <option value="AI Model Evaluation">AI Model Evaluation</option>
                <option value="Special In-Field">Special In-Field</option>
                <option value="Exploratory">Exploratory</option>
                </optgroup>
              </select>
            </div>
          </div>

          {/* Section 2: Project Title & Client Organization */}
          <div className="space-y-3">
            <div>
              <label className="block font-bold text-slate-200 mb-1.5">Project Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Research assistant for a customer study"
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl px-3.5 py-2.5 text-white font-bold text-sm focus:outline-none focus:border-[#007AFF]"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-200 mb-1.5">
                  Organization or Client *
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Organization name"
                  className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-[#007AFF]"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-200 mb-1.5">Brand Icon / Emoji</label>
                <input
                  type="text"
                  value={companyLogo}
                  onChange={(e) => setCompanyLogo(e.target.value)}
                  placeholder="e.g. briefcase"
                  className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl px-3 py-2 text-white font-bold text-center focus:outline-none focus:border-[#007AFF]"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Descriptions */}
          <div className="space-y-3">
            <div>
              <label className="block font-bold text-slate-200 mb-1.5">
                Short Summary *
              </label>
              <input
                type="text"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="What work needs to be done, and what outcome are you looking for?"
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl px-3.5 py-2 text-white text-xs focus:outline-none focus:border-[#007AFF]"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-slate-200 mb-1.5">
                Project Description & Requirements
              </label>
              <textarea
                rows={3}
                value={fullOverview}
                onChange={(e) => setFullOverview(e.target.value)}
                placeholder="Describe the work, expected deliverables, qualifications, and how you will review submissions."
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl p-3 text-white text-xs focus:outline-none focus:border-[#007AFF] leading-relaxed"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-200 mb-1.5">
                Reference Links & Attachments
              </label>
              <textarea
                rows={3}
                value={resourcesText}
                onChange={(e) => setResourcesText(e.target.value)}
                placeholder="One per line: Test build | https://example.com/build"
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl p-3 text-white text-xs focus:outline-none focus:border-[#007AFF] leading-relaxed"
              />
              <p className="text-[10px] text-slate-500 mt-1">These links appear in the project page and the invite email.</p>
            </div>
            <div>
              <label className="block font-bold text-slate-200 mb-1.5">Google Form application link (optional)</label>
              <input
                type="url"
                value={applicationFormUrl}
                onChange={(event) => setApplicationFormUrl(event.target.value)}
                placeholder="https://docs.google.com/forms/d/.../viewform"
                className="w-full rounded-xl border border-[#1E2E4E] bg-[#080D1A] px-3 py-2.5 text-white focus:border-[#007AFF] focus:outline-none"
              />
              <p className="mt-1 text-[10px] text-slate-500">When provided, Apply opens this form in a new tab. Leave blank to use Trainluna’s application form.</p>
            </div>
          </div>

          {/* Section 4: Dynamic Payout Architecture */}
          {isBugBountyProject ? (
            <div className="p-4 bg-[#080D1A] rounded-xl border border-[#1E2E4E] space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                  Slot Payout Rates ($ USD)
                </span>
                <span className="text-[11px] text-slate-400">Paid for approved defects or test runs</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                <div className="p-2 rounded-lg bg-[#111C33] border border-rose-500/30">
                  <label className="text-[10px] text-rose-400 block font-bold mb-1">Critical ($)</label>
                  <input
                    type="number"
                    value={criticalBounty}
                    onChange={(e) => setCriticalBounty(e.target.value)}
                    className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded px-2 py-1 text-center text-white font-black"
                  />
                </div>
                <div className="p-2 rounded-lg bg-[#111C33] border border-amber-500/30">
                  <label className="text-[10px] text-amber-400 block font-bold mb-1">High ($)</label>
                  <input
                    type="number"
                    value={highBounty}
                    onChange={(e) => setHighBounty(e.target.value)}
                    className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded px-2 py-1 text-center text-white font-black"
                  />
                </div>
                <div className="p-2 rounded-lg bg-[#111C33] border border-blue-500/30">
                  <label className="text-[10px] text-blue-400 block font-bold mb-1">Medium ($)</label>
                  <input
                    type="number"
                    value={medBounty}
                    onChange={(e) => setMedBounty(e.target.value)}
                    className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded px-2 py-1 text-center text-white font-black"
                  />
                </div>
                <div className="p-2 rounded-lg bg-[#111C33] border border-slate-600/30">
                  <label className="text-[10px] text-slate-400 block font-bold mb-1">Low ($)</label>
                  <input
                    type="number"
                    value={lowBounty}
                    onChange={(e) => setLowBounty(e.target.value)}
                    className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded px-2 py-1 text-center text-white font-black"
                  />
                </div>
                <div className="p-2 rounded-lg bg-[#111C33] border border-emerald-500/30 col-span-2 sm:col-span-1">
                  <label className="text-[10px] text-emerald-400 block font-bold mb-1">Test Case ($)</label>
                  <input
                    type="number"
                    value={testCaseBounty}
                    onChange={(e) => setTestCaseBounty(e.target.value)}
                    className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded px-2 py-1 text-center text-white font-black"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 bg-purple-950/20 rounded-xl border border-purple-800/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-purple-200 flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                  Compensation & Deliverables
                </span>
                <span className="text-[11px] text-purple-300">Paid when the submitted work is approved</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-[11px] text-slate-300 block font-bold mb-1">
                    Rate per Unit ($)
                  </label>
                  <input
                    type="number"
                    value={taskRate}
                    onChange={(e) => setTaskRate(e.target.value)}
                    className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-lg px-3 py-2 text-emerald-400 font-black text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] text-slate-300 block font-bold mb-1">
                    Unit Description
                  </label>
                  <input
                    type="text"
                    value={taskUnitName}
                    onChange={(e) => setTaskUnitName(e.target.value)}
                    placeholder="e.g. Per article, per survey, hourly"
                    className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-lg px-3 py-2 text-white font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-300 block font-bold mb-1">
                    Work Items per Submission
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={deliverableCount}
                    onChange={(e) => setDeliverableCount(e.target.value)}
                    className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-lg px-3 py-2 text-white font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-300 block font-bold mb-1">
                  Deliverable Format
                </label>
                <DeliverableFormatSelect
                  value={deliverableFormat}
                  onChange={setDeliverableFormat}
                  options={getDeliverableFormatOptions(deliverableFormat)}
                  label="Deliverable file format"
                  className="rounded-lg bg-[#080D1A] border border-[#1E2E4E] text-white"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-300 block font-bold mb-1">
                  Instructions for Freelancers
                </label>
                <textarea
                  rows={2}
                  value={deliverablesInstructions}
                  onChange={(e) => setDeliverablesInstructions(e.target.value)}
                  placeholder="Add any specific instructions or acceptance criteria."
                  className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-lg p-2.5 text-white text-xs"
                />
              </div>
            </div>
          )}

          {/* Section 5: Target Hardware Fleet */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-200 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[#00A3E0]" />
                Optional Device Requirements
              </label>
              <span className="text-[11px] text-slate-400">
                Select devices only if they are required for the work.
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {ALL_DEVICES.map((dev) => {
                const isChecked = selectedDevices.includes(dev);
                return (
                  <button
                    key={dev}
                    type="button"
                    onClick={() => handleDeviceToggle(dev)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border ${
                      isChecked
                        ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-sm'
                        : 'bg-[#111C33] text-slate-400 border-[#1E2E4E] hover:text-slate-200'
                    }`}
                  >
                    {isChecked && <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>{dev}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 6: Project Scope */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-200 mb-1">
                Work Included (comma separated)
              </label>
              <textarea
                rows={2}
                value={inScopeText}
                onChange={(e) => setInScopeText(e.target.value)}
                placeholder="e.g. Interviewing, transcription, analysis"
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl p-2.5 text-white text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-200 mb-1">
                Work Not Included (comma separated)
              </label>
              <textarea
                rows={2}
                value={outOfScopeText}
                onChange={(e) => setOutOfScopeText(e.target.value)}
                placeholder="e.g. Travel, paid software licenses"
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl p-2.5 text-white text-xs"
              />
            </div>
          </div>

          {/* Section 7: Budget, Slots & Deadline */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-[#1E2E4E]">
            <div>
              <label className="block font-bold text-slate-200 mb-1 flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                Total Project Budget ($ USD) *
              </label>
              <input
                type="number"
                value={totalBudget}
                onChange={(e) => setTotalBudget(e.target.value)}
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl px-3 py-2 text-white font-bold text-emerald-400"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-slate-200 mb-1 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-[#00A3E0]" />
                Number of Freelancers *
              </label>
              <input
                type="number"
                value={slotsTotal}
                onChange={(e) => setSlotsTotal(e.target.value)}
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl px-3 py-2 text-white font-bold"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-slate-200 mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-amber-400" />
                Application Deadline *
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full bg-[#080D1A] border border-[#1E2E4E] rounded-xl px-3 py-2 text-white font-bold"
                required
              />
            </div>
          </div>

          {/* Footer Submit Buttons */}
          <div className="pt-4 border-t border-[#1E2E4E] flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              The project will appear in the marketplace after publishing.
            </span>

            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-[#111C33] hover:bg-slate-700 text-slate-300 font-bold rounded-xl transition border border-[#1E2E4E]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 bg-[#007AFF] hover:bg-[#0066EE] text-white font-black rounded-xl shadow-lg shadow-[#007AFF]/30 flex items-center space-x-2 transition active:scale-95"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Publish Project</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
