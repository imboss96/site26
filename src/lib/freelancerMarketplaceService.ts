import { supabase } from './supabase';
import type { MarketplaceCurrency } from './marketplaceCurrency';
import { requireAccessToken, requestJson } from './mpesaPayoutService';

export type ServiceMediaItem = {
  url: string;
  resource_type: 'image' | 'video';
};

export type ServicePackageTier = 'basic' | 'standard' | 'premium';

export type ServicePackage = {
  tier: ServicePackageTier;
  title: string;
  description: string;
  price_amount: number;
  currency: MarketplaceCurrency;
  delivery_days: number;
};

export type FreelancerService = {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  category: string;
  price_amount: number;
  currency: MarketplaceCurrency;
  delivery_days: number;
  standard_price_amount?: number | null;
  standard_delivery_days?: number | null;
  standard_description?: string | null;
  premium_price_amount?: number | null;
  premium_delivery_days?: number | null;
  premium_description?: string | null;
  weekly_subscription_enabled?: boolean;
  monthly_subscription_enabled?: boolean;
  image_url: string | null;
  media?: ServiceMediaItem[];
  status: 'draft' | 'published' | 'paused';
  moderation_status?: 'draft' | 'pending' | 'approved' | 'rejected';
  moderation_reason?: string | null;
  created_at: string;
  updated_at: string;
  seller_name?: string;
  seller_avatar?: string | null;
  seller_experience_rating?: number | string | null;
  seller_experience_review_count?: number | string | null;
  seller_tier?: string | null;
  service_rating?: number | string | null;
  service_review_count?: number | string | null;
};

export type PublicFreelancerService = Pick<
  FreelancerService,
  | 'id'
  | 'seller_id'
  | 'title'
  | 'description'
  | 'category'
  | 'price_amount'
  | 'currency'
  | 'delivery_days'
  | 'standard_price_amount'
  | 'standard_delivery_days'
  | 'standard_description'
  | 'premium_price_amount'
  | 'premium_delivery_days'
  | 'premium_description'
  | 'image_url'
  | 'media'
  | 'created_at'
  | 'updated_at'
  | 'status'
  | 'seller_name'
  | 'seller_avatar'
  | 'seller_experience_rating'
  | 'seller_experience_review_count'
  | 'seller_tier'
  | 'service_rating'
  | 'service_review_count'
>;

export function getServiceMedia(service: Pick<FreelancerService, 'image_url' | 'media'>) {
  const media = Array.isArray(service.media) ? service.media : [];
  if (service.image_url && !media.some(item => item.resource_type === 'image')) {
    return [{ url: service.image_url, resource_type: 'image' as const }, ...media];
  }
  return media;
}

export type ServiceOrderRequest = {
  id: string;
  service_id: string | null;
  buyer_id: string;
  seller_id: string;
  service_title: string;
  package_tier: ServicePackageTier;
  package_description: string;
  package_delivery_days: number | null;
  price_amount: number;
  currency: MarketplaceCurrency;
  quantity: number;
  requirements: string;
  status: MarketplaceOrderStatus;
  subtotal_amount?: number;
  platform_fee_amount?: number;
  seller_net_amount?: number;
  revisions_allowed?: number;
  revisions_used?: number;
  delivery_deadline?: string;
  payment_reference?: string | null;
  created_at: string;
  updated_at?: string;
  viewer_role: 'buyer' | 'seller';
};

export type MarketplaceOrderStatus =
  | 'awaiting_payment'
  | 'paid'
  | 'accepted'
  | 'in_progress'
  | 'delivered'
  | 'revision_requested'
  | 'completed'
  | 'cancelled'
  | 'disputed'
  | 'refunded';

export type MarketplacePayment = {
  id: string;
  order_id: string;
  status: 'pending' | 'initiating' | 'paid' | 'failed' | 'expired' | 'refunded';
  amount_kes: number;
  failure_reason: string | null;
  mpesa_receipt: string | null;
  created_at: string;
  paid_at: string | null;
};

export type MarketplaceEarningsSummary = {
  currency: MarketplaceCurrency;
  pending_balance: number;
  cleared_balance: number;
  reserved_balance: number;
  lifetime_sales: number;
  platform_fee_total: number;
  refund_deductions: number;
  lifetime_cleared: number;
  cleared_order_count: number;
};

export type MarketplaceEarningsLedgerEntry = {
  id: string;
  order_id: string;
  service_title: string;
  event_type: 'sale_pending' | 'pending_release' | 'dispute_hold' | 'cancellation_hold' | 'reserve_release' | 'sale_cleared' | 'refund_deduction';
  balance_bucket: 'pending' | 'cleared' | 'reserved';
  amount: number;
  currency: MarketplaceCurrency;
  gross_amount: number | null;
  platform_fee_amount: number | null;
  created_at: string;
};

export type MarketplaceEarningsStatementSummary = {
  currency: MarketplaceCurrency;
  opening_pending: number;
  opening_cleared: number;
  opening_reserved: number;
  period_pending_movement: number;
  period_cleared_movement: number;
  period_reserved_movement: number;
  closing_pending: number;
  closing_cleared: number;
  closing_reserved: number;
  period_gross_sales: number;
  period_platform_fees: number;
  period_refund_deductions: number;
};

export type MarketplaceEarningsReceipt = {
  order_id: string;
  service_title: string;
  currency: MarketplaceCurrency;
  order_status: MarketplaceOrderStatus;
  order_created_at: string;
  paid_at: string | null;
  completed_at: string | null;
  gross_amount: number;
  platform_fee_amount: number;
  seller_net_amount: number;
  refund_deductions: number;
  pending_balance: number;
  cleared_balance: number;
  reserved_balance: number;
};

export type MarketplaceDelivery = {
  id: string;
  order_id: string;
  seller_id: string;
  delivery_note: string;
  created_at: string;
  files?: MarketplaceDeliveryFile[];
};

export type MarketplaceDeliveryFile = {
  id: string;
  delivery_id: string;
  order_id: string;
  uploaded_by: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
  download_url?: string | null;
};

export type MarketplaceRevisionRequest = {
  id: string;
  order_id: string;
  buyer_id: string;
  note: string;
  status: 'requested' | 'fulfilled' | 'cancelled';
  created_at: string;
  resolved_at: string | null;
};

export type MarketplaceCancellationRequest = {
  id: string;
  order_id: string;
  requested_by: string;
  reason: string;
  status: 'requested' | 'accepted' | 'rejected' | 'expired' | 'cancelled';
  counterparty_response: 'accepted' | 'rejected' | null;
  responded_by: string | null;
  responded_at: string | null;
  created_at: string;
};

export type MarketplaceDispute = {
  id: string;
  order_id: string;
  opened_by: string;
  opened_against: string;
  reason: string;
  status: 'open' | 'under_review' | 'resolved' | 'rejected';
  resolution: string | null;
  resolved_at: string | null;
  created_at: string;
};

export type MarketplaceSellerProfile = {
  seller_id: string;
  public_slug: string;
  headline: string;
  hourly_rate_kes: number | null;
  biography: string;
  skills: string[];
  languages: unknown[];
  portfolio: unknown[];
  certifications: unknown[];
  work_experience: MarketplaceWorkExperience[];
  availability_status: 'available' | 'limited' | 'unavailable';
  timezone: string | null;
  response_time_minutes: number | null;
  completed_order_count: number;
  average_rating: number | null;
  cancellation_count: number;
  verified_identity: boolean;
  verified_skills: boolean;
  moderation_status: 'active' | 'warning' | 'suspended';
  seller_level: 'New Seller' | 'Rising Seller' | 'Top Rated' | 'Expert Seller';
  seller_level_override?: 'New Seller' | 'Rising Seller' | 'Top Rated' | 'Expert Seller' | null;
  updated_at: string;
};

export type MarketplaceWorkExperience = {
  title: string;
  company: string;
  location: string;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  description: string;
};

export type PublicMarketplaceSellerRecommendation = {
  id: string;
  recommender_name: string;
  recommender_title: string;
  company: string;
  relationship: string;
  recommendation_text: string;
  created_at: string;
};

export type MarketplaceSellerRecommendation = PublicMarketplaceSellerRecommendation & {
  status: 'pending' | 'published' | 'rejected';
};

export type MarketplaceAvailabilityWindow = {
  weekday: number;
  start_time: string;
  end_time: string;
};

export type MarketplaceSellerAvailability = {
  seller_id: string;
  availability_status: MarketplaceSellerProfile['availability_status'];
  timezone: string | null;
  weekly_schedule: MarketplaceAvailabilityWindow[];
  time_off_dates: string[];
};

export type MarketplaceReview = {
  id: string;
  order_id: string;
  service_id: string | null;
  buyer_id: string;
  seller_id: string;
  rating: number;
  review_body: string;
  status: 'published' | 'hidden';
  verified_order: boolean;
  created_at: string;
  updated_at: string;
  edited_until: string;
  reply?: MarketplaceReviewReply | null;
};

export type MarketplaceReviewReply = {
  id: string;
  review_id: string;
  seller_id: string;
  reply_body: string;
  created_at: string;
  updated_at: string;
};

export type MarketplaceReviewReport = {
  id: string;
  review_id: string;
  reporter_id: string;
  report_reason: string;
  report_status: 'open';
  reported_at: string;
  service_title: string;
  rating: number;
  review_body: string;
  review_status: 'published' | 'hidden';
};

export type MarketplaceAdminAuditEntry = {
  id: string;
  actor_id: string;
  action: string;
  target_type: string;
  target_id: string;
  previous_value: Record<string, unknown>;
  new_value: Record<string, unknown>;
  reason: string;
  created_at: string;
};

