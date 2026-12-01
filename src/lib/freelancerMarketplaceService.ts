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
  image_url: string | null;
  media?: ServiceMediaItem[];
  status: 'draft' | 'published' | 'paused';
  created_at: string;
  updated_at: string;
  seller_name?: string;
  seller_avatar?: string | null;
  seller_experience_rating?: number | string | null;
  seller_experience_review_count?: number | string | null;
  seller_tier?: string | null;
};

export type PublicFreelancerService = Pick<
  FreelancerService,
  | 'id'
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
  | 'seller_name'
  | 'seller_avatar'
  | 'seller_experience_rating'
  | 'seller_experience_review_count'
  | 'seller_tier'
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
> & { media: ServiceMediaItem[] };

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

async function attachSellerProfiles(services: FreelancerService[]) {
  const client = requireSupabase();
  const sellerIds = [...new Set(services.map(service => service.seller_id))];
  if (sellerIds.length === 0) return services;

  const [profileResult, experienceResult] = await Promise.all([
    client
      .from('profiles')
      .select('id,name,avatar_url')
      .in('id', sellerIds),
    client.rpc('list_public_freelancer_experience', { p_seller_ids: sellerIds })
  ]);
  if (profileResult.error) throw profileResult.error;
  if (experienceResult.error) throw experienceResult.error;
  const profiles = new Map((profileResult.data || []).map(profile => [profile.id, profile]));
  const experienceRows = (experienceResult.data || []) as PublicFreelancerExperience[];
  const experience = new Map<string, PublicFreelancerExperience>();
  experienceRows.forEach(seller => experience.set(seller.seller_id, seller));
  return services.map(service => {
    const profile = profiles.get(service.seller_id);
    const sellerExperience = experience.get(service.seller_id);
    return {
      ...service,
      seller_name: getDisplayValue(profile?.name) || 'Freelancer',
      seller_avatar: getDisplayValue(profile?.avatar_url) || null,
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
    : await client.from('freelancer_services').insert({ ...payload, seller_id: sellerId });
  if (result.error) throw result.error;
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

export async function beginMarketplacePayment(orderId: string, phoneNumber: string) {
  const token = await requireAccessToken();
  const result = await requestJson<{ payment: MarketplacePayment }>('/api/marketplace-payments', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ orderId, phoneNumber })
  });
  return result.payment;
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

export async function saveMarketplaceFeePercent(feePercent: number) {
  const client = requireSupabase();
  const userId = await getUserId();
  const { error } = await client
    .from('marketplace_settings')
    .update({
      platform_fee_percent: feePercent,
      updated_by: userId,
      updated_at: new Date().toISOString()
    })
    .eq('singleton', true);
  if (error) throw error;
}
