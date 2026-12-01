import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Heart,
  MessageCircle,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react';
import { ServiceMediaCarousel } from './ServiceMediaCarousel';
import { FreelancerExperienceRating, FreelancerTierBadge } from './FreelancerExperienceRating';
import {
  getServiceMedia,
  getServicePackages,
  fetchMarketplaceServiceRating,
  fetchMarketplaceServiceReviews,
  PublicFreelancerService,
  ServicePackageTier
} from '../lib/freelancerMarketplaceService';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';

type GigService = PublicFreelancerService & { seller_id?: string };

type ServiceGigDetailPageProps = {
  service: GigService;
  relatedServices: GigService[];
  onBack: () => void;
  onSelectService: (service: GigService) => void;
  onRequest: (packageTier: ServicePackageTier) => void;
  onMessageSeller: () => void;
  requestLabel: string;
  canRequest: boolean;
  canMessage: boolean;
  isMessaging?: boolean;
  isSaved?: boolean;
  onToggleSaved?: () => void;
  errorMessage?: string;
};

const RelatedServiceCard: React.FC<{
  service: GigService;
  onSelect: () => void;
}> = ({ service, onSelect }) => (
  <article
    role="button"
    tabIndex={0}
    onClick={onSelect}
    onKeyDown={event => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect();
      }
    }}
    className="group min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
  >
    <ServiceMediaCarousel media={getServiceMedia(service)} alt={service.title} className="aspect-[16/10] w-full bg-slate-100" />
    <div className="space-y-2 p-3">
      <div className="flex min-w-0 items-center gap-1.5">
        <p className="truncate text-xs font-semibold text-slate-500">{service.seller_name || 'Freelancer'}</p>
        <FreelancerTierBadge tier={service.seller_tier} />
      </div>
      <FreelancerExperienceRating
        rating={service.seller_experience_rating}
        reviewCount={service.seller_experience_review_count}
      />
      <h3 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-slate-900">{service.title}</h3>
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <span className="text-[11px] text-slate-500">{service.delivery_days} day delivery</span>
        <span className="text-xs font-bold text-slate-900">From {formatMarketplacePrice(service.price_amount, service.currency)}</span>
      </div>
    </div>
  </article>
);