export type MarketplaceReviewModerationDecision = 'hide_review' | 'dismiss_report';

export type MarketplaceServiceModerationDecision = 'approve' | 'reject';

export type MarketplaceServiceModerationItem = {
  service_id: string;
  seller_id: string;
  seller_name: string;
  title: string;
  description: string;
  category: string;
  price_amount: number | string;
  currency: MarketplaceCurrency;
  delivery_days: number;
  standard_price_amount: number | string | null;
  standard_delivery_days: number | null;
  standard_description: string | null;
  premium_price_amount: number | string | null;
  premium_delivery_days: number | null;
  premium_description: string | null;
  image_url: string | null;
  media: ServiceMediaItem[];
  created_at: string;
  updated_at: string;
  moderation_reason: string | null;
};

export type MarketplaceServiceReport = {
  report_id: string;
  service_id: string;
  reporter_id: string;
  report_reason: string;
  reported_at: string;
  service_title: string;
  service_description: string;
  service_category: string;
  service_status: string;
  seller_id: string;
  seller_name: string;
};

export type MarketplaceAdminCategory = {
  category_id: string;
  category_name: string;
  is_active: boolean;
  service_count: number;
};

export type MarketplaceAdminSeller = {
  seller_id: string;
  seller_name: string;
  seller_email: string | null;
  verified_identity: boolean;
  verified_skills: boolean;
  moderation_status: 'active' | 'warning' | 'suspended';
  seller_level: 'New Seller' | 'Rising Seller' | 'Top Rated' | 'Expert Seller';
  seller_level_override: 'New Seller' | 'Rising Seller' | 'Top Rated' | 'Expert Seller' | null;
  completed_order_count: number;
  average_rating: number | null;
  cancellation_count: number;
  certifications: unknown[];
  updated_at: string;
};

export type MarketplaceAdminOrder = {
  order_id: string;
  buyer_id: string;
  buyer_name: string;
  seller_id: string;
  seller_name: string;
  service_title: string;
  order_status: MarketplaceOrderStatus;
  package_tier: ServicePackageTier;
  price_amount: number | string;
  quantity: number;
  subtotal_amount: number | string;
  currency: MarketplaceCurrency;
  payment_status: MarketplacePayment['status'] | null;
  payment_reference: string | null;
  created_at: string;
  paid_at: string | null;
};

export type MarketplaceAdminDispute = {
  dispute_id: string;
  order_id: string;
  dispute_status: MarketplaceDispute['status'];
  dispute_reason: string;
  resolution: string | null;
  opened_at: string;
  resolved_at: string | null;
  order_status: MarketplaceOrderStatus;
  buyer_name: string;
  seller_name: string;
  service_title: string;
  subtotal_amount: number | string;
  currency: MarketplaceCurrency;
  refunded_amount: number | string;
};

export type MarketplaceAdminDeliveryFile = {
  file_id: string;
  order_id: string;
  order_status: MarketplaceOrderStatus;
  service_title: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  uploaded_by: string;
  uploader_name: string;
  created_at: string;
  download_url: string;
};

export type MarketplaceAdminAnalytics = {
  window_days: number;
  services: { published: number; pending_approval: number; open_reports: number };
  sellers: { total: number; suspended: number; verified_identity: number };
  orders: {
    in_window: number;
    open_disputes: number;
    paid_subtotal_by_currency: Array<{ currency: MarketplaceCurrency; amount: number | string }>;
  };
  discovery: { views: number; impressions: number; saves: number; messages: number };
};

export type MarketplaceServiceRating = {
  average_rating: number | null;
  review_count: number;
  one_star: number;
  two_star: number;
  three_star: number;
  four_star: number;
  five_star: number;
};

export type MarketplaceOrderWorkspace = {
  deliveries: MarketplaceDelivery[];
  revisions: MarketplaceRevisionRequest[];
  review: MarketplaceReview | null;
};

export const MARKETPLACE_DELIVERY_FILE_BUCKET = 'marketplace-order-files';
export const MARKETPLACE_MAX_DELIVERY_FILES = 5;
export const MARKETPLACE_MAX_DELIVERY_FILE_BYTES = 50 * 1024 * 1024;
const MARKETPLACE_DELIVERY_FILE_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'text/plain',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

export function validateMarketplaceDeliveryFiles(files: File[]) {
  if (files.length > MARKETPLACE_MAX_DELIVERY_FILES) {
    throw new Error(`Attach no more than ${MARKETPLACE_MAX_DELIVERY_FILES} files.`);
  }
  for (const file of files) {
    if (!MARKETPLACE_DELIVERY_FILE_TYPES.has(file.type)) throw new Error(`${file.name} is not an allowed delivery file type.`);
    if (file.size <= 0 || file.size > MARKETPLACE_MAX_DELIVERY_FILE_BYTES) throw new Error(`${file.name} must be smaller than 50 MB.`);
  }
}

export type MarketplacePersonalAnalytics = {
  window_days: number;
  viewer_role: 'seller' | 'buyer';
  totals: {
    impressions: number;
    views: number;
    saves: number;
    messages: number;
    paid_orders: number;
    completed_orders: number;
    order_conversion_percent: number | null;
  };
  top_services: Array<{
    service_id: string;
    title: string;
    impressions: number;
    views: number;
    saves: number;
    messages: number;
    paid_orders: number;
    completed_orders: number;
  }>;
};

export type MarketplaceSubscriptionPeriod = 'week' | 'month';

export type MarketplaceSubscription = {
  id: string;
  service_title: string;
  package_tier: ServicePackageTier;
  period_unit: MarketplaceSubscriptionPeriod;
  price_amount: number;
  currency: MarketplaceCurrency;
  status: 'pending_payment' | 'active' | 'past_due' | 'cancel_at_period_end' | 'cancelled' | 'expired';
  current_period_start: string | null;
  current_period_end: string | null;
  next_renewal_at: string | null;
  grace_period_end: string | null;
  created_at: string;
};

export type MarketplaceSubscriptionOrder = {
  subscription_id: string;
  order_id: string | null;
  status: string;
};

export async function fetchMarketplaceOrderWorkspace(orderId: string): Promise<MarketplaceOrderWorkspace> {
  const client = requireSupabase();
  const [deliveriesResult, revisionsResult, filesResult, reviewResult] = await Promise.all([
    client.from('marketplace_order_deliveries').select('id,order_id,seller_id,delivery_note,created_at').eq('order_id', orderId).order('created_at', { ascending: false }),
    client.from('marketplace_revision_requests').select('id,order_id,buyer_id,note,status,created_at,resolved_at').eq('order_id', orderId).order('created_at', { ascending: false }),
    client.from('marketplace_delivery_files').select('id,delivery_id,order_id,uploaded_by,storage_path,file_name,mime_type,file_size,created_at').eq('order_id', orderId).order('created_at', { ascending: true }),
    client.from('marketplace_reviews').select('id,order_id,service_id,buyer_id,seller_id,rating,review_body,status,verified_order,created_at,updated_at,edited_until').eq('order_id', orderId).maybeSingle()
  ]);
  if (deliveriesResult.error) throw deliveriesResult.error;
  if (revisionsResult.error) throw revisionsResult.error;
  if (filesResult.error) throw filesResult.error;
  if (reviewResult.error) throw reviewResult.error;
  let review = (reviewResult.data || null) as MarketplaceReview | null;
  if (review) {
    const { data: reply, error: replyError } = await client
      .from('marketplace_review_replies')
      .select('id,review_id,seller_id,reply_body,created_at,updated_at')
      .eq('review_id', review.id)
      .maybeSingle();
    if (replyError) throw replyError;
    review = { ...review, reply: (reply || null) as MarketplaceReviewReply | null };
  }
  const files = (filesResult.data || []) as MarketplaceDeliveryFile[];
  await Promise.all(files.map(async file => {
    const { data } = await client.storage.from(MARKETPLACE_DELIVERY_FILE_BUCKET).createSignedUrl(file.storage_path, 3600);
    file.download_url = data?.signedUrl || null;
  }));
  const filesByDelivery = new Map<string, MarketplaceDeliveryFile[]>();
  files.forEach(file => filesByDelivery.set(file.delivery_id, [...(filesByDelivery.get(file.delivery_id) || []), file]));
  return {
    deliveries: ((deliveriesResult.data || []) as MarketplaceDelivery[]).map(delivery => ({ ...delivery, files: filesByDelivery.get(delivery.id) || [] })),
    revisions: (revisionsResult.data || []) as MarketplaceRevisionRequest[],
    review
  };
}

export async function requestMarketplaceCancellation(orderId: string, reason: string) {
  const { data, error } = await requireSupabase().rpc('request_marketplace_cancellation', {
    p_order_id: orderId,
    p_reason: reason.trim()
  }).single();
  if (error) throw error;
  return data as MarketplaceCancellationRequest;
}

export async function respondToMarketplaceCancellation(requestId: string, accept: boolean) {
  const { data, error } = await requireSupabase().rpc('respond_marketplace_cancellation', {
    p_request_id: requestId,
    p_accept: accept
  }).single();
  if (error) throw error;
  return data as MarketplaceCancellationRequest;
}

export async function openMarketplaceDispute(orderId: string, reason: string) {
  const { data, error } = await requireSupabase().rpc('open_marketplace_dispute', {
    p_order_id: orderId,
    p_reason: reason.trim()
  }).single();
  if (error) throw error;
  return data as MarketplaceDispute;
}

