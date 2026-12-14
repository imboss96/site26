import { supabase } from './supabase';
import { requireAccessToken, requestJson } from './mpesaPayoutService';

export type JobEmploymentType = 'Full-time' | 'Part-time' | 'Contract' | 'Internship' | 'Temporary';
export type JobWorkplaceType = 'On-site' | 'Hybrid' | 'Remote';
export type JobSalaryPeriod = 'hourly' | 'monthly' | 'yearly' | 'fixed' | 'unspecified';
export type JobApplicationStatus = 'submitted' | 'reviewing' | 'shortlisted' | 'approved' | 'accepted' | 'declined' | 'rejected' | 'withdrawn';
export type JobTaskStatus = 'not_started' | 'in_progress' | 'submitted' | 'changes_requested' | 'completed';

export type JobListing = {
  id: string;
  organization_id: string;
  organization_name: string;
  title: string;
  employment_type: JobEmploymentType;
  workplace_type: JobWorkplaceType;
  location: string;
  description: string;
  requirements: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_period: JobSalaryPeriod;
  salary_currency: 'KES' | 'USD' | 'EUR' | 'GBP';
  application_deadline: string | null;
  status: 'published' | 'closed';
  created_at: string;
  updated_at: string;
};

export type JobApplication = {
  id: string;
  job_id: string;
  applicant_id: string;
  candidate_name: string;
  candidate_email: string;
  cover_letter: string;
  resume_url: string | null;
  status: JobApplicationStatus;
  luna_points_spent?: number;
  luna_points_refunded_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type JobTaskEvent = {
  id: string;
  task_id: string;
  actor_id: string;
  actor_role: 'organization' | 'freelancer';
  event_type: 'created' | 'in_progress' | 'submitted' | 'changes_requested' | 'completed';
  note: string;
  created_at: string;
};

export type JobTask = {
  id: string;
  application_id: string;
  title: string;
  description: string;
  due_date: string | null;
  status: JobTaskStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
  events: JobTaskEvent[];
};

export type CreateJobInput = Pick<JobListing,
  'organization_name' | 'title' | 'employment_type' | 'workplace_type' | 'location' | 'description' |
  'requirements' | 'salary_period' | 'salary_currency' | 'application_deadline'> & {
    salary_min: number | null;
    salary_max: number | null;
  };

const requireClient = () => {
  if (!supabase) throw new Error('Jobs are unavailable because the database is not configured.');
  return supabase;
};

const JOB_RESUME_BUCKET = 'job-application-resumes';

export async function uploadJobResume(jobId: string, file: File) {
  const client = requireClient();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('Sign in before uploading your resume.');
  const allowedTypes = new Set(['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  const mimeType = file.type || ({ pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } as Record<string, string>)[extension] || '';
  if (!['pdf', 'doc', 'docx'].includes(extension) || (file.type && !allowedTypes.has(file.type))) {
    throw new Error('Upload your resume as a PDF, DOC, or DOCX file.');
  }
  if (file.size < 1 || file.size > 10 * 1024 * 1024) {
    throw new Error('Your resume must be 10 MB or smaller.');
  }
  const path = `${jobId}/${user.id}/${crypto.randomUUID()}.${extension}`;
  const { error } = await client.storage.from(JOB_RESUME_BUCKET).upload(path, file, {
    contentType: mimeType,
    cacheControl: '3600',
    upsert: false
  });
  if (error) {
    if (error.message.toLowerCase().includes('bucket not found')) {
      throw new Error(
        'Resume uploads are not configured in Supabase. Apply supabase/migrations/202612050007_private_job_application_resumes.sql, then try again.'
      );
    }
    throw error;
  }
  return path;
}

export async function deleteJobResume(path: string) {
  const { error } = await requireClient().storage.from(JOB_RESUME_BUCKET).remove([path]);
  if (error) throw error;
}

export async function getJobResumeUrl(pathOrUrl: string) {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const { data, error } = await requireClient().storage.from(JOB_RESUME_BUCKET).createSignedUrl(pathOrUrl, 3600);
  if (error) throw error;
  return data.signedUrl;
}

export async function fetchJobListings() {
  const { data, error } = await requireClient()
    .from('job_listings')
    .select('*')
    .eq('status', 'published')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as JobListing[];
}

export async function fetchLatestJobListings() {
  const { data, error } = await requireClient()
    .from('job_listings')
    .select('*')
    .eq('status', 'published')
    .order('created_at', { ascending: false })
    .limit(4);
  if (error) throw error;
  return (data || []) as JobListing[];
}

export async function fetchOrganizationJobs(organizationId: string) {
  const { data, error } = await requireClient()
    .from('job_listings')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as JobListing[];
}

export async function createJobListing(input: CreateJobInput) {
  const client = requireClient();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('Sign in with an organization account to post a job.');

  const { data, error } = await client
    .from('job_listings')
    .insert({ ...input, organization_id: user.id })
    .select('*')
    .single();
  if (error) throw error;
  return data as JobListing;
}

export async function updateJobListingStatus(jobId: string, status: JobListing['status']) {
  const { error } = await requireClient()
    .from('job_listings')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', jobId);
  if (error) throw error;
}

export async function fetchMyJobApplications() {
  const { data, error } = await requireClient()
    .from('job_applications')
    .select('*, job:job_listings(id,title,organization_name,location,workplace_type)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as (JobApplication & {
    job: Pick<JobListing, 'id' | 'title' | 'organization_name' | 'location' | 'workplace_type'> | null;
  })[];
}

export async function submitJobApplication(input: {
  jobId: string;
  candidateName: string;
  candidateEmail: string;
  coverLetter: string;
  resumeUrl: string;
}) {
  const client = requireClient();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('Sign in to apply for a job.');

  const { data, error } = await client.rpc('apply_for_job_with_luna_points', {
    p_job_id: input.jobId,
    p_candidate_name: input.candidateName.trim(),
    p_candidate_email: input.candidateEmail.trim(),
    p_cover_letter: input.coverLetter.trim(),
    p_resume_url: input.resumeUrl.trim() || null
  });
  if (error) {
    if (error.code === '23505') throw new Error('You have already applied for this job.');
    throw error;
  }
  return data as JobApplication;
}

export async function fetchMyLunaPointBalance() {
  const { data, error } = await requireClient().rpc('get_my_luna_points');
  if (error) throw error;
  return Number(data);
}

export async function withdrawJobApplication(applicationId: string) {
  const { error } = await requireClient().rpc('withdraw_job_application_with_luna_points', {
    p_application_id: applicationId
  });
  if (error) throw error;
}

export type LunaPointLedgerEntry = {
  id: string;
  amount: number;
  balance_after: number;
  entry_type: 'purchase' | 'application_spend' | 'application_refund';
  description: string;
  created_at: string;
};

export type LunaPointPurchase = {
  id: string;
  points: number;
  price_usd: number;
  amount_kes: number | null;
  exchange_rate: number | null;
  status: 'pending' | 'initiating' | 'paid' | 'failed' | 'expired';
  hold_expires_at: string;
  payment_method: 'mpesa' | 'crypto' | 'paypal';
  failure_reason?: string | null;
  mpesa_receipt?: string | null;
  provider_external_reference?: string | null;
  crypto_payment_id?: string | null;
  crypto_pay_currency?: string | null;
  crypto_network?: string | null;
  crypto_pay_amount?: number | null;
  crypto_pay_address?: string | null;
  crypto_payin_extra_id?: string | null;
  crypto_payment_status?: string | null;
  paypal_order_id?: string | null;
  paypal_approval_url?: string | null;
};

export type LunaPointCryptoOption = {
  code: string;
  label: string;
  network: string;
  minimum_usd: number;
  available_for_package: boolean;
};

export type LunaPointPackage = {
  id: string;
  name: string;
  points: number;
  price_usd: number;
  price_local: number;
  badge: string | null;
};

export type LunaPointPackageCatalog = {
  currency: string;
  exchange_rate: number;
  exchange_rate_at: string | null;
  packages: LunaPointPackage[];
};

const mapLunaPointPurchase = (row: Record<string, unknown>): LunaPointPurchase => ({
  id: String(row.id),
  points: Number(row.points),
  price_usd: Number(row.price_usd),
  amount_kes: row.amount_kes === null || row.amount_kes === undefined ? null : Number(row.amount_kes),
  exchange_rate: row.exchange_rate === null || row.exchange_rate === undefined ? null : Number(row.exchange_rate),
  status: row.status as LunaPointPurchase['status'],
  hold_expires_at: String(row.hold_expires_at || ''),
  payment_method: row.payment_method === 'crypto'
    ? 'crypto'
    : row.payment_method === 'paypal' ? 'paypal' : 'mpesa',
  failure_reason: typeof row.failure_reason === 'string' ? row.failure_reason : null,
  mpesa_receipt: typeof row.mpesa_receipt === 'string' ? row.mpesa_receipt : null,
  provider_external_reference: typeof row.provider_external_reference === 'string'
    ? row.provider_external_reference
    : null,
  crypto_payment_id: typeof row.crypto_payment_id === 'string' ? row.crypto_payment_id : null,
  crypto_pay_currency: typeof row.crypto_pay_currency === 'string' ? row.crypto_pay_currency : null,
  crypto_network: typeof row.crypto_network === 'string' ? row.crypto_network : null,
  crypto_pay_amount: row.crypto_pay_amount === null || row.crypto_pay_amount === undefined
    ? null
    : Number(row.crypto_pay_amount),
  crypto_pay_address: typeof row.crypto_pay_address === 'string' ? row.crypto_pay_address : null,
  crypto_payin_extra_id: typeof row.crypto_payin_extra_id === 'string' ? row.crypto_payin_extra_id : null,
  crypto_payment_status: typeof row.crypto_payment_status === 'string' ? row.crypto_payment_status : null,
  paypal_order_id: typeof row.paypal_order_id === 'string' ? row.paypal_order_id : null,
  paypal_approval_url: typeof row.paypal_approval_url === 'string' ? row.paypal_approval_url : null
});

export async function fetchLunaPointPackages(currency: string) {
  return requestJson<LunaPointPackageCatalog>(
    `/api/luna-points/packages?currency=${encodeURIComponent(currency)}`
  );
}

export async function beginLunaPointPurchase(phoneNumber: string, packageId: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ purchase: Record<string, unknown> }>('/api/luna-points/purchases', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ phoneNumber, packageId })
  });
  return mapLunaPointPurchase(result.purchase);
}

