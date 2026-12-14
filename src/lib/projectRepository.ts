import { AttachmentFile, BugReport, PayoutRequest, Project, ProjectResource, SubmissionStatus, TaskSubmission } from '../types';
import { normalizeProjectStatus } from './projectStatus';
import { supabase } from './supabase';
import { getMissingTesterProfileFields } from './testerProfileCompleteness.js';

type ProjectRow = {
  id: string;
  title: string;
  company: string;
  short_description: string;
  full_overview: string;
  category: Project['category'];
  project_track: Project['projectTrack'] | null;
  payment_model: Project['paymentModel'] | null;
  status: Project['status'];
  is_featured?: boolean;
  deadline: string | null;
  starts_at: string | null;
  slots_total: number;
  slots_filled: number;
  total_budget: number;
  budget_disbursed: number;
  project_data: Partial<Project>;
};

export async function fetchProjectsFromSupabase(): Promise<Project[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;

  const projectIds = (data || []).map((row) => row.id);
  const { data: resourceRows, error: resourceError } = projectIds.length > 0
    ? await supabase.from('project_resources').select('project_id,label,url,sort_order').in('project_id', projectIds).order('sort_order', { ascending: true })
    : { data: [], error: null };

  const resourcesByProject = new Map<string, ProjectResource[]>();
  if (!resourceError) {
    (resourceRows || []).forEach((resource) => {
      const existing = resourcesByProject.get(resource.project_id) || [];
      existing.push({ label: resource.label, url: resource.url });
      resourcesByProject.set(resource.project_id, existing);
    });
  }

  return ((data || []) as ProjectRow[]).map(row => ({
    ...(row.project_data || {}),
    id: row.id,
    title: row.title,
    company: row.company,
    shortDescription: row.short_description,
    fullOverview: row.full_overview,
    category: row.category,
    projectTrack: row.project_track || undefined,
    paymentModel: row.payment_model || undefined,
    status: normalizeProjectStatus(row.status),
    isFeatured: row.project_data?.isFeatured ?? row.is_featured ?? false,
    deadline: row.deadline || '',
    startsAt: row.starts_at || '',
    slotsTotal: row.slots_total,
    slotsFilled: row.slots_filled,
    totalBudget: Number(row.total_budget),
    budgetDisbursed: Number(row.budget_disbursed),
    resources: resourcesByProject.get(row.id) || (Array.isArray(row.project_data?.resources) ? row.project_data.resources : [])
  })) as Project[];
}

async function replaceProjectResources(projectId: string, resources: ProjectResource[] = []) {
  if (!supabase) return;

  const { error: deleteError } = await supabase.from('project_resources').delete().eq('project_id', projectId);
  if (deleteError) throw deleteError;
  if (resources.length === 0) return;

  const { error: insertError } = await supabase.from('project_resources').insert(
    resources.map((resource, sortOrder) => ({
      project_id: projectId,
      label: resource.label,
      url: resource.url,
      sort_order: sortOrder
    }))
  );
  if (insertError) throw insertError;
}