export async function upsertMarketplaceSellerProfile(input: {
  headline: string;
  biography: string;
  skills: string[];
  languages: unknown[];
  portfolio: unknown[];
  certifications: unknown[];
  availabilityStatus: 'available' | 'limited' | 'unavailable';
  timezone: string;
}) {
  const { data, error } = await requireSupabase().rpc('upsert_marketplace_seller_profile', {
    p_headline: input.headline.trim(),
    p_biography: input.biography.trim(),
    p_skills: input.skills,
    p_languages: input.languages,
    p_portfolio: input.portfolio,
    p_certifications: input.certifications,
    p_availability_status: input.availabilityStatus,
    p_timezone: input.timezone.trim() || null
  }).single();
  if (error) throw error;
  return data as MarketplaceSellerProfile;
}

export async function fetchMarketplaceSellerProfile(sellerId: string): Promise<MarketplaceSellerProfile | null> {
  const { data, error } = await requireSupabase().rpc('fetch_marketplace_seller_profile', {
    p_seller_id: sellerId
  }).maybeSingle();
  if (error) throw error;
  return (data || null) as MarketplaceSellerProfile | null;
}

export async function fetchMyMarketplaceSellerProfile(): Promise<MarketplaceSellerProfile | null> {
  return fetchMarketplaceSellerProfile(await getUserId());
}

export async function setMarketplaceSellerHourlyRate(hourlyRateKes: number | null) {
  const { data, error } = await requireSupabase().rpc('set_marketplace_seller_hourly_rate', {
    p_hourly_rate_kes: hourlyRateKes
  });
  if (error) throw error;
  return data as number | null;
}

export async function upsertMarketplaceSellerWorkExperience(experience: MarketplaceWorkExperience[]) {
  const { data, error } = await requireSupabase().rpc('upsert_marketplace_seller_work_experience', {
    p_work_experience: experience
  });
  if (error) throw error;
  return (data || []) as MarketplaceWorkExperience[];
}

export async function fetchMarketplaceSellerAvailability(sellerId: string): Promise<MarketplaceSellerAvailability | null> {
  const { data, error } = await requireSupabase().rpc('get_marketplace_seller_availability', {
    p_seller_id: sellerId
  });
  if (error) throw error;
  return (data || null) as MarketplaceSellerAvailability | null;
}

export async function fetchMyMarketplaceSellerAvailability(): Promise<MarketplaceSellerAvailability | null> {
  return fetchMarketplaceSellerAvailability(await getUserId());
}

export async function saveMarketplaceSellerAvailability(
  weeklySchedule: MarketplaceAvailabilityWindow[],
  timeOffDates: string[]
) {
  await getUserId();
  const { error } = await requireSupabase().rpc('save_marketplace_seller_availability', {
    p_weekly_schedule: weeklySchedule,
    p_time_off_dates: timeOffDates
  });
  if (error) throw error;
}
export async function fetchMarketplaceCancellationRequest(orderId: string): Promise<MarketplaceCancellationRequest | null> {
  const { data, error } = await requireSupabase()
    .from('marketplace_cancellation_requests')
    .select('id,order_id,requested_by,reason,status,counterparty_response,responded_by,responded_at,created_at')
    .eq('order_id', orderId)
    .eq('status', 'requested')
    .maybeSingle();
  if (error) throw error;
  return (data || null) as MarketplaceCancellationRequest | null;
}

export async function createMarketplaceReview(orderId: string, rating: number, reviewBody: string) {
  const { data, error } = await requireSupabase().rpc('create_marketplace_review', {
    p_order_id: orderId,
    p_rating: rating,
    p_review_body: reviewBody.trim()
  }).single();
  if (error) throw error;
  return data as MarketplaceReview;
}

export async function editMarketplaceReview(reviewId: string, rating: number, reviewBody: string) {
  const { data, error } = await requireSupabase().rpc('edit_marketplace_review', { p_review_id: reviewId, p_rating: rating, p_review_body: reviewBody.trim() }).single();
  if (error) throw error;
  return data as MarketplaceReview;
}

export async function replyToMarketplaceReview(reviewId: string, replyBody: string) {
  const { data, error } = await requireSupabase().rpc('reply_marketplace_review', { p_review_id: reviewId, p_reply_body: replyBody.trim() }).single();
  if (error) throw error;
  return data as MarketplaceReviewReply;
}

export async function reportMarketplaceReview(reviewId: string, reason: string) {
  const { error } = await requireSupabase().rpc('report_marketplace_review', { p_review_id: reviewId, p_reason: reason.trim() });
  if (error) throw error;
}

export async function reportMarketplaceService(serviceId: string, reason: string) {
  const { error } = await requireSupabase().rpc('report_marketplace_service', {
    p_service_id: serviceId,
    p_reason: reason.trim()
  });
  if (error) throw error;
}

export async function fetchMarketplaceReviewReports(limit = 50, offset = 0) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_marketplace_review_reports', {
    p_limit: Math.min(Math.max(Math.floor(limit), 1), 100),
    p_offset: Math.max(Math.floor(offset), 0)
  });
  if (error) throw error;
  return (data || []) as MarketplaceReviewReport[];
}

export async function moderateMarketplaceReviewReport(
  reportId: string,
  decision: MarketplaceReviewModerationDecision,
  reason: string
) {
  await getUserId();
  const { error } = await requireSupabase().rpc('admin_moderate_marketplace_review_report', {
    p_report_id: reportId,
    p_decision: decision,
    p_reason: reason.trim()
  });
  if (error) throw error;
}

export async function fetchMarketplaceServiceModerationQueue(limit = 50, offset = 0) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_marketplace_service_approval_queue', {
    p_limit: Math.min(Math.max(Math.floor(limit), 1), 100),
    p_offset: Math.max(Math.floor(offset), 0)
  });
  if (error) throw error;
  return (data || []) as MarketplaceServiceModerationItem[];
}

export async function moderateMarketplaceService(
  serviceId: string,
  decision: MarketplaceServiceModerationDecision,
  reason: string
) {
  await getUserId();
  const { error } = await requireSupabase().rpc('admin_moderate_marketplace_service', {
    p_service_id: serviceId,
    p_decision: decision,
    p_reason: reason.trim()
  });
  if (error) throw error;
}

export async function fetchMarketplaceAdminAuditLog(limit = 50) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('get_marketplace_admin_audit_log', {
    p_limit: Math.min(Math.max(Math.floor(limit), 1), 100)
  });
  if (error) throw error;
  return (data || []) as MarketplaceAdminAuditEntry[];
}

export async function fetchMarketplaceServiceReports(limit = 50, offset = 0) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_marketplace_service_reports', {
    p_limit: Math.min(Math.max(Math.floor(limit), 1), 100),
    p_offset: Math.max(Math.floor(offset), 0)
  });
  if (error) throw error;
  return (data || []) as MarketplaceServiceReport[];
}

export async function moderateMarketplaceServiceReport(reportId: string, decision: 'hide_service' | 'dismiss_report', reason: string) {
  await getUserId();
  const { error } = await requireSupabase().rpc('admin_moderate_marketplace_service_report', {
    p_report_id: reportId,
    p_decision: decision,
    p_reason: reason.trim()
  });
  if (error) throw error;
}

export async function fetchPublicMarketplaceCategories() {
  const { data, error } = await requireSupabase().rpc('list_public_marketplace_categories');
  if (error) throw error;
  return ((data || []) as Array<{ category_name: string }>).map(row => row.category_name);
}

export type MarketplaceBuyerBrief = {
  id: string;
  buyer_id: string;
  title: string;
  description: string;
  category: string;
  budget_min: number;
  budget_max: number;
  status: 'open' | 'awarded' | 'closed';
  closes_at: string;
  created_at: string;
  proposal_count: number;
  my_proposal_id: string | null;
  my_proposal_status: 'submitted' | 'accepted' | 'rejected' | null;
  my_conversation_id: string | null;
};

export type MarketplaceBriefProposal = {
  id: string;
  brief_id: string;
  seller_id: string;
  seller_name: string;
  proposal_text: string;
  price_amount: number;
  delivery_days: number;
  status: 'submitted' | 'accepted' | 'rejected';
  conversation_id: string;
  order_id: string | null;
  created_at: string;
};

export async function fetchMarketplaceBuyerBriefs(mine: boolean): Promise<MarketplaceBuyerBrief[]> {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_marketplace_buyer_briefs', {
    p_mine: mine
  });
  if (error) throw error;
  return (data || []) as MarketplaceBuyerBrief[];
}

export async function fetchMarketplaceBriefProposals(briefId: string): Promise<MarketplaceBriefProposal[]> {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_marketplace_brief_proposals', {
    p_brief_id: briefId
  });
  if (error) throw error;
  return (data || []) as MarketplaceBriefProposal[];
}

export async function createMarketplaceBuyerBrief(input: {
  title: string;
  description: string;
  category: string;
  budgetMin: number;
  budgetMax: number;
}) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('create_marketplace_buyer_brief', {
    p_title: input.title.trim(),
    p_description: input.description.trim(),
    p_category: input.category,
    p_budget_min: input.budgetMin,
    p_budget_max: input.budgetMax
  });
  if (error) throw error;
  return data as string;
}

export async function submitMarketplaceBriefProposal(input: {
  briefId: string;
  proposalText: string;
  priceAmount: number;
  deliveryDays: number;
}): Promise<MarketplaceBriefProposal> {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('submit_marketplace_brief_proposal', {
    p_brief_id: input.briefId,
    p_proposal_text: input.proposalText.trim(),
    p_price_amount: input.priceAmount,
    p_delivery_days: input.deliveryDays
  });
  if (error) throw error;
  return data as MarketplaceBriefProposal;
}