export async function fetchLunaPointCryptoOptions(packageId: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ currencies: LunaPointCryptoOption[] }>(
    `/api/luna-points/crypto-options?packageId=${encodeURIComponent(packageId)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return result.currencies;
}

export async function beginLunaPointCryptoPurchase(packageId: string, payCurrency: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ purchase: Record<string, unknown> }>('/api/luna-points/crypto-purchases', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ packageId, payCurrency })
  });
  return mapLunaPointPurchase(result.purchase);
}

export async function beginLunaPointPaypalPurchase(packageId: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ purchase: Record<string, unknown> }>('/api/luna-points/paypal-purchases', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ packageId })
  });
  return mapLunaPointPurchase(result.purchase);
}

export async function captureLunaPointPaypalPurchase(purchaseId: string, orderId: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ purchase: Record<string, unknown> }>(
    `/api/luna-points/paypal-purchases/${encodeURIComponent(purchaseId)}/capture`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderId })
    }
  );
  return mapLunaPointPurchase(result.purchase);
}

export async function fetchLunaPointPurchase(purchaseId: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ purchase: Record<string, unknown> }>(
    `/api/luna-points/purchases/${encodeURIComponent(purchaseId)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return mapLunaPointPurchase(result.purchase);
}

export async function cancelLunaPointPurchase(purchaseId: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ purchase: Record<string, unknown> }>(
    `/api/luna-points/purchases/${encodeURIComponent(purchaseId)}/cancel`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({})
    }
  );
  return mapLunaPointPurchase(result.purchase);
}