export function normalizeProjectForPersistence(project: Partial<Project>) {
  const normalizedStatus = normalizeProjectStatus(project.status);

  return {
    ...(project.title !== undefined && { title: project.title }),
    ...(project.company !== undefined && { company: project.company }),
    ...(project.shortDescription !== undefined && { shortDescription: project.shortDescription }),
    ...(project.fullOverview !== undefined && { fullOverview: project.fullOverview }),
    ...(project.applicationFormUrl !== undefined && { applicationFormUrl: project.applicationFormUrl }),
    ...(project.resources !== undefined && { resources: project.resources }),
    ...(project.category !== undefined && { category: project.category }),
    ...(project.projectTrack !== undefined && { projectTrack: project.projectTrack }),
    ...(project.paymentModel !== undefined && { paymentModel: project.paymentModel }),
    ...(project.taskUnitName !== undefined && { taskUnitName: project.taskUnitName }),
    ...(project.taskRate !== undefined && { taskRate: project.taskRate }),
    ...(project.deliverablesGuide !== undefined && { deliverablesGuide: project.deliverablesGuide }),
    ...(project.companyLogo !== undefined && { companyLogo: project.companyLogo }),
    ...(project.inScope !== undefined && { inScope: project.inScope }),
    ...(project.outOfScope !== undefined && { outOfScope: project.outOfScope }),
    ...(project.requiredDevices !== undefined && { requiredDevices: project.requiredDevices }),
    ...(project.supportedCountries !== undefined && { supportedCountries: project.supportedCountries }),
    ...(project.slotsTotal !== undefined && { slotsTotal: project.slotsTotal }),
    ...(project.slotsFilled !== undefined && { slotsFilled: project.slotsFilled }),
    ...(project.deadline !== undefined && { deadline: project.deadline }),
    ...(project.startsAt !== undefined && { startsAt: project.startsAt }),
    ...(project.status !== undefined && { status: normalizedStatus }),
    ...(project.isFeatured !== undefined && { isFeatured: project.isFeatured }),
    ...(project.bountyStructure !== undefined && { bountyStructure: project.bountyStructure }),
    ...(project.totalBudget !== undefined && { totalBudget: project.totalBudget }),
    ...(project.budgetDisbursed !== undefined && { budgetDisbursed: project.budgetDisbursed }),
    ...(project.clientId !== undefined && { clientId: project.clientId }),
    ...(project.createdAt !== undefined && { createdAt: project.createdAt })
  };
}

function toProjectRow(project: Project, clientId: string) {
  return {
    ...(project.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(project.id) && { id: project.id }),
    client_id: clientId,
    title: project.title,
    company: project.company,
    short_description: project.shortDescription,
    full_overview: project.fullOverview,
    category: project.category,
    project_track: project.projectTrack || null,
    payment_model: project.paymentModel || null,
    status: normalizeProjectStatus(project.status),
    deadline: project.deadline || null,
    starts_at: project.startsAt || null,
    slots_total: project.slotsTotal,
    slots_filled: project.slotsFilled,
    application_fee_kes: 0,
    total_budget: project.totalBudget,
    budget_disbursed: project.budgetDisbursed,
    project_data: normalizeProjectForPersistence(project)
  };
}

async function requireUserId() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return data.user?.id || null;
}

export async function createProjectInSupabase(project: Project) {
  if (!supabase) return;
  const clientId = await requireUserId();
  if (!clientId) throw new Error('You must be signed in to create a project.');
  const { data, error } = await supabase.from('projects').insert(toProjectRow(project, clientId)).select('id').single();
  if (error) throw error;
  await replaceProjectResources(data.id, project.resources);
}

export async function updateProjectInSupabase(projectId: string, updates: Partial<Project>) {
  if (!supabase) return;

  const projectPayload = normalizeProjectForPersistence(updates);

  const { error } = await supabase.from('projects').update({
    ...(updates.title !== undefined && { title: updates.title }),
    ...(updates.company !== undefined && { company: updates.company }),
    ...(updates.shortDescription !== undefined && { short_description: updates.shortDescription }),
    ...(updates.fullOverview !== undefined && { full_overview: updates.fullOverview }),
    ...(updates.category !== undefined && { category: updates.category }),
    ...(updates.projectTrack !== undefined && { project_track: updates.projectTrack }),
    ...(updates.paymentModel !== undefined && { payment_model: updates.paymentModel }),
    ...(updates.status !== undefined && { status: normalizeProjectStatus(updates.status) }),
    ...(updates.deadline !== undefined && { deadline: updates.deadline }),
    ...(updates.startsAt !== undefined && { starts_at: updates.startsAt || null }),
    ...(updates.slotsTotal !== undefined && { slots_total: updates.slotsTotal }),
    ...(updates.slotsFilled !== undefined && { slots_filled: updates.slotsFilled }),
    ...(updates.totalBudget !== undefined && { total_budget: updates.totalBudget }),
    ...(updates.budgetDisbursed !== undefined && { budget_disbursed: updates.budgetDisbursed }),
    project_data: projectPayload,
    updated_at: new Date().toISOString()
  }).eq('id', projectId);
  if (error) throw error;
  if (updates.resources !== undefined) await replaceProjectResources(projectId, updates.resources);
}