export async function respondToMarketplaceBriefProposal(
  proposalId: string,
  action: 'accept' | 'reject'
): Promise<MarketplaceBriefProposal> {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('respond_to_marketplace_brief_proposal', {
    p_proposal_id: proposalId,
    p_action: action
  });
  if (error) throw error;
  return data as MarketplaceBriefProposal;
}

export async function closeMarketplaceBuyerBrief(briefId: string) {
  await getUserId();
  const { error } = await requireSupabase().rpc('close_marketplace_buyer_brief', {
    p_brief_id: briefId
  });
  if (error) throw error;
}

export async function fetchMarketplaceAdminCategories() {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_admin_marketplace_categories');
  if (error) throw error;
  return (data || []) as MarketplaceAdminCategory[];
}

export async function saveMarketplaceAdminCategory(input: {
  categoryId: string | null;
  name: string;
  isActive: boolean;
  reason: string;
}) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('admin_upsert_marketplace_category', {
    p_category_id: input.categoryId,
    p_name: input.name.trim(),
    p_is_active: input.isActive,
    p_reason: input.reason.trim()
  });
  if (error) throw error;
  return data as string;
}

export async function fetchMarketplaceAdminSellers(search = '', limit = 50, offset = 0) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_admin_marketplace_sellers', {
    p_search: search.trim() || null,
    p_limit: Math.min(Math.max(Math.floor(limit), 1), 100),
    p_offset: Math.max(Math.floor(offset), 0)
  });
  if (error) throw error;
  return (data || []) as MarketplaceAdminSeller[];
}

export async function updateMarketplaceAdminSeller(input: {
  sellerId: string;
  verifiedIdentity: boolean;
  verifiedSkills: boolean;
  moderationStatus: MarketplaceAdminSeller['moderation_status'];
  sellerLevelOverride: MarketplaceAdminSeller['seller_level_override'];
  reason: string;
}) {
  await getUserId();
  const { error } = await requireSupabase().rpc('admin_update_marketplace_seller', {
    p_seller_id: input.sellerId,
    p_verified_identity: input.verifiedIdentity,
    p_verified_skills: input.verifiedSkills,
    p_moderation_status: input.moderationStatus,
    p_seller_level_override: input.sellerLevelOverride,
    p_reason: input.reason.trim()
  });
  if (error) throw error;
}

export async function fetchMarketplaceAdminOrders(input: {
  search?: string;
  orderStatus?: MarketplaceOrderStatus | '';
  paymentStatus?: MarketplacePayment['status'] | '';
  limit?: number;
  offset?: number;
} = {}) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_marketplace_admin_orders', {
    p_search: input.search?.trim() || null,
    p_order_status: input.orderStatus || null,
    p_payment_status: input.paymentStatus || null,
    p_limit: Math.min(Math.max(Math.floor(input.limit ?? 50), 1), 100),
    p_offset: Math.max(Math.floor(input.offset ?? 0), 0)
  });
  if (error) throw error;
  return (data || []) as MarketplaceAdminOrder[];
}

export async function fetchMarketplaceAdminDisputes(limit = 50, offset = 0) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_marketplace_admin_disputes', {
    p_limit: Math.min(Math.max(Math.floor(limit), 1), 100),
    p_offset: Math.max(Math.floor(offset), 0)
  });
  if (error) throw error;
  return (data || []) as MarketplaceAdminDispute[];
}

export async function resolveMarketplaceAdminDispute(disputeId: string, resolution: string, refundAmount: number | null) {
  await getUserId();
  const { error } = await requireSupabase().rpc('admin_resolve_marketplace_dispute', {
    p_dispute_id: disputeId,
    p_resolution: resolution.trim(),
    p_refund_amount: refundAmount
  });
  if (error) throw error;
}

export async function fetchMarketplaceAdminDeliveryFiles(limit = 50, offset = 0) {
  await getUserId();
  const client = requireSupabase();
  const { data, error } = await client.rpc('list_marketplace_admin_delivery_files', {
    p_limit: Math.min(Math.max(Math.floor(limit), 1), 100),
    p_offset: Math.max(Math.floor(offset), 0)
  });
  if (error) throw error;
  return Promise.all(((data || []) as Omit<MarketplaceAdminDeliveryFile, 'download_url'>[]).map(async file => {
    const { data: signedFile, error: signedUrlError } = await client.storage
      .from(MARKETPLACE_DELIVERY_FILE_BUCKET)
      .createSignedUrl(file.storage_path, 3600);
    if (signedUrlError) throw signedUrlError;
    return { ...file, download_url: signedFile.signedUrl };
  }));
}

export async function hideMarketplaceAdminDeliveryFile(fileId: string, reason: string) {
  await getUserId();
  const { error } = await requireSupabase().rpc('admin_hide_marketplace_delivery_file', {
    p_file_id: fileId,
    p_reason: reason.trim()
  });
  if (error) throw error;
}

export async function fetchMarketplaceAdminAnalytics(days = 30) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('get_marketplace_admin_analytics', {
    p_days: Math.min(Math.max(Math.floor(days), 1), 365)
  });
  if (error) throw error;
  return data as MarketplaceAdminAnalytics;
}

export async function fetchMarketplacePersonalAnalytics(viewerRole: 'seller' | 'buyer', days = 30) {
  if (![7, 30, 90].includes(days)) {
    throw new Error('Choose a 7, 30, or 90 day analytics window.');
  }
  await getUserId();
  const { data, error } = await requireSupabase().rpc('get_marketplace_my_analytics', {
    p_days: days,
    p_viewer_role: viewerRole
  });
  if (error) throw error;
  return data as MarketplacePersonalAnalytics;
}

export async function fetchMarketplaceServiceRating(serviceId: string): Promise<MarketplaceServiceRating> {
  const { data, error } = await requireSupabase().rpc('list_public_marketplace_service_rating', { p_service_id: serviceId }).single();
  if (error) throw error;
  const row = data as Partial<MarketplaceServiceRating> | null;
  return {
    average_rating: row?.average_rating == null ? null : Number(row.average_rating),
    review_count: Number(row?.review_count || 0),
    one_star: Number(row?.one_star || 0),
    two_star: Number(row?.two_star || 0),
    three_star: Number(row?.three_star || 0),
    four_star: Number(row?.four_star || 0),
    five_star: Number(row?.five_star || 0)
  };
}

export type PublicMarketplaceSellerProfile = {
  seller_id: string;
  public_slug: string;
  seller_name: string;
  seller_avatar: string | null;
  headline: string;
  hourly_rate_kes: number | null;
  biography: string;
  skills: string[];
  languages: Array<{ language?: string; proficiency?: string }>;
  portfolio: Array<{ title?: string; url?: string; description?: string }>;
  certifications: Array<{ name?: string; issuer?: string; url?: string }>;
  work_experience: MarketplaceWorkExperience[];
  availability_status: MarketplaceSellerProfile['availability_status'];
  timezone: string | null;
  response_time_minutes: number | null;
  completed_order_count: number;
  seller_level: MarketplaceSellerProfile['seller_level'];
  verified_identity: boolean;
  verified_skills: boolean;
  country: string | null;
  experience_rating: number | string | null;
  experience_review_count: number | string | null;
  seller_tier: string | null;
};

export type PublicMarketplaceSellerRating = MarketplaceServiceRating;

export type PublicMarketplaceSellerReview = {
  id: string;
  rating: number;
  review_body: string;
  created_at: string;
  reviewer_name: string;
  reviewer_country: string | null;
  service_id: string | null;
  service_title: string | null;
  reply_body: string | null;
  reply_created_at: string | null;
};

export async function fetchPublicMarketplaceSellerRecommendations(sellerId: string): Promise<PublicMarketplaceSellerRecommendation[]> {
  const { data, error } = await requireSupabase().rpc('list_public_marketplace_seller_recommendations', {
    p_seller_id: sellerId
  });
  if (error) throw error;
  return (data || []) as PublicMarketplaceSellerRecommendation[];
}

export async function fetchMyReceivedMarketplaceSellerRecommendations(): Promise<MarketplaceSellerRecommendation[]> {
  const { data, error } = await requireSupabase().rpc('list_my_received_marketplace_seller_recommendations');
  if (error) throw error;
  return (data || []) as MarketplaceSellerRecommendation[];
}

export async function submitMarketplaceSellerRecommendation(input: {
  sellerId: string;
  recommenderTitle: string;
  company: string;
  relationship: string;
  recommendationText: string;
}) {
  const { data, error } = await requireSupabase().rpc('submit_marketplace_seller_recommendation', {
    p_seller_id: input.sellerId,
    p_recommender_title: input.recommenderTitle.trim(),
    p_company: input.company.trim(),
    p_relationship: input.relationship.trim(),
    p_recommendation_text: input.recommendationText.trim()
  });
  if (error) throw error;
  return data as string;
}

export async function reviewMarketplaceSellerRecommendation(recommendationId: string, decision: 'published' | 'rejected') {
  const { data, error } = await requireSupabase().rpc('review_marketplace_seller_recommendation', {
    p_recommendation_id: recommendationId,
    p_decision: decision
  });
  if (error) throw error;
  return data as MarketplaceSellerRecommendation['status'];
}