export const ServiceGigDetailPage: React.FC<ServiceGigDetailPageProps> = ({
  service,
  relatedServices,
  onBack,
  onSelectService,
  onRequest,
  onMessageSeller,
  requestLabel,
  canRequest,
  canMessage,
  isMessaging = false,
  isSaved = false,
  onToggleSaved,
  errorMessage
}) => {
  const serviceDescription = service.description.trim();
  const packages = getServicePackages(service);
  const packageTiers: ServicePackageTier[] = ['basic', 'standard', 'premium'];
  const packageTitles: Record<ServicePackageTier, string> = {
    basic: 'Basic',
    standard: 'Standard',
    premium: 'Premium'
  };
  const [selectedPackageTier, setSelectedPackageTier] = useState<ServicePackageTier>('basic');
  const [marketplaceRating, setMarketplaceRating] = useState<Awaited<ReturnType<typeof fetchMarketplaceServiceRating>> | null>(null);
  const [marketplaceReviews, setMarketplaceReviews] = useState<Awaited<ReturnType<typeof fetchMarketplaceServiceReviews>>>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  useEffect(() => {
    setSelectedPackageTier('basic');
  }, [service.id]);
  useEffect(() => {
    let active = true;
    setReviewsLoading(true);
    Promise.all([fetchMarketplaceServiceRating(service.id), fetchMarketplaceServiceReviews(service.id)])
      .then(([rating, reviews]) => { if (active) { setMarketplaceRating(rating); setMarketplaceReviews(reviews); } })
      .catch(() => { if (active) { setMarketplaceRating(null); setMarketplaceReviews([]); } })
      .finally(() => { if (active) setReviewsLoading(false); });
    return () => { active = false; };
  }, [service.id]);
  const selectedPackage = packages.find(item => item.tier === selectedPackageTier) || packages[0];
  const renderPackageTabs = (detailsId: string) => (
    <div role="tablist" aria-label="Service packages" className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200">
      {packageTiers.map(tier => {
        const available = packages.some(item => item.tier === tier);
        return (
          <button
            key={tier}
            type="button"
            role="tab"
            aria-selected={selectedPackageTier === tier}
            aria-controls={detailsId}
            disabled={!available}
            title={available ? `${packageTitles[tier]} package` : `${packageTitles[tier]} package is not configured`}
            onClick={() => setSelectedPackageTier(tier)}
            className="service-package-tab min-w-0 px-1 py-3 text-xs font-semibold transition sm:text-sm"
          >
            {packageTitles[tier]}
          </button>
        );
      })}
    </div>
  );
  const sellerServices = relatedServices.filter(candidate => {
    if (candidate.id === service.id) return false;
    if (service.seller_id && candidate.seller_id) return candidate.seller_id === service.seller_id;
    return Boolean(
      service.seller_name &&
      service.seller_name !== 'Freelancer' &&
      candidate.seller_name === service.seller_name
    );
  }).slice(0, 3);
  const similarServices = relatedServices
    .filter(candidate => candidate.id !== service.id && candidate.category === service.category)
    .slice(0, 5);
  const recommendedServices = relatedServices
    .filter(candidate => candidate.id !== service.id && candidate.category !== service.category)
    .slice(0, 3);

  return (
    <div className="connectfy-service-gig-detail mx-auto w-full max-w-[1160px] px-4 pb-16 pt-5 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to services
      </button>

      {errorMessage && (
        <div role="alert" className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMessage}
        </div>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_370px] xl:gap-12">
        <div className="min-w-0 space-y-10">
          <section aria-labelledby="gig-title">
            <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <button type="button" onClick={onBack} className="hover:text-slate-800">Services</button>
              <span aria-hidden="true">/</span>
              <span>{service.category}</span>
            </nav>
            <h1 id="gig-title" className="text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl">
              {service.title}
            </h1>
            <div className="mt-2">
              <FreelancerExperienceRating
                rating={service.seller_experience_rating}
                reviewCount={service.seller_experience_review_count}
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              {service.seller_avatar ? (
                <img src={service.seller_avatar} alt="" className="h-10 w-10 rounded-full border border-slate-200 object-cover" />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-900">
                  {(service.seller_name || 'F').slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="font-semibold text-slate-900">{service.seller_name || 'Freelancer'}</span>
              <FreelancerTierBadge tier={service.seller_tier} />
              <span className="hidden h-4 border-l border-slate-300 sm:block" />
              <span className="text-slate-500">{service.category}</span>
              {onToggleSaved && (
                <button
                  type="button"
                  onClick={onToggleSaved}
                  aria-pressed={isSaved}
                  className="ml-auto inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`} />
                  {isSaved ? 'Saved' : 'Save'}
                </button>
              )}
            </div>

            <div className="relative mt-6">
              <ServiceMediaCarousel
                media={getServiceMedia(service)}
                alt={service.title}
                className="aspect-[16/9] max-h-[560px] w-full rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>
          </section>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:hidden">
            {renderPackageTabs('mobile-service-package-details')}
            <div id="mobile-service-package-details" role="tabpanel" className="flex items-center justify-between gap-4 pt-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">{selectedPackage.title} package</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{formatMarketplacePrice(selectedPackage.price_amount, selectedPackage.currency)}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600">
                <Clock3 className="h-4 w-4" />
                {selectedPackage.delivery_days} days
              </span>
            </div>
            <button
              type="button"
              onClick={() => onRequest(selectedPackage.tier)}
              disabled={!canRequest}
              className="service-gig-order-button mt-4 w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {requestLabel}
            </button>
            <p className="mt-2 text-center text-xs text-slate-500">Unpaid request · No checkout yet</p>
          </div>

          <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-24 border-b border-slate-200 pb-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="reviews-title" className="text-xl font-bold text-slate-900">Service reviews</h2>
            </div>
            {reviewsLoading ? <div className="mt-4 rounded-xl bg-slate-50 px-5 py-6 text-sm text-slate-500">Loading verified reviews…</div> : marketplaceReviews.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-6"><p className="text-sm font-semibold text-slate-800">No marketplace reviews yet</p><p className="mt-1 text-sm text-slate-600">Only buyers with completed orders can review this service.</p></div> : <div className="mt-4 space-y-4">
              <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3"><span className="text-2xl font-black text-amber-700">{marketplaceRating?.average_rating?.toFixed(1)}</span><span className="text-amber-500">★★★★★</span><span className="text-sm text-slate-600">{marketplaceRating?.review_count} verified review{marketplaceRating?.review_count === 1 ? '' : 's'}</span></div>
              {marketplaceReviews.map(review => <article key={review.id} className="border-b border-slate-100 pb-4"><div className="flex items-center gap-2 text-sm"><span className="font-semibold text-slate-900">Verified buyer</span><span className="text-amber-500">{'★'.repeat(review.rating)}<span className="text-slate-200">{'★'.repeat(5 - review.rating)}</span></span><span className="text-xs text-slate-400">{new Date(review.created_at).toLocaleDateString()}</span></div><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{review.review_body}</p>{review.reply && <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm"><p className="font-semibold text-slate-800">Seller reply</p><p className="mt-1 whitespace-pre-wrap text-slate-600">{review.reply.reply_body}</p></div>}</article>)}
            </div>}
          </section>

          <section id="about" aria-labelledby="about-title" className="scroll-mt-24 border-b border-slate-200 pb-8">
            <h2 id="about-title" className="text-xl font-bold text-slate-900">About this service</h2>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-700">
              {serviceDescription || 'The freelancer has not added a service description yet.'}
            </p>
            <div className="mt-6 grid gap-4 border-t border-slate-200 pt-5 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Category</p>
                <p className="mt-1 font-medium text-slate-800">{service.category}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Delivery estimate</p>
                <p className="mt-1 font-medium text-slate-800">{service.delivery_days} days</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Starting price</p>
                <p className="mt-1 font-medium text-slate-800">{formatMarketplacePrice(service.price_amount, service.currency)}</p>
              </div>
            </div>
          </section>

          <section id="seller" aria-labelledby="seller-title" className="scroll-mt-24 border-b border-slate-200 pb-8">
            <h2 id="seller-title" className="text-xl font-bold text-slate-900">
              Get to know {service.seller_name || 'the freelancer'}
            </h2>
            <div className="mt-5 flex flex-col gap-5 rounded-xl border border-slate-200 p-5 sm:flex-row sm:items-start">
              {service.seller_avatar ? (
                <img src={service.seller_avatar} alt="" className="h-20 w-20 rounded-full border border-slate-200 object-cover" />
              ) : (
                <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-2xl font-bold text-emerald-900">
                  {(service.seller_name || 'F').slice(0, 1).toUpperCase()}
                </span>
              )}
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{service.seller_name || 'Freelancer'}</h3>
                <p className="mt-1 text-sm text-slate-600">Independent freelancer · {service.category}</p>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  Send a request with your goals and requirements to discuss this service with the freelancer.
                </p>
              </div>
            </div>
          </section>

          <section id="portfolio" aria-labelledby="portfolio-title" className="scroll-mt-24 border-b border-slate-200 pb-8">
            <h2 id="portfolio-title" className="text-xl font-bold text-slate-900">Portfolio</h2>
            <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-6 text-sm text-slate-600">
              Portfolio examples are not attached to this service listing yet.
            </p>
          </section>

          <section id="packages" aria-labelledby="packages-title" className="scroll-mt-24 border-b border-slate-200 pb-8">
            <h2 id="packages-title" className="text-xl font-bold text-slate-900">Package details</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {packages.map(servicePackage => (
                <article key={servicePackage.tier} className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="text-sm font-bold text-slate-900">{servicePackage.title}</h3>
                  <p className="mt-2 text-lg font-bold text-slate-900">{formatMarketplacePrice(servicePackage.price_amount, servicePackage.currency)}</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock3 className="h-3.5 w-3.5" /> {servicePackage.delivery_days} days delivery
                  </p>
                  <p className="mt-3 line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">{servicePackage.description}</p>
                </article>
              ))}
            </div>
          </section>

          {recommendedServices.length > 0 && (
            <section aria-labelledby="recommended-title" className="border-b border-slate-200 pb-8">
              <h2 id="recommended-title" className="text-xl font-bold text-slate-900">Recommended for you</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {recommendedServices.map(item => (
                  <RelatedServiceCard key={item.id} service={item} onSelect={() => onSelectService(item)} />
                ))}
              </div>
            </section>
          )}

          <section id="faq" aria-labelledby="faq-title" className="scroll-mt-24">
            <h2 id="faq-title" className="text-xl font-bold text-slate-900">Frequently asked questions</h2>
            <div className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
              <details className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-800 marker:hidden">
                  <span>How do I request this service?</span>
                  <ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-600">Choose “Request to order” and describe your goals, requirements, and any relevant links.</p>
              </details>
              <details className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-800 marker:hidden">
                  <span>Will I be charged when I send a request?</span>
                  <ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-600">No. Connectfy currently sends unpaid requests only. A request does not reserve the freelancer or authorize work.</p>
              </details>
              <details className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-800 marker:hidden">
                  <span>What does the delivery time mean?</span>
                  <ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-600">The listed delivery time is the freelancer’s estimate. Confirm timing and scope with the freelancer before work begins.</p>
              </details>
            </div>
          </section>

          {sellerServices.length > 0 && (
            <section id="more-from-seller" aria-labelledby="more-from-seller-title" className="scroll-mt-24 border-t border-slate-200 pt-8">
              <h2 id="more-from-seller-title" className="text-xl font-bold text-slate-900">
                More services from {service.seller_name || 'this freelancer'}
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {sellerServices.map(item => (
                  <RelatedServiceCard key={item.id} service={item} onSelect={() => onSelectService(item)} />
                ))}
              </div>
            </section>
          )}

          {similarServices.length > 0 && (
            <section aria-labelledby="similar-title" className="border-t border-slate-200 pt-8">
              <h2 id="similar-title" className="text-xl font-bold text-slate-900">
                More {service.category} services
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {similarServices.map(item => (
                  <RelatedServiceCard key={item.id} service={item} onSelect={() => onSelectService(item)} />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="hidden min-w-0 lg:sticky lg:top-[120px] lg:block">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {renderPackageTabs('desktop-service-package-details')}
            <div className="space-y-4 p-5">
              <div id="desktop-service-package-details" role="tabpanel">
                <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">{selectedPackage.title} package</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{formatMarketplacePrice(selectedPackage.price_amount, selectedPackage.currency)}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  <Clock3 className="h-3.5 w-3.5" />
                  {selectedPackage.delivery_days} days
                </span>
              </div>
                </div>
              <p className="line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {selectedPackage.description || 'Contact the freelancer to discuss the service scope.'}
              </p>
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                Request first, confirm details with the freelancer
              </div>
              <button
                type="button"
                onClick={() => onRequest(selectedPackage.tier)}
                disabled={!canRequest}
                className="service-gig-order-button w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {requestLabel}
              </button>
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>No payment is collected yet. The request does not reserve the freelancer or authorize work.</span>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {canMessage && (
        <div className="fixed bottom-24 left-4 z-[60] lg:bottom-6 lg:left-8">
          <button
            type="button"
            onClick={onMessageSeller}
            disabled={isMessaging}
            aria-label={`Message ${service.seller_name || 'the freelancer'}`}
            title="Start a conversation"
            className="inline-flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-full border border-slate-200 bg-white py-2 pl-2 pr-4 text-left shadow-[0_8px_28px_rgba(15,23,42,0.18)] transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-wait disabled:opacity-80"
          >
            <span className="relative block shrink-0">
              {service.seller_avatar ? (
                <img src={service.seller_avatar} alt="" className="h-12 w-12 rounded-full border border-slate-100 object-cover" />
              ) : (
                <span className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-100 bg-emerald-100 text-sm font-bold text-emerald-900">
                  {(service.seller_name || 'F').slice(0, 1).toUpperCase()}
                </span>
              )}
              <span aria-hidden="true" className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-slate-400" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-slate-800">
                Message {service.seller_name || 'freelancer'}
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                {isMessaging
                  ? <LoaderCircle className="h-3 w-3 shrink-0 animate-spin" />
                  : <MessageCircle className="h-3 w-3 shrink-0" />}
                {isMessaging ? 'Opening conversation…' : 'Start a conversation'}
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