export type ProjectApplicationFormOpen = {
  testerId: string;
  testerName: string;
  testerEmail: string;
  openedAt: string;
};

type ProjectApplicationFormOpenProfile = {
  name: string | null;
  email: string | null;
};

function normalizeProjectApplicationFormOpenProfile(
  profile: ProjectApplicationFormOpenProfile | ProjectApplicationFormOpenProfile[] | null
): ProjectApplicationFormOpenProfile | undefined {
  return Array.isArray(profile) ? profile[0] : profile || undefined;
}

export async function fetchProjectApplicationFormOpens(projectId: string): Promise<ProjectApplicationFormOpen[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('project_application_form_opens')
    .select('tester_id, opened_at, profile:profiles!project_application_form_opens_tester_id_fkey(name,email)')
    .eq('project_id', projectId)
    .order('opened_at', { ascending: false });

  if (error) throw error;
  return (data || []).map((row) => {
    const profile = normalizeProjectApplicationFormOpenProfile(row.profile);
    return {
      testerId: row.tester_id,
      testerName: profile?.name || 'Freelancer',
      testerEmail: profile?.email || '',
      openedAt: row.opened_at
    };
  });
}

export async function fetchMyProjectApplicationFormOpens(testerId: string): Promise<string[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('project_application_form_opens')
    .select('project_id')
    .eq('tester_id', testerId);

  if (error) throw error;
  return (data || []).map((row) => row.project_id);
}

export async function recordProjectApplicationFormOpen(projectId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!data.user) throw new Error('Sign in as a freelancer before opening the application form.');

  const { error } = await supabase.from('project_application_form_opens').insert({
    project_id: projectId,
    tester_id: data.user.id
  });
  if (error && error.code !== '23505') throw error;
}

export async function deleteProjectFromSupabase(projectId: string) {
  if (!supabase) return;
  const { error } = await supabase.from('projects').delete().eq('id', projectId);
  if (error) throw error;
}

export async function fetchApplicationsFromSupabase() {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('applications')
    .select(`
      *,
      project:project_id (
        id,
        title,
        company
      ),
      application_utest_details (*),
      profiles:tester_id (
        id,
        name,
        email,
        profile_data
      )
    `)
    .order('applied_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function submitProjectApplicationInSupabase(application: {
  projectId: string;
  experienceNote: string;
  portfolioUrl?: string;
}) {
  if (!supabase) return null;

  const { data, error } = await supabase.rpc('submit_project_application', {
    p_project_id: application.projectId,
    p_experience_note: application.experienceNote,
    p_portfolio_url: application.portfolioUrl || null
  });
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('The application was not saved. Please try again.');
  return row;
}

export interface RegisteredTester {
  id: string;
  name: string;
  email: string;
}

export interface TesterNeedingProfileUpdate extends RegisteredTester {
  missingFields: string[];
}