export async function getCurrentMarketplaceUserId(): Promise<string | null> {
  const { data, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  return data.user?.id ?? null;
}

export type PublicSellerReviewSort = 'newest' | 'highest' | 'lowest';

export async function fetchPublicMarketplaceSellerProfile(target: { slug?: string; sellerId?: string }) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_public_marketplace_seller_profile', {
    p_slug: target.slug ?? null,
    p_seller_id: target.sellerId ?? null
  });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as PublicMarketplaceSellerProfile | undefined;
  if (!row) return null;
  const { data: hourlyRate, error: hourlyRateError } = await client.rpc('get_public_marketplace_seller_hourly_rate', {
    p_seller_id: row.seller_id
  });
  if (hourlyRateError) throw hourlyRateError;
  return {
    ...row,
    hourly_rate_kes: hourlyRate == null ? null : Number(hourlyRate),
    skills: row.skills || [],
    languages: Array.isArray(row.languages) ? row.languages : [],
    portfolio: Array.isArray(row.portfolio) ? row.portfolio : [],
    certifications: Array.isArray(row.certifications) ? row.certifications : [],
    work_experience: Array.isArray(row.work_experience) ? row.work_experience : []
  } as PublicMarketplaceSellerProfile;
}

export async function fetchPublicMarketplaceSellerServices(sellerId: string) {
  const { data, error } = await requireSupabase().rpc('list_public_marketplace_seller_services', { p_seller_id: sellerId });
  if (error) throw error;
  return (data || []) as FreelancerService[];
}

export async function fetchPublicMarketplaceSellerRating(sellerId: string): Promise<PublicMarketplaceSellerRating> {
  const { data, error } = await requireSupabase().rpc('get_public_marketplace_seller_rating', { p_seller_id: sellerId }).single();
  if (error) throw error;
  const row = data as Partial<PublicMarketplaceSellerRating> | null;
  return {
    average_rating: row?.average_rating == null ? null : Number(row.average_rating),
    review_count: Number(row?.review_count || 0),
    one_star: Number(row?.one_star || 0),
    two_star: Number(row?.two_star || 0),
    three_star: Number(row?.three_star || 0),
    four_star: Number(row?.four_star || 0),
    five_star: Number(row?.five_star || 0)
  };
}

export async function fetchPublicMarketplaceSellerReviews(
  sellerId: string,
  options: { search?: string; sort?: PublicSellerReviewSort; limit?: number; offset?: number } = {}
) {
  const { data, error } = await requireSupabase().rpc('list_public_marketplace_seller_reviews', {
    p_seller_id: sellerId,
    p_search: options.search?.trim() || null,
    p_sort: options.sort ?? 'newest',
    p_limit: options.limit ?? 5,
    p_offset: options.offset ?? 0
  });
  if (error) throw error;
  const rows = (data || []) as Array<PublicMarketplaceSellerReview & { total_count: number | string }>;
  return {
    reviews: rows.map(({ total_count: _totalCount, ...review }) => review as PublicMarketplaceSellerReview),
    totalCount: Number(rows[0]?.total_count || 0)
  };
}

export async function fetchMarketplaceServiceReviews(serviceId: string) {
  const { data, error } = await requireSupabase()
    .from('marketplace_reviews')
    .select('id,order_id,service_id,buyer_id,seller_id,rating,review_body,status,verified_order,created_at,updated_at,edited_until')
    .eq('service_id', serviceId)
    .eq('status', 'published')
    .order('created_at', { ascending: false });
  if (error) throw error;
  const reviews = (data || []) as MarketplaceReview[];
  if (reviews.length === 0) return reviews;
  const { data: replies, error: repliesError } = await requireSupabase()
    .from('marketplace_review_replies')
    .select('id,review_id,seller_id,reply_body,created_at,updated_at')
    .in('review_id', reviews.map(review => review.id));
  if (repliesError) throw repliesError;
  const replyByReview = new Map((replies || []).map(reply => [reply.review_id, reply as MarketplaceReviewReply]));
  return reviews.map(review => ({ ...review, reply: replyByReview.get(review.id) || null }));
}

export async function createMarketplaceDelivery(orderId: string, deliveryNote: string) {
  const { data, error } = await requireSupabase()
    .rpc('create_marketplace_delivery', { p_order_id: orderId, p_delivery_note: deliveryNote.trim() })
    .single();
  if (error) throw error;
  return data as MarketplaceDelivery;
}