export async function fetchMyActiveLunaPointPurchase() {
  const client = requireClient();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('Sign in to view your pending Luna Points purchase.');

  const { data, error } = await client
    .from('luna_point_purchases')
    .select('id,points,price_usd,amount_kes,exchange_rate,status,hold_expires_at,payment_method,failure_reason,mpesa_receipt,provider_external_reference,crypto_payment_id,crypto_pay_currency,crypto_network,crypto_pay_amount,crypto_pay_address,crypto_payin_extra_id,crypto_payment_status,paypal_order_id,paypal_approval_url')
    .eq('user_id', user.id)
    .in('status', ['pending', 'initiating'])
    .gt('hold_expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? mapLunaPointPurchase(data) : null;
}

export async function fetchMyLunaPointLedger() {
  const { data, error } = await requireClient()
    .from('luna_point_ledger')
    .select('id,amount,balance_after,entry_type,description,created_at')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data || []) as LunaPointLedgerEntry[];
}

export async function fetchJobApplications(jobId: string) {
  const { data, error } = await requireClient()
    .from('job_applications')
    .select('*')
    .eq('job_id', jobId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return Promise.all((data || []).map(async application => ({
    ...application,
    resume_url: application.resume_url ? await getJobResumeUrl(application.resume_url) : null
  }))) as Promise<JobApplication[]>;
}

export async function fetchJobApplicationsForJobs(jobIds: string[]) {
  const uniqueJobIds = [...new Set(jobIds)];
  if (uniqueJobIds.length === 0) return [];
  const { data, error } = await requireClient()
    .from('job_applications')
    .select('*')
    .in('job_id', uniqueJobIds)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return Promise.all((data || []).map(async application => ({
    ...application,
    resume_url: application.resume_url ? await getJobResumeUrl(application.resume_url) : null
  }))) as Promise<JobApplication[]>;
}

export async function updateJobApplicationStatus(
  applicationId: string,
  status: Exclude<JobApplicationStatus, 'submitted' | 'accepted' | 'declined' | 'withdrawn'>
) {
  const { error } = await requireClient().rpc('update_job_application_status', {
    p_application_id: applicationId,
    p_status: status
  });
  if (error) throw error;
}

export async function declineJobOffer(applicationId: string) {
  const { error } = await requireClient().rpc('decline_job_offer', { p_application_id: applicationId });
  if (error) throw error;
}

export async function acceptJobOffer(applicationId: string) {
  const { error } = await requireClient().rpc('accept_job_offer', { p_application_id: applicationId });
  if (error) throw error;
}

export async function fetchJobApplicationTasks(applicationId: string) {
  const client = requireClient();
  const { data: taskRows, error: taskError } = await client
    .from('job_tasks')
    .select('*')
    .eq('application_id', applicationId)
    .order('created_at', { ascending: false });
  if (taskError) throw taskError;

  const tasks = (taskRows || []) as Omit<JobTask, 'events'>[];
  if (tasks.length === 0) return [];

  const { data: eventRows, error: eventError } = await client
    .from('job_task_events')
    .select('*')
    .in('task_id', tasks.map(task => task.id))
    .order('created_at', { ascending: true });
  if (eventError) throw eventError;

  const events = (eventRows || []) as JobTaskEvent[];
  return tasks.map(task => ({
    ...task,
    events: events.filter(event => event.task_id === task.id)
  }));
}

export async function createJobTask(
  applicationId: string,
  title: string,
  description: string,
  dueDate: string | null
) {
  const { data, error } = await requireClient().rpc('create_job_task', {
    p_application_id: applicationId,
    p_title: title,
    p_description: description,
    p_due_date: dueDate
  });
  if (error) throw error;
  if (typeof data !== 'string' || !data) throw new Error('The task was not saved.');
  return data;
}

export async function updateJobTaskStatus(taskId: string, status: JobTaskStatus, note: string) {
  const { error } = await requireClient().rpc('update_job_task_status', {
    p_task_id: taskId,
    p_status: status,
    p_note: note
  });
  if (error) throw error;
}

export function subscribeToJobApplicationTasks(
  applicationId: string,
  onChange: () => void,
  onError: (error: Error) => void
) {
  const client = requireClient();
  const channel = client
    .channel(`job-application-tasks-${applicationId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'job_tasks',
        filter: `application_id=eq.${applicationId}`
      },
      onChange
    )
    .subscribe(status => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onError(new Error('Live task updates are unavailable. Refresh to check the latest task status.'));
      }
    });
  return () => {
    void client.removeChannel(channel);
  };
}