export async function fetchTestersNeedingProfileUpdatesFromSupabase(): Promise<TesterNeedingProfileUpdate[]> {
  if (!supabase) throw new Error('Trainluna user directory is not configured.');

  const pageSize = 1000;
  const profiles: Array<{
    id: string;
    name: string | null;
    email: string | null;
    country: string | null;
    profile_data: Record<string, unknown> | null;
  }> = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id,name,email,country,profile_data')
      .eq('role', 'tester')
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    profiles.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }

  const testerIds = profiles.map((profile) => profile.id);
  const detailsByTester = new Map<string, Record<string, unknown>[]>();
  const testerBatchSize = 200;
  for (let batchStart = 0; batchStart < testerIds.length; batchStart += testerBatchSize) {
    const testerBatch = testerIds.slice(batchStart, batchStart + testerBatchSize);
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await supabase
        .from('application_utest_details')
        .select('tester_id,full_name,utest_id,utest_email,date_of_birth,phone_number,country')
        .in('tester_id', testerBatch)
        .order('tester_id', { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) throw error;
      (data || []).forEach((details) => {
        const current = detailsByTester.get(details.tester_id) || [];
        current.push(details);
        detailsByTester.set(details.tester_id, current);
      });
      if (!data || data.length < pageSize) break;
    }
  }

  return profiles.flatMap((profile) => {
    if (!profile.email) return [];
    const missingFields = getMissingTesterProfileFields(profile, detailsByTester.get(profile.id) || []);
    return missingFields.length > 0
      ? [{
          id: profile.id,
          name: profile.name || profile.email.split('@')[0] || 'Tester',
          email: profile.email,
          missingFields
        }]
      : [];
  });
}

export async function fetchRegisteredTestersFromSupabase(): Promise<RegisteredTester[]> {
  if (!supabase) throw new Error('Trainluna user directory is not configured.');

  const { data, error } = await supabase
    .from('profiles')
    .select('id,name,email')
    .eq('role', 'tester')
    .order('name', { ascending: true });

  if (error) throw error;
  return (data || []).map((profile) => ({
    id: profile.id,
    name: profile.name || profile.email?.split('@')[0] || 'Tester',
    email: profile.email || ''
  })).filter((profile) => profile.email);
}