export async function uploadMarketplaceDeliveryFiles(orderId: string, deliveryId: string, files: File[]) {
  validateMarketplaceDeliveryFiles(files);
  if (files.length === 0) return [] as MarketplaceDeliveryFile[];
  const client = requireSupabase();
  const userId = await getUserId();
  const uploadedPaths: string[] = [];
  try {
    const metadata: Omit<MarketplaceDeliveryFile, 'id' | 'created_at' | 'download_url'>[] = [];
    for (const file of files) {
      const safeName = file.name.replace(/[\\/\u0000-\u001f]/g, '_').trim().slice(0, 180) || 'delivery-file';
      const path = `${orderId}/${userId}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await client.storage.from(MARKETPLACE_DELIVERY_FILE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      uploadedPaths.push(path);
      metadata.push({ delivery_id: deliveryId, order_id: orderId, uploaded_by: userId, storage_path: path, file_name: file.name.slice(0, 255), mime_type: file.type, file_size: file.size });
    }
    const { data, error } = await client.from('marketplace_delivery_files').insert(metadata).select('id,delivery_id,order_id,uploaded_by,storage_path,file_name,mime_type,file_size,created_at');
    if (error) throw error;
    return (data || []) as MarketplaceDeliveryFile[];
  } catch (error) {
    if (uploadedPaths.length > 0) await client.storage.from(MARKETPLACE_DELIVERY_FILE_BUCKET).remove(uploadedPaths);
    throw error;
  }
}

export async function submitMarketplaceDelivery(orderId: string, deliveryNote: string, files: File[]) {
  validateMarketplaceDeliveryFiles(files);
  const delivery = await createMarketplaceDelivery(orderId, deliveryNote);
  await uploadMarketplaceDeliveryFiles(orderId, delivery.id, files);
  return delivery;
}

export async function requestMarketplaceRevision(orderId: string, note: string) {
  const { data, error } = await requireSupabase()
    .rpc('request_marketplace_revision', { p_order_id: orderId, p_note: note.trim() })
    .single();
  if (error) throw error;
  return data as MarketplaceRevisionRequest;
}

export async function acceptMarketplaceDelivery(orderId: string) {
  const { data, error } = await requireSupabase()
    .rpc('accept_marketplace_delivery', { p_order_id: orderId })
    .single();
  if (error) throw error;
  return data as ServiceOrderRequest;
}

export type FreelancerServiceConversation = {
  id: string;
  service_id: string | null;
  service_title: string;
  buyer_id: string;
  seller_id: string;
  viewer_role: 'buyer' | 'seller';
  other_user_id: string;
  other_name: string;
  other_avatar: string | null;
  last_message_body: string;
  last_message_at: string;
  unread_count: number;
};

export type MarketplaceCustomOfferStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'changes_requested' | 'expired' | 'cancelled' | 'converted_to_order';
export type MarketplaceCustomOffer = {
  id: string;
  conversation_id: string;
  service_id: string | null;
  buyer_id: string;
  seller_id: string;
  title: string;
  scope: string;
  price_amount: number;
  currency: MarketplaceCurrency;
  delivery_days: number;
  revisions_allowed: number;
  status: MarketplaceCustomOfferStatus;
  expires_at: string;
  accepted_at: string | null;
  converted_order_id: string | null;
  created_at: string;
  updated_at: string;
};

export async function fetchMarketplaceCustomOffers(conversationId: string) {
  const { data, error } = await requireSupabase()
    .from('marketplace_custom_offers')
    .select('id,conversation_id,service_id,buyer_id,seller_id,title,scope,price_amount,currency,delivery_days,revisions_allowed,status,expires_at,accepted_at,converted_order_id,created_at,updated_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as MarketplaceCustomOffer[];
}

export async function createMarketplaceCustomOffer(input: {
  conversationId: string;
  title: string;
  scope: string;
  priceAmount: number;
  currency: MarketplaceCurrency;
  deliveryDays: number;
  revisionsAllowed: number;
  expiresAt: string;
}) {
  const { data, error } = await requireSupabase().rpc('create_marketplace_custom_offer', {
    p_conversation_id: input.conversationId,
    p_title: input.title.trim(),
    p_scope: input.scope.trim(),
    p_price_amount: input.priceAmount,
    p_currency: input.currency,
    p_delivery_days: input.deliveryDays,
    p_revisions_allowed: input.revisionsAllowed,
    p_expires_at: input.expiresAt
  }).single();
  if (error) throw error;
  return data as MarketplaceCustomOffer;
}

export async function respondToMarketplaceCustomOffer(offerId: string, action: 'accept' | 'reject' | 'request_changes') {
  const { data, error } = await requireSupabase().rpc('respond_to_marketplace_custom_offer', { p_offer_id: offerId, p_action: action }).single();
  if (error) throw error;
  return data as MarketplaceCustomOffer;
}

export type MarketplaceContractType = 'milestone' | 'hourly';
export type MarketplaceContractMilestone = {
  id: string;
  contract_id: string;
  position: number;
  title: string;
  description: string;
  amount_kes: number;
  delivery_days: number;
  status: 'pending' | 'awaiting_payment' | 'paid' | 'completed';
  order_id: string | null;
};
export type MarketplaceContractTimeEntry = {
  id: string;
  contract_id: string;
  seller_id: string;
  hours: number;
  description: string;
  amount_kes: number;
  status: 'submitted' | 'rejected' | 'approved' | 'invoiced' | 'paid' | 'completed';
  order_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};
export type MarketplaceContract = {
  id: string;
  conversation_id: string;
  service_id: string | null;
  buyer_id: string;
  seller_id: string;
  title: string;
  scope: string;
  contract_type: MarketplaceContractType;
  currency: 'KES';
  hourly_rate_kes: number | null;
  status: 'sent' | 'active' | 'rejected' | 'expired' | 'completed' | 'cancelled';
  expires_at: string;
  accepted_at: string | null;
  completed_at: string | null;
  created_at: string;
  milestones: MarketplaceContractMilestone[];
  time_entries: MarketplaceContractTimeEntry[];
};

export async function fetchMarketplaceContracts(conversationId: string): Promise<MarketplaceContract[]> {
  await getUserId();
  const { data, error } = await requireSupabase()
    .from('marketplace_contracts')
    .select('id,conversation_id,service_id,buyer_id,seller_id,title,scope,contract_type,currency,hourly_rate_kes,status,expires_at,accepted_at,completed_at,created_at,milestones:marketplace_contract_milestones(id,contract_id,position,title,description,amount_kes,delivery_days,status,order_id),time_entries:marketplace_contract_time_entries(id,contract_id,seller_id,hours,description,amount_kes,status,order_id,reviewed_by,reviewed_at,created_at)')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as MarketplaceContract[];
}

export async function createMarketplaceContract(input: {
  conversationId: string;
  title: string;
  scope: string;
  contractType: MarketplaceContractType;
  hourlyRateKes?: number;
  milestones?: Array<Pick<MarketplaceContractMilestone, 'title' | 'description' | 'amount_kes' | 'delivery_days'>>;
  expiresAt: string;
}) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('create_marketplace_contract', {
    p_conversation_id: input.conversationId,
    p_title: input.title.trim(),
    p_scope: input.scope.trim(),
    p_contract_type: input.contractType,
    p_hourly_rate_kes: input.contractType === 'hourly' ? input.hourlyRateKes : null,
    p_milestones: input.contractType === 'milestone'
      ? (input.milestones || []).map(milestone => ({
        title: milestone.title.trim(),
        description: milestone.description.trim(),
        amount_kes: milestone.amount_kes,
        delivery_days: milestone.delivery_days
      }))
      : [],
    p_expires_at: input.expiresAt
  });
  if (error) throw error;
  if (typeof data !== 'string' || !data) throw new Error('The contract proposal could not be created.');
  return data;
}

export async function respondToMarketplaceContract(contractId: string, action: 'accept' | 'reject') {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('respond_to_marketplace_contract', {
    p_contract_id: contractId,
    p_action: action
  });
  if (error) throw error;
  if (data !== 'active' && data !== 'rejected' && data !== 'expired') {
    throw new Error('The contract response could not be saved.');
  }
  return data;
}

export async function cancelMarketplaceContract(contractId: string) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('cancel_marketplace_contract', {
    p_contract_id: contractId
  });
  if (error) throw error;
  if (data !== 'cancelled' && data !== 'completed' && data !== 'rejected' && data !== 'expired') {
    throw new Error('The contract could not be cancelled.');
  }
  return data;
}

export async function createMarketplaceContractMilestoneOrder(contractId: string, milestoneId: string) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('create_marketplace_contract_milestone_order', {
    p_contract_id: contractId,
    p_milestone_id: milestoneId
  });
  if (error) throw error;
  if (typeof data !== 'string' || !data) throw new Error('The milestone order could not be created.');
  return data;
}

export async function submitMarketplaceContractTimeEntry(contractId: string, hours: number, description: string) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('submit_marketplace_contract_time_entry', {
    p_contract_id: contractId,
    p_hours: hours,
    p_description: description.trim()
  });
  if (error) throw error;
  if (typeof data !== 'string' || !data) throw new Error('The time entry could not be submitted.');
  return data;
}

export async function reviewMarketplaceContractTimeEntry(
  entryId: string,
  action: 'approve' | 'invoice' | 'reject'
): Promise<{ time_entry_id: string; order_id: string | null; status: string }> {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('review_marketplace_contract_time_entry', {
    p_entry_id: entryId,
    p_action: action
  });
  if (error) throw error;
  if (!data || typeof data !== 'object'
    || typeof data.time_entry_id !== 'string'
    || (data.order_id !== null && typeof data.order_id !== 'string')
    || typeof data.status !== 'string') {
    throw new Error('The time entry response could not be saved.');
  }
  return data as { time_entry_id: string; order_id: string | null; status: string };
}

export async function completeMarketplaceHourlyContract(contractId: string) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('complete_marketplace_hourly_contract', {
    p_contract_id: contractId
  });
  if (error) throw error;
  if (data !== 'completed') throw new Error('The hourly contract could not be completed.');
}

type PublicFreelancerExperience = {
  seller_id: string;
  experience_rating: number | string | null;
  experience_review_count: number | string | null;
  tier: string | null;
};

export type FreelancerServiceMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  created_at: string;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_mime_type: string | null;
  attachment_size: number | null;
  attachment_url?: string | null;
  attachment_error?: string | null;
};

export type FreelancerServiceDraft = Pick<
  FreelancerService,
  | 'title'
  | 'description'
  | 'category'
  | 'price_amount'
  | 'currency'
  | 'delivery_days'
  | 'image_url'
  | 'status'
  | 'standard_price_amount'
  | 'standard_delivery_days'
  | 'standard_description'
  | 'premium_price_amount'
  | 'premium_delivery_days'
  | 'premium_description'
  | 'weekly_subscription_enabled'
  | 'monthly_subscription_enabled'
> & {
  media: ServiceMediaItem[];
  weekly_subscription_enabled: boolean;
  monthly_subscription_enabled: boolean;
};

export function getServicePackages(service: Pick<FreelancerService,
  | 'description'
  | 'price_amount'
  | 'currency'
  | 'delivery_days'
  | 'standard_price_amount'
  | 'standard_delivery_days'
  | 'standard_description'
  | 'premium_price_amount'
  | 'premium_delivery_days'
  | 'premium_description'
>) {
  const packages: ServicePackage[] = [{
    tier: 'basic',
    title: 'Basic',
    description: service.description,
    price_amount: service.price_amount,
    currency: service.currency,
    delivery_days: service.delivery_days
  }];

  if (service.standard_price_amount != null && service.standard_delivery_days != null && service.standard_description) {
    packages.push({
      tier: 'standard',
      title: 'Standard',
      description: service.standard_description,
      price_amount: service.standard_price_amount,
      currency: service.currency,
      delivery_days: service.standard_delivery_days
    });
  }

  if (service.premium_price_amount != null && service.premium_delivery_days != null && service.premium_description) {
    packages.push({
      tier: 'premium',
      title: 'Premium',
      description: service.premium_description,
      price_amount: service.premium_price_amount,
      currency: service.currency,
      delivery_days: service.premium_delivery_days
    });
  }

  return packages;
}

export function getServicePackage(
  service: Parameters<typeof getServicePackages>[0],
  tier: ServicePackageTier
) {
  return getServicePackages(service).find(servicePackage => servicePackage.tier === tier);
}

const requireSupabase = () => {
  if (!supabase) throw new Error('Marketplace data is unavailable because Supabase is not configured.');
  return supabase;
};

const MESSAGE_MEDIA_BUCKET = 'freelancer-message-media';
const MESSAGE_MEDIA_MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MESSAGE_MEDIA_MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MESSAGE_MEDIA_URL_TTL_SECONDS = 60 * 60;
const MESSAGE_MEDIA_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm'
};

export function getFreelancerMessageAttachmentError(file: File) {
  if (!MESSAGE_MEDIA_EXTENSIONS[file.type]) {
    return 'Choose a JPG, PNG, WEBP, GIF, MP4, or WEBM file.';
  }
  if (file.size < 1) return 'The selected file is empty.';
  const maxBytes = file.type.startsWith('image/')
    ? MESSAGE_MEDIA_MAX_IMAGE_BYTES
    : MESSAGE_MEDIA_MAX_VIDEO_BYTES;
  if (file.size > maxBytes) {
    return file.type.startsWith('image/')
      ? 'Images must be 10 MB or smaller.'
      : 'Videos must be 50 MB or smaller.';
  }
  return null;
}

export async function signFreelancerServiceMessageAttachments(messages: FreelancerServiceMessage[]) {
  const paths = [...new Set(messages
    .map(message => message.attachment_path)
    .filter((path): path is string => Boolean(path)))];
  if (paths.length === 0) {
    return messages.map(message => ({ ...message, attachment_url: null, attachment_error: null }));
  }

  const { data, error } = await requireSupabase()
    .storage
    .from(MESSAGE_MEDIA_BUCKET)
    .createSignedUrls(paths, MESSAGE_MEDIA_URL_TTL_SECONDS);

  if (error) {
    return messages.map(message => ({
      ...message,
      attachment_url: null,
      attachment_error: message.attachment_path ? error.message : null
    }));
  }

  const signedByPath = new Map((data || []).map(result => [
    result.path,
    { url: result.signedUrl, error: result.error }
  ]));

  return messages.map(message => {
    if (!message.attachment_path) return { ...message, attachment_url: null, attachment_error: null };
    const signed = signedByPath.get(message.attachment_path);
    if (!signed?.url) {
      return {
        ...message,
        attachment_url: null,
        attachment_error: signed?.error || 'This attachment is currently unavailable.'
      };
    }
    return { ...message, attachment_url: signed.url, attachment_error: null };
  });
}

function getDisplayValue(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

const getUserId = async () => {
  const client = requireSupabase();
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Sign in to use the freelancer marketplace.');
  return data.user.id;
};

export async function fetchPublicFreelancerServices() {
  const { data, error } = await requireSupabase().rpc('list_public_freelancer_services');
  if (error) throw error;
  return (data || []) as PublicFreelancerService[];
}

export type MarketplaceSearchOptions = {
  search?: string;
  category?: string;
  categories?: string[];
  searchCategoryAliases?: string[];
  currency?: string;
  sellerName?: string;
  country?: string;
  maxPrice?: number;
  maxDeliveryDays?: number;
  minRating?: number;
  sellerLevel?: 'New Seller' | 'Rising Seller' | 'Top Rated' | 'Expert Seller';
  availability?: 'available' | 'limited' | 'unavailable';
  timezone?: string;
  page?: number;
  pageSize?: number;
  serviceId?: string;
  savedOnly?: boolean;
  sort?: 'relevance' | 'newest' | 'price_low' | 'price_high' | 'delivery' | 'rating';
};

export async function searchPublicFreelancerServices(options: MarketplaceSearchOptions = {}) {
  const { data, error } = await requireSupabase().rpc('search_public_freelancer_services', {
    p_search: options.search?.trim() || null,
    p_category: options.category && options.category !== 'all' ? options.category : null,
    p_currency: options.currency && options.currency !== 'all' ? options.currency : null,
    p_seller_name: options.sellerName?.trim() || null,
    p_country: options.country?.trim() || null,
    p_max_price: options.maxPrice ?? null,
    p_max_delivery_days: options.maxDeliveryDays ?? null,
    p_min_rating: options.minRating ?? null,
    p_seller_level: options.sellerLevel ?? null,
    p_availability: options.availability ?? null,
    p_timezone: options.timezone?.trim() || null,
    p_page: options.page ?? 1,
    p_page_size: options.pageSize ?? 24,
    p_service_id: options.serviceId ?? null,
    p_saved_only: options.savedOnly ?? false,
    p_sort: options.sort ?? 'relevance',
    p_categories: options.categories ?? null,
    p_search_category_aliases: options.searchCategoryAliases ?? null
  });
  if (error) throw error;
  const rows = (data || []) as Array<FreelancerService & { total_count: number | string }>;
  return {
    services: rows,
    totalCount: Number(rows[0]?.total_count || 0)
  };
}

export type MarketplaceDiscoveryEventType = 'impression' | 'view';

const DISCOVERY_SESSION_STORAGE_KEY = 'connectfy-marketplace-discovery-session';

function createDiscoverySessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const randomValue = Math.floor(Math.random() * 16);
    return (character === 'x' ? randomValue : (randomValue & 0x3) | 0x8).toString(16);
  });
}

function getDiscoverySessionId() {
  if (typeof window === 'undefined') return null;
  try {
    const storedId = window.sessionStorage.getItem(DISCOVERY_SESSION_STORAGE_KEY);
    if (storedId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storedId)) {
      return storedId;
    }
    const sessionId = createDiscoverySessionId();
    window.sessionStorage.setItem(DISCOVERY_SESSION_STORAGE_KEY, sessionId);
    return sessionId;
  } catch (error) {
    console.warn('Marketplace discovery session could not be persisted for this tab:', error);
    return createDiscoverySessionId();
  }
}

export async function recordMarketplaceServiceEvents(
  serviceIds: string[],
  eventType: MarketplaceDiscoveryEventType
) {
  if (serviceIds.length === 0 || typeof window === 'undefined') return;
  const { error } = await requireSupabase().rpc('record_marketplace_service_events', {
    p_service_ids: [...new Set(serviceIds)].slice(0, 50),
    p_event_type: eventType,
    p_session_id: getDiscoverySessionId()
  });
  if (error) throw error;
}

async function fetchMarketplaceDiscoveryServices(
  functionName: string,
  parameters: Record<string, unknown> = {}
) {
  const { data, error } = await requireSupabase().rpc(functionName, parameters);
  if (error) throw error;
  return attachSellerProfiles((data || []) as FreelancerService[]);
}

const normalizeDiscoveryLimit = (limit: number) => Math.min(Math.max(Math.floor(limit), 1), 24);

export async function fetchTrendingMarketplaceServices(limit = 8) {
  return fetchMarketplaceDiscoveryServices('list_trending_marketplace_services', {
    p_limit: normalizeDiscoveryLimit(limit)
  });
}

export async function fetchRecommendedMarketplaceServices(limit = 8) {
  return fetchMarketplaceDiscoveryServices('list_recommended_marketplace_services', {
    p_limit: normalizeDiscoveryLimit(limit)
  });
}

export async function fetchRelatedMarketplaceServices(serviceId: string, limit = 8) {
  return fetchMarketplaceDiscoveryServices('list_related_marketplace_services', {
    p_service_id: serviceId,
    p_limit: normalizeDiscoveryLimit(limit)
  });
}

export async function fetchRecentlyViewedMarketplaceServices(limit = 8) {
  return fetchMarketplaceDiscoveryServices('list_recently_viewed_marketplace_services', {
    p_session_id: getDiscoverySessionId(),
    p_limit: normalizeDiscoveryLimit(limit)
  });
}

async function attachSellerProfiles(services: FreelancerService[]) {
  const client = requireSupabase();
  const sellerIds = [...new Set(services.map(service => service.seller_id))];
  if (sellerIds.length === 0) return services;

  const [profileResult, experienceResult] = await Promise.all([
    client.rpc('list_public_marketplace_seller_profiles', { p_seller_ids: sellerIds }),
    client.rpc('list_public_freelancer_experience', { p_seller_ids: sellerIds })
  ]);
  if (profileResult.error) throw profileResult.error;
  if (experienceResult.error) throw experienceResult.error;
  const profiles = new Map((profileResult.data || []).map(profile => [profile.seller_id, profile]));
  const experienceRows = (experienceResult.data || []) as PublicFreelancerExperience[];
  const experience = new Map<string, PublicFreelancerExperience>();
  experienceRows.forEach(seller => experience.set(seller.seller_id, seller));
  return services.map(service => {
    const profile = profiles.get(service.seller_id);
    const sellerExperience = experience.get(service.seller_id);
    return {
      ...service,
      seller_name: getDisplayValue(profile?.seller_name) || 'Freelancer',
      seller_avatar: getDisplayValue(profile?.seller_avatar) || null,
      seller_experience_rating: sellerExperience?.experience_rating ?? null,
      seller_experience_review_count: sellerExperience?.experience_review_count ?? 0,
      seller_tier: sellerExperience?.tier ?? null
    };
  });
}

export async function fetchFreelancerServices(options: { sellerOnly?: boolean } = {}) {
  const client = requireSupabase();
  let query = client.from('freelancer_services').select('*').order('created_at', { ascending: false });
  if (options.sellerOnly) query = query.eq('seller_id', await getUserId());
  else query = query.eq('status', 'published');
  const { data, error } = await query;
  if (error) throw error;
  return attachSellerProfiles((data || []) as FreelancerService[]);
}

export async function fetchFavoriteServiceIds() {
  const client = requireSupabase();
  const userId = await getUserId();
  const { data, error } = await client
    .from('freelancer_service_favorites')
    .select('service_id')
    .eq('user_id', userId);
  if (error) throw error;
  return new Set((data || []).map(row => row.service_id as string));
}

export async function setServiceFavorite(serviceId: string, isFavorite: boolean) {
  const client = requireSupabase();
  const userId = await getUserId();
  const result = isFavorite
    ? await client.from('freelancer_service_favorites').delete().eq('user_id', userId).eq('service_id', serviceId)
    : await client.from('freelancer_service_favorites').insert({ user_id: userId, service_id: serviceId });
  if (result.error) throw result.error;
}

export async function saveFreelancerService(draft: FreelancerServiceDraft, serviceId?: string) {
  const client = requireSupabase();
  const sellerId = await getUserId();
  const payload = {
    ...draft,
    image_url: draft.image_url?.trim() || null,
    updated_at: new Date().toISOString()
  };
  const result = serviceId
    ? await client.from('freelancer_services').update(payload).eq('id', serviceId).eq('seller_id', sellerId)
      .select('status,moderation_status').single()
    : await client.from('freelancer_services').insert({ ...payload, seller_id: sellerId })
      .select('status,moderation_status').single();
  if (result.error) throw result.error;
  return result.data as Pick<FreelancerService, 'status' | 'moderation_status'>;
}

export async function deleteFreelancerService(serviceId: string) {
  const client = requireSupabase();
  const sellerId = await getUserId();
  const { error } = await client
    .from('freelancer_services')
    .delete()
    .eq('id', serviceId)
    .eq('seller_id', sellerId);
  if (error) throw error;
}

export async function createServiceOrderRequest(
  service: FreelancerService,
  requirements: string,
  quantity: number,
  packageTier: ServicePackageTier
) {
  const client = requireSupabase();
  await getUserId();
  const servicePackage = getServicePackage(service, packageTier);
  if (!servicePackage) throw new Error('That package is no longer available.');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10 || servicePackage.price_amount * quantity > 1000000) {
    throw new Error('Choose a valid package quantity.');
  }
  const { data, error } = await client.rpc('create_marketplace_order', {
    p_service_id: service.id,
    p_package_tier: servicePackage.tier,
    p_quantity: quantity,
    p_requirements: requirements.trim()
  });
  if (error) throw error;
  if (typeof data !== 'string' || !data) throw new Error('The marketplace order could not be created.');
  return data;
}

export async function fetchMarketplaceSubscriptionOptions(serviceId: string): Promise<MarketplaceSubscriptionPeriod[]> {
  const { data, error } = await requireSupabase().rpc('list_marketplace_service_subscription_options', {
    p_service_id: serviceId
  });
  if (error) throw error;
  if (!Array.isArray(data) || data.some(period => period !== 'week' && period !== 'month')) {
    throw new Error('The service returned invalid subscription options.');
  }
  return data;
}

export async function createMarketplaceSubscription(
  serviceId: string,
  packageTier: ServicePackageTier,
  periodUnit: MarketplaceSubscriptionPeriod,
  requirements: string
): Promise<MarketplaceSubscriptionOrder> {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('create_marketplace_subscription', {
    p_service_id: serviceId,
    p_package_tier: packageTier,
    p_period_unit: periodUnit,
    p_requirements: requirements.trim()
  });
  if (error) throw error;
  if (!data || typeof data !== 'object'
    || typeof data.subscription_id !== 'string'
    || typeof data.order_id !== 'string') {
    throw new Error('The subscription checkout could not be created.');
  }
  return data as MarketplaceSubscriptionOrder;
}

export async function fetchMyMarketplaceSubscriptions(): Promise<MarketplaceSubscription[]> {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('get_my_marketplace_subscriptions');
  if (error) throw error;
  return (data || []) as MarketplaceSubscription[];
}

export async function renewMarketplaceSubscription(
  subscriptionId: string,
  requirements: string
): Promise<MarketplaceSubscriptionOrder> {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('renew_marketplace_subscription', {
    p_subscription_id: subscriptionId,
    p_requirements: requirements.trim()
  });
  if (error) throw error;
  if (!data || typeof data !== 'object'
    || typeof data.subscription_id !== 'string'
    || (data.order_id !== null && typeof data.order_id !== 'string')
    || typeof data.status !== 'string') {
    throw new Error('The subscription renewal could not be created.');
  }
  return data as MarketplaceSubscriptionOrder;
}

export async function cancelMarketplaceSubscription(subscriptionId: string) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('cancel_marketplace_subscription', {
    p_subscription_id: subscriptionId
  });
  if (error) throw error;
  if (data === 'pending_payment' || data === 'active' || data === 'past_due'
    || data === 'cancel_at_period_end' || data === 'cancelled' || data === 'expired') {
    return data;
  }
  throw new Error('The subscription could not be cancelled.');
}

export async function fetchMyServiceOrderRequests() {
  const client = requireSupabase();
  const userId = await getUserId();
  const { data, error } = await client
    .from('marketplace_orders')
    .select('*')
    .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map(order => ({
    ...order,
    viewer_role: order.buyer_id === userId ? 'buyer' : 'seller'
  })) as ServiceOrderRequest[];
}

export async function fetchMyMarketplaceEarningsSummary() {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('get_my_marketplace_earnings_summary');
  if (error) throw error;
  return (data || []) as MarketplaceEarningsSummary[];
}

export async function fetchMyMarketplaceEarningsLedger(limit = 25) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_my_marketplace_earnings_ledger', {
    p_limit: Math.min(Math.max(Math.floor(limit), 1), 100)
  });
  if (error) throw error;
  return (data || []) as MarketplaceEarningsLedgerEntry[];
}

export async function fetchMyMarketplaceEarningsStatement(from: string, to: string) {
  await getUserId();
  const client = requireSupabase();
  const [summaryResult, entriesResult] = await Promise.all([
    client.rpc('get_my_marketplace_earnings_statement', { p_from: from, p_to: to }),
    client.rpc('list_my_marketplace_earnings_statement_entries', { p_from: from, p_to: to })
  ]);
  if (summaryResult.error) throw summaryResult.error;
  if (entriesResult.error) throw entriesResult.error;
  return {
    summary: (summaryResult.data || []) as MarketplaceEarningsStatementSummary[],
    entries: (entriesResult.data || []) as MarketplaceEarningsLedgerEntry[]
  };
}

export async function fetchMyMarketplaceEarningsReceipt(orderId: string) {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('get_my_marketplace_earnings_receipt', {
    p_order_id: orderId
  });
  if (error) throw error;
  return ((data || []) as MarketplaceEarningsReceipt[])[0] || null;
}

export async function beginMarketplacePayment(orderId: string, phoneNumber: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ payment: MarketplacePayment }>('/api/marketplace-payments', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ orderId, phoneNumber })
  });
  return result.payment;
}

export type MarketplacePaymentQuote = {
  currency: MarketplaceCurrency;
  amount: number;
  kesAmount: number;
  exchangeRate: number | null;
  quotedAt: string | null;
};

export async function fetchMarketplacePaymentQuote(orderId: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ quote: MarketplacePaymentQuote }>(
    `/api/marketplace-payment-quotes/${encodeURIComponent(orderId)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return result.quote;
}

export async function fetchMarketplacePayment(paymentId: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ payment: MarketplacePayment }>(
    `/api/marketplace-payments/${encodeURIComponent(paymentId)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return result.payment;
}

export async function waitForMarketplacePayment(paymentId: string): Promise<MarketplacePayment> {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    const payment = await fetchMarketplacePayment(paymentId);
    if (payment.status !== 'pending' && payment.status !== 'initiating') return payment;
    await new Promise(resolve => setTimeout(resolve, 2500));
  }
  throw new Error('Payment is still pending. If you approved the M-Pesa prompt, wait a moment and check the order again.');
}

export async function startFreelancerServiceConversation(serviceId: string, buyerId?: string) {
  const { data, error } = await requireSupabase().rpc('start_freelancer_service_conversation', {
    p_service_id: serviceId,
    p_buyer_id: buyerId || null
  });
  if (error) throw error;
  if (typeof data !== 'string' || !data) {
    throw new Error('The conversation could not be opened. Please try again.');
  }
  return data;
}

export async function fetchMyFreelancerServiceConversations() {
  await getUserId();
  const { data, error } = await requireSupabase().rpc('list_my_freelancer_service_conversations');
  if (error) throw error;
  return ((data || []) as Array<Omit<FreelancerServiceConversation, 'unread_count'> & { unread_count: number | string }>)
    .map(conversation => ({ ...conversation, unread_count: Number(conversation.unread_count) }));
}

export async function fetchFreelancerServiceMessages(conversationId: string) {
  await getUserId();
  const { data, error } = await requireSupabase()
    .from('freelancer_service_messages')
    .select('id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(100);
  if (error) throw error;
  return signFreelancerServiceMessageAttachments(((data || []) as FreelancerServiceMessage[]).reverse());
}

export async function sendFreelancerServiceMessage(conversationId: string, body: string, attachment?: File) {
  const trimmedBody = body.trim();
  if (trimmedBody.length > 5000) {
    throw new Error('Messages cannot exceed 5,000 characters.');
  }
  if (!trimmedBody && !attachment) {
    throw new Error('Write a message or attach an image or video.');
  }
  if (attachment) {
    const attachmentError = getFreelancerMessageAttachmentError(attachment);
    if (attachmentError) throw new Error(attachmentError);
  }

  const client = requireSupabase();
  const senderId = await getUserId();
  let attachmentPath: string | null = null;
  let attachmentMetadata: Pick<FreelancerServiceMessage, 'attachment_path' | 'attachment_name' | 'attachment_mime_type' | 'attachment_size'> = {
    attachment_path: null,
    attachment_name: null,
    attachment_mime_type: null,
    attachment_size: null
  };

  if (attachment) {
    const extension = MESSAGE_MEDIA_EXTENSIONS[attachment.type];
    attachmentPath = `${conversationId}/${senderId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await client.storage
      .from(MESSAGE_MEDIA_BUCKET)
      .upload(attachmentPath, attachment, { contentType: attachment.type, upsert: false });
    if (uploadError) throw uploadError;

    const attachmentName = attachment.name
      .replace(/[\\/\u0000-\u001f]/g, '_')
      .trim()
      .slice(0, 255) || `attachment.${extension}`;
    attachmentMetadata = {
      attachment_path: attachmentPath,
      attachment_name: attachmentName,
      attachment_mime_type: attachment.type,
      attachment_size: attachment.size
    };
  }

  const { data, error } = await client
    .from('freelancer_service_messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      body: trimmedBody || null,
      ...attachmentMetadata
    })
    .select('id,conversation_id,sender_id,body,created_at,attachment_path,attachment_name,attachment_mime_type,attachment_size')
    .single();
  if (error) {
    if (attachmentPath) {
      const { error: cleanupError } = await client.storage.from(MESSAGE_MEDIA_BUCKET).remove([attachmentPath]);
      if (cleanupError) {
        throw new Error(`Could not send the message: ${error.message} The uploaded file could not be removed: ${cleanupError.message}`);
      }
    }
    throw error;
  }
  return (await signFreelancerServiceMessageAttachments([data as FreelancerServiceMessage]))[0];
}

export async function markFreelancerServiceConversationRead(conversationId: string) {
  await getUserId();
  const { error } = await requireSupabase().rpc('mark_freelancer_service_conversation_read', {
    p_conversation_id: conversationId
  });
  if (error) throw error;
}

export function subscribeToFreelancerServiceMessages(
  conversationId: string,
  onMessage: (message: FreelancerServiceMessage) => void,
  onError: (error: Error) => void
) {
  const client = requireSupabase();
  const channel = client
    .channel(`freelancer-service-conversation-${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'freelancer_service_messages',
        filter: `conversation_id=eq.${conversationId}`
      },
      payload => onMessage(payload.new as FreelancerServiceMessage)
    )
    .subscribe(status => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onError(new Error('Live message updates are unavailable. Reload the conversation to check for new messages.'));
      }
    });
  return () => {
    void client.removeChannel(channel);
  };
}

export async function fetchMarketplaceFeePercent() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('marketplace_settings')
    .select('platform_fee_percent')
    .eq('singleton', true)
    .single();
  if (error) throw error;
  return Number(data.platform_fee_percent);
}

export async function saveMarketplaceFeePercent(feePercent: number, reason: string) {
  await getUserId();
  const { error } = await requireSupabase().rpc('admin_set_marketplace_fee_percent', {
    p_fee_percent: feePercent,
    p_reason: reason.trim()
  });
  if (error) throw error;
}