export async function fetchSubmissionsFromSupabase() {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('submissions')
    .select('*,attachments(*)')
    .order('submitted_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

type SubmissionPersistenceInput = {
  id: string;
  resubmissionOfId?: string;
  projectId: string;
  testerId: string;
  kind: 'bug' | 'task';
  title: string;
  details: string;
  status: SubmissionStatus;
  bountyEarned: number;
  submittedAt: string;
  payload: Record<string, unknown>;
  attachments: AttachmentFile[];
};

export async function createSubmissionInSupabase(submission: SubmissionPersistenceInput) {
  if (!supabase) return;

  const { data, error } = await supabase
    .from('submissions')
    .insert({
      id: submission.id,
      resubmission_of: submission.resubmissionOfId || null,
      project_id: submission.projectId,
      tester_id: submission.testerId,
      kind: submission.kind,
      title: submission.title,
      details: submission.details,
      status: submission.status,
      bounty_earned: submission.bountyEarned,
      submitted_at: submission.submittedAt,
      payload: submission.payload
    })
    .select('id')
    .single();

  if (error) throw error;
  if (!submission.attachments.length) return data.id as string;

  const { error: attachmentError } = await supabase.from('attachments').insert(
    submission.attachments.map((attachment) => ({
      submission_id: data.id,
      owner_id: submission.testerId,
      name: attachment.name,
      mime_type: attachment.type || 'application/octet-stream',
      bytes: attachment.size || 0,
      secure_url: attachment.url,
      public_id: attachment.publicId || attachment.id,
      resource_type: attachment.resourceType || 'auto',
      created_at: attachment.uploadedAt || submission.submittedAt
    }))
  );

  if (attachmentError) throw attachmentError;
  return data.id as string;
}

export async function updateSubmissionInSupabase(submissionId: string, updates: {
  status: SubmissionStatus;
  bountyEarned?: number;
  clientFeedback?: string;
  clientRating?: number;
  reviewedAt?: string;
}) {
  if (!supabase) return;

  const { error } = await supabase.from('submissions').update({
    status: updates.status,
    ...(updates.bountyEarned !== undefined && { bounty_earned: updates.bountyEarned }),
    ...(updates.clientFeedback !== undefined && { client_feedback: updates.clientFeedback }),
    ...(updates.clientRating !== undefined && { client_rating: updates.clientRating }),
    ...(updates.reviewedAt !== undefined && { reviewed_at: updates.reviewedAt })
  }).eq('id', submissionId);

  if (error) throw error;
}

export async function approveSubmissionInSupabase(submissionId: string, updates: {
  bountyEarned: number;
  clientFeedback?: string;
  clientRating?: number;
  reviewedAt: string;
}) {
  if (!supabase) return;

  const { data, error } = await supabase
    .from('submissions')
    .update({
      status: 'approved',
      bounty_earned: updates.bountyEarned,
      client_feedback: updates.clientFeedback ?? null,
      client_rating: updates.clientRating ?? null,
      reviewed_at: updates.reviewedAt
    })
    .eq('id', submissionId)
    .eq('status', 'under_review')
    .select('id')
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error('This submission has already been reviewed. Refresh the page before continuing.');
}

export async function fetchPayoutRequestsFromSupabase(testerId: string) {
  if (!supabase || !testerId) return [];

  const { data, error } = await supabase
    .from('payout_requests')
    .select('*')
    .eq('tester_id', testerId)
    .order('requested_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createPayoutRequestInSupabase(request: PayoutRequest) {
  if (!supabase) return;

  const { error } = await supabase.from('payout_requests').insert({
    id: request.id,
    tester_id: request.testerId,
    amount: request.amount,
    method: request.method,
    destination_account: request.destinationAccount,
    status: request.status,
    transaction_ref: request.transactionRef,
    requested_at: request.requestedAt,
    completed_at: request.completedAt || null
  });

  if (error) throw error;
}

export async function upsertApplicationInSupabase(app: {
  id: string;
  project_id: string;
  tester_id: string;
  status: string;
  invite_status?: string | null;
  selected_devices: string[];
  experience_note: string;
  applied_at: string;
  last_invite_sent_at?: string | null;
  invite_history?: any[];
}) {
  if (!supabase) return;

  const { error } = await supabase
    .from('applications')
    .upsert({
      id: app.id,
      project_id: app.project_id,
      tester_id: app.tester_id,
      status: app.status,
      invite_status: app.invite_status || null,
      selected_devices: app.selected_devices,
      experience_note: app.experience_note,
      applied_at: app.applied_at,
      last_invite_sent_at: app.last_invite_sent_at || null,
      invite_history: app.invite_history || [],
      updated_at: new Date().toISOString()
    }, { onConflict: 'project_id,tester_id' });

  if (error) throw error;
}

export async function upsertApplicationUtestDetailsInSupabase(details: {
  application_id: string;
  tester_id: string;
  full_name: string;
  utest_id: string;
  utest_email: string;
  date_of_birth: string;
  age_range: string;
  country: string;
  smartphone: string;
  phone_number: string;
  device_confirmation: string;
  has_valid_id: boolean;
  willing_voice_recording: boolean;
  utest_account_screenshot_url: string;
}) {
  if (!supabase) return;

  const { error } = await supabase
    .from('application_utest_details')
    .upsert({
      ...details,
      date_of_birth: details.date_of_birth || null,
      updated_at: new Date().toISOString()
    }, { onConflict: 'application_id' });

  if (error) throw error;
}

export async function updateTesterApplicationUtestDetailsInSupabase(testerId: string, details: {
  full_name?: string;
  utest_id?: string;
  utest_email?: string;
  date_of_birth?: string;
  country?: string;
  phone_number?: string;
}) {
  if (!supabase) return;

  const { error } = await supabase
    .from('application_utest_details')
    .update({
      ...details,
      date_of_birth: details.date_of_birth || null,
      phone_number: details.phone_number || '',
      updated_at: new Date().toISOString()
    })
    .eq('tester_id', testerId);

  if (error) throw error;
}

export async function updateApplicationInSupabase(appId: string, updates: { status?: string; invite_status?: string | null; accepted_invite_at?: string | null; last_invite_sent_at?: string | null; invite_history?: any[]; selected_devices?: string[]; updated_at?: string }) {
  if (!supabase) return;

  const { error } = await supabase
    .from('applications')
    .update({
      ...updates,
      updated_at: updates.updated_at || new Date().toISOString()
    })
    .eq('id', appId);

  if (error) throw error;
}
