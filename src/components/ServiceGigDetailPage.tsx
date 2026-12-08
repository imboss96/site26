import React, { FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Info,
  MessageCircle,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Video,
} from 'lucide-react';
import { ServiceMediaCarousel } from './ServiceMediaCarousel';
import { FreelancerExperienceRating, FreelancerTierBadge } from './FreelancerExperienceRating';
import {
  getServiceMedia,
  getServicePackages,
  fetchMarketplaceServiceRating,
  fetchMarketplaceServiceReviews,
  fetchMarketplaceSellerAvailability,
  fetchMarketplaceSellerProfile,
  fetchMarketplaceSubscriptionOptions,
  reportMarketplaceService,
  fetchRelatedMarketplaceServices,
  fetchRecommendedMarketplaceServices,
  MarketplaceSellerProfile,
  MarketplaceSellerAvailability,
  MarketplaceSubscriptionPeriod,
  PublicFreelancerService,
  recordMarketplaceServiceEvents,
  ServicePackageTier
} from '../lib/freelancerMarketplaceService';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';
import { buildMarketplaceServiceUrl } from '../lib/marketplaceSeoShared';

type GigService = PublicFreelancerService & { seller_id?: string };

const getPackageDescriptionLines = (description: string) => description
  .split(/\r?\n/)
  .map(line => line.trim().replace(/^(?:[-*•]|\d+[.)])\s*/, ''))
  .filter(Boolean);

const formatResponseTime = (minutes: number | null) => {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return `${hours} hour${hours === 1 ? '' : 's'}`;
};

const formatWorkDate = (value: string | null) => {
  if (!value) return 'Present';
  const dateValue = /^\d{4}-\d{2}$/.test(value)
    ? `${value}-15T12:00:00`
    : /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T12:00:00`
      : value;
  const date = new Date(dateValue);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
};

type ServiceGigDetailPageProps = {
  service: GigService;
  relatedServices: GigService[];
  onBack: () => void;
  onSelectService: (service: GigService) => void;
  onRequest: (packageTier: ServicePackageTier) => void;
  onSubscribe: (packageTier: ServicePackageTier, period: MarketplaceSubscriptionPeriod) => void;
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

const ServiceDetailMediaGallery: React.FC<{ service: GigService }> = ({ service }) => {
  const media = getServiceMedia(service);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selectedMedia = media[selectedIndex];
  const poster = media.find(item => item.resource_type === 'image')?.url;

  const selectRelativeMedia = (offset: number) => {
    setSelectedIndex(index => (index + offset + media.length) % media.length);
  };

  return (
    <div className="service-detail-gallery">
      <div className="service-detail-gallery-stage">
        {selectedMedia?.resource_type === 'video' ? (
          <video
            key={selectedMedia.url}
            className="service-detail-gallery-video"
            src={selectedMedia.url}
            poster={poster}
            controls
            playsInline
            preload="metadata"
            aria-label={`${service.title} video`}
          />
        ) : selectedMedia ? (
          <img
            className="service-detail-gallery-image"
            src={selectedMedia.url}
            alt={service.title}
          />
        ) : (
          <div className="service-detail-gallery-empty">No service media has been added yet.</div>
        )}
        {media.length > 1 && (
          <>
            <button type="button" className="service-detail-gallery-arrow is-previous" aria-label="Previous service media" onClick={() => selectRelativeMedia(-1)}>
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" className="service-detail-gallery-arrow is-next" aria-label="Next service media" onClick={() => selectRelativeMedia(1)}>
              <ChevronRight aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      {media.length > 1 && (
        <div className="service-detail-gallery-thumbnails" role="group" aria-label="Service photos and videos">
          {media.map((item, index) => (
            <button
              key={`${item.url}-${index}`}
              type="button"
              className={`service-detail-gallery-thumbnail${selectedIndex === index ? ' is-selected' : ''}`}
              aria-label={`Show ${item.resource_type} ${index + 1}`}
              aria-pressed={selectedIndex === index}
              onClick={() => setSelectedIndex(index)}
            >
              {item.resource_type === 'image'
                ? <img src={item.url} alt="" loading="lazy" />
                : <span><Video aria-hidden="true" /><span>Video</span></span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const ServicePackageDescription: React.FC<{ description: string; compact?: boolean }> = ({ description, compact = false }) => {
  const lines = getPackageDescriptionLines(description);
  if (lines.length > 1) {
    return (
      <ul className={`service-detail-package-features${compact ? ' is-compact' : ''}`}>
        {lines.map((line, index) => (
          <li key={`${line}-${index}`}>
            <CheckCircle2 aria-hidden="true" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <p className={`service-detail-package-description${compact ? ' is-compact' : ''}`}>
      {description || 'Contact the freelancer to discuss the service scope.'}
    </p>
  );
};

export const ServiceGigDetailPage: React.FC<ServiceGigDetailPageProps> = ({
  service,
  relatedServices,
  onBack,
  onSelectService,
  onRequest,
  onSubscribe,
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
  const [sellerProfile, setSellerProfile] = useState<MarketplaceSellerProfile | null>(null);
  const [sellerAvailability, setSellerAvailability] = useState<MarketplaceSellerAvailability | null>(null);
  const [availabilityError, setAvailabilityError] = useState('');
  const [subscriptionOptions, setSubscriptionOptions] = useState<MarketplaceSubscriptionPeriod[]>([]);
  const [subscriptionOptionsError, setSubscriptionOptionsError] = useState('');
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [discoveryRelated, setDiscoveryRelated] = useState<GigService[]>([]);
  const [discoveryRecommended, setDiscoveryRecommended] = useState<GigService[]>([]);
  const [discoveryLoaded, setDiscoveryLoaded] = useState(false);
  const [discoveryError, setDiscoveryError] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [isReportFormOpen, setIsReportFormOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportError, setReportError] = useState('');
  const [reportNotice, setReportNotice] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  useEffect(() => {
    setSelectedPackageTier('basic');
    setIsReportFormOpen(false);
    setReportReason('');
    setReportError('');
    setReportNotice('');
  }, [service.id]);
  useEffect(() => {
    void recordMarketplaceServiceEvents([service.id], 'view')
      .catch(error => console.error('Unable to record marketplace service view:', error));
  }, [service.id]);
  useEffect(() => {
    let active = true;
    setSubscriptionOptions([]);
    setSubscriptionOptionsError('');
    fetchMarketplaceSubscriptionOptions(service.id)
      .then(options => { if (active) setSubscriptionOptions(options); })
      .catch(error => {
        console.error('Marketplace subscription options could not be loaded:', error);
        if (active) setSubscriptionOptionsError('Subscription options could not be loaded right now.');
      });
    return () => { active = false; };
  }, [service.id]);
  useEffect(() => {
    let active = true;
    setDiscoveryLoaded(false);
    setDiscoveryError('');
    Promise.all([
      fetchRelatedMarketplaceServices(service.id, 12),
      fetchRecommendedMarketplaceServices(6)
    ]).then(([related, recommended]) => {
      if (!active) return;
      setDiscoveryRelated(related);
      setDiscoveryRecommended(recommended);
    }).catch(error => {
      console.error('Unable to load marketplace service recommendations:', error);
      if (active) setDiscoveryError(error instanceof Error ? error.message : 'Related services could not be loaded.');
    }).finally(() => {
      if (active) setDiscoveryLoaded(true);
    });
    return () => { active = false; };
  }, [service.id]);
  useEffect(() => {
    const serviceIds = [...discoveryRelated, ...discoveryRecommended].map(item => item.id);
    if (!serviceIds.length) return;
    void recordMarketplaceServiceEvents(serviceIds, 'impression')
      .catch(error => console.error('Unable to record service recommendation impressions:', error));
  }, [discoveryRecommended, discoveryRelated]);
  useEffect(() => {
    let active = true;
    setReviewsLoading(true);
    Promise.all([fetchMarketplaceServiceRating(service.id), fetchMarketplaceServiceReviews(service.id)])
      .then(([rating, reviews]) => { if (active) { setMarketplaceRating(rating); setMarketplaceReviews(reviews); } })
      .catch(() => { if (active) { setMarketplaceRating(null); setMarketplaceReviews([]); } })
      .finally(() => { if (active) setReviewsLoading(false); });
    return () => { active = false; };
  }, [service.id]);
  useEffect(() => {
    let active = true;
    setSellerProfile(null);
    setSellerAvailability(null);
    setAvailabilityError('');
    if (!service.seller_id) return () => { active = false; };
    fetchMarketplaceSellerProfile(service.seller_id)
      .then(profile => { if (active) setSellerProfile(profile); })
      .catch(() => { if (active) setSellerProfile(null); });
    fetchMarketplaceSellerAvailability(service.seller_id)
      .then(availability => { if (active) setSellerAvailability(availability); })
      .catch(error => {
        console.error('Marketplace seller availability could not be loaded:', error);
        if (active) setAvailabilityError('Seller availability could not be loaded right now.');
      });
    return () => { active = false; };
  }, [service.seller_id]);
  const selectedPackage = packages.find(item => item.tier === selectedPackageTier) || packages[0];
  const renderSubscriptionOptions = () => {
    if (subscriptionOptionsError) {
      return <p role="alert" className="text-xs text-amber-800">{subscriptionOptionsError}</p>;
    }
    if (subscriptionOptions.length === 0) return null;
    return <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
      <div>
        <p className="text-xs font-bold text-emerald-950">Manual subscriptions</p>
        <p className="mt-1 text-[11px] leading-relaxed text-emerald-900">Pay each period yourself. The package price stays locked; cancel at the end of a paid period. Create a renewal within 7 days after a missed period.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {subscriptionOptions.map(period => {
          const deliveryLimit = period === 'week' ? 7 : 28;
          const eligible = selectedPackage.currency === 'KES'
            && Number.isInteger(selectedPackage.price_amount)
            && selectedPackage.delivery_days <= deliveryLimit;
          return <button
            key={period}
            type="button"
            onClick={() => onSubscribe(selectedPackage.tier, period)}
            disabled={!canRequest || !eligible}
            title={!eligible ? `Choose a whole-shilling KES package delivered within ${deliveryLimit} days.` : undefined}
            className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Subscribe {period === 'week' ? 'weekly' : 'monthly'} · {formatMarketplacePrice(selectedPackage.price_amount, selectedPackage.currency)}
          </button>;
        })}
      </div>
    </div>;
  };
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
  const relatedSource = discoveryLoaded ? discoveryRelated : relatedServices;
  const sellerServices = relatedSource.filter(candidate => {
    if (candidate.id === service.id) return false;
    if (service.seller_id && candidate.seller_id) return candidate.seller_id === service.seller_id;
    return Boolean(
      service.seller_name &&
      service.seller_name !== 'Freelancer' &&
      candidate.seller_name === service.seller_name
    );
  }).slice(0, 3);
  const similarServices = relatedSource
    .filter(candidate => candidate.id !== service.id && candidate.category === service.category)
    .slice(0, 5);
  const recommendedServices = discoveryLoaded ? discoveryRecommended
    .filter(candidate => candidate.id !== service.id)
    .slice(0, 3) : [];
  const serviceRating = marketplaceRating?.average_rating ?? Number(service.service_rating);
  const serviceReviewCount = marketplaceRating?.review_count ?? Number(service.service_review_count || 0);
  const hasServiceRating = Number.isFinite(serviceRating) && serviceRating > 0;
  const featuredReview = marketplaceReviews[0];
  const normalizedDescription = serviceDescription.replace(/\s+/g, ' ').trim();
  const serviceSummary = normalizedDescription.length > 320
    ? `${normalizedDescription.slice(0, 317).trimEnd()}…`
    : normalizedDescription;
  const sellerResponseTime = formatResponseTime(sellerProfile?.response_time_minutes ?? null);
  const shareService = async () => {
    const url = buildMarketplaceServiceUrl(service);
    setShareMessage('');
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: service.title, text: serviceDescription, url });
      } else {
        await navigator.clipboard.writeText(url);
        setShareMessage('Service link copied.');
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      console.error('Unable to share marketplace service:', error);
      setShareMessage('Could not share the service link from this browser.');
    }
  };

  const submitServiceReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reason = reportReason.trim();
    if (reason.length < 10 || reason.length > 1000) {
      setReportError('Enter a report reason between 10 and 1,000 characters.');
      return;
    }
    setIsSubmittingReport(true);
    setReportError('');
    setReportNotice('');
    try {
      await reportMarketplaceService(service.id, reason);
      setReportReason('');
      setIsReportFormOpen(false);
      setReportNotice('Your service report was submitted to the moderation team.');
    } catch (error) {
      console.error('Marketplace service report could not be submitted:', error);
      setReportError(error instanceof Error ? error.message : 'Your report could not be submitted. Please try again.');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  return (
    <div className="connectfy-service-gig-detail mx-auto w-full max-w-[1536px] px-4 pb-16 pt-5 sm:px-6 lg:px-8">
      {errorMessage && (
        <div role="alert" className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMessage}
        </div>
      )}

      <div className="service-detail-layout grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,480px)] xl:gap-12">
        <div className="service-detail-main min-w-0 space-y-10">
          <section className="service-detail-hero" aria-labelledby="gig-title">
            <nav aria-label="Breadcrumb" className="service-detail-breadcrumb">
              <button type="button" onClick={onBack}>Services</button>
              <span aria-hidden="true">/</span>
              <span>{service.category}</span>
              <span aria-hidden="true">/</span>
              <span className="service-detail-breadcrumb-current" aria-current="page">{service.title}</span>
            </nav>
            <h1 id="gig-title" className="service-detail-title">
              {service.title}
            </h1>
            <div className="service-detail-seller-row">
              {service.seller_avatar ? (
                <img src={service.seller_avatar} alt="" className="service-detail-seller-avatar" />
              ) : (
                <span className="service-detail-seller-avatar service-detail-seller-initial">
                  {(service.seller_name || 'F').slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="service-detail-seller-info">
                <div className="service-detail-seller-name">
                  <span>{service.seller_name || 'Freelancer'}</span>
                  <FreelancerTierBadge tier={service.seller_tier} />
                </div>
                <div className="service-detail-rating" aria-label={hasServiceRating ? `${serviceRating.toFixed(1)} out of 5${serviceReviewCount ? ` from ${serviceReviewCount} service reviews` : ''}` : 'New service'}>
                  {hasServiceRating ? (
                    <>
                      <span className="service-detail-rating-stars" aria-hidden="true">
                        {[1, 2, 3, 4, 5].map(value => (
                          <Star key={value} className={value <= Math.round(serviceRating) ? 'is-filled' : 'is-empty'} />
                        ))}
                      </span>
                      <strong>{serviceRating.toFixed(1)}</strong>
                      {serviceReviewCount > 0 && <a href="#reviews">({serviceReviewCount} reviews)</a>}
                    </>
                  ) : <span>New service</span>}
                </div>
              </div>
              <div className="service-detail-actions">
              {onToggleSaved && (
                <button
                  type="button"
                  onClick={onToggleSaved}
                  aria-pressed={isSaved}
                  aria-label={isSaved ? 'Remove from saved services' : 'Save service'}
                  className="service-detail-icon-button"
                >
                  <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>
              )}
              <button
                type="button"
                onClick={() => void shareService()}
                aria-label="Share service"
                className="service-detail-icon-button"
              >
                <Share2 className="h-4 w-4" />
              </button>
              </div>
            </div>
            {shareMessage && <p role="status" className="mt-2 text-xs text-slate-600">{shareMessage}</p>}
            {(canRequest || canMessage) && <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsReportFormOpen(value => !value);
                  setReportError('');
                  setReportNotice('');
                }}
                className="text-xs font-semibold text-slate-500 underline hover:text-rose-700"
              >
                Report this service
              </button>
              {reportNotice && <span role="status" className="text-xs text-emerald-700">{reportNotice}</span>}
            </div>}
            {isReportFormOpen && <form onSubmit={event => void submitServiceReport(event)} className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <label className="block text-xs font-bold text-slate-700">
                Why are you reporting this service?
                <textarea
                  required
                  minLength={10}
                  maxLength={1000}
                  rows={3}
                  value={reportReason}
                  onChange={event => setReportReason(event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                />
              </label>
              {reportError && <p role="alert" className="text-xs text-rose-700">{reportError}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={isSubmittingReport || reportReason.trim().length < 10} className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                  {isSubmittingReport ? 'Submitting...' : 'Submit report'}
                </button>
                <button type="button" onClick={() => setIsReportFormOpen(false)} disabled={isSubmittingReport} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">
                  Cancel
                </button>
              </div>
            </form>}

            {sellerProfile && <div className="service-detail-proof-row">
              <div>
                <strong>{sellerProfile.completed_order_count}</strong>
                <span>completed orders</span>
              </div>
              <div>
                <strong>{sellerProfile.availability_status === 'available' ? 'Available' : sellerProfile.availability_status === 'limited' ? 'Limited' : 'Unavailable'}</strong>
                <span>seller availability</span>
              </div>
              {sellerResponseTime && <div>
                <strong>{sellerResponseTime}</strong>
                <span>average response time</span>
              </div>}
              {sellerProfile.verified_identity && <div>
                <ShieldCheck aria-hidden="true" />
                <span>identity verified</span>
              </div>}
            </div>}
            <ServiceDetailMediaGallery key={service.id} service={service} />
          </section>

          <div className="service-detail-mobile-package rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:hidden">
            {renderPackageTabs('mobile-service-package-details')}
            <div id="mobile-service-package-details" role="tabpanel" className="flex items-center justify-between gap-4 pt-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">{selectedPackage.title} package</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{formatMarketplacePrice(selectedPackage.price_amount, selectedPackage.currency)}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600">
                <Clock className="h-4 w-4" />
                {selectedPackage.delivery_days} days
              </span>
            </div>
            <div className="mt-3"><ServicePackageDescription description={selectedPackage.description} compact /></div>
            <button
              type="button"
              onClick={() => onRequest(selectedPackage.tier)}
              disabled={!canRequest}
              className="service-gig-order-button mt-4 w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {requestLabel}
            </button>
            {canMessage && <button
              type="button"
              onClick={onMessageSeller}
              disabled={isMessaging}
              className="service-detail-contact-button mt-2 w-full"
            >
              <MessageCircle aria-hidden="true" />
              Contact freelancer
            </button>}
            <p className="mt-2 text-center text-xs text-slate-500">Request first · Pay from Orders after confirming details</p>
            <div className="mt-3">{renderSubscriptionOptions()}</div>
          </div>

          <section id="service-summary" aria-labelledby="service-summary-title" className="scroll-mt-24">
            <details className="service-detail-summary-card" open>
              <summary className="service-detail-summary-heading">
                <span className="service-detail-summary-icon"><Sparkles aria-hidden="true" /></span>
                <span id="service-summary-title">Service summary</span>
                <Info aria-hidden="true" className="service-detail-summary-info" />
                <ChevronDown aria-hidden="true" className="service-detail-summary-chevron" />
              </summary>
              <p className="service-detail-summary-copy">
                {serviceSummary || 'The freelancer has not added a service description yet.'}
              </p>
              <dl className="service-detail-summary-facts">
                <div>
                  <dt>Category</dt>
                  <dd>{service.category}</dd>
                </div>
                <div>
                  <dt>Delivery estimate</dt>
                  <dd>{service.delivery_days} days</dd>
                </div>
                <div>
                  <dt>Starting price</dt>
                  <dd>{formatMarketplacePrice(service.price_amount, service.currency)}</dd>
                </div>
                <div>
                  <dt>Packages</dt>
                  <dd>{packages.length} available</dd>
                </div>
              </dl>
            </details>
          </section>

          {!reviewsLoading && featuredReview && (
            <section className="service-detail-review-spotlight" aria-labelledby="review-spotlight-title">
              <div className="service-detail-section-heading">
                <h2 id="review-spotlight-title">What buyers say</h2>
                <a href="#reviews">See all reviews</a>
              </div>
              <article className="service-detail-review-card">
                <div className="service-detail-review-meta">
                  <strong>Verified buyer</strong>
                  <span className="service-detail-review-stars" aria-label={`${featuredReview.rating} out of 5 stars`}>
                    {'★'.repeat(featuredReview.rating)}
                    <span>{'★'.repeat(5 - featuredReview.rating)}</span>
                  </span>
                  <time dateTime={featuredReview.created_at}>
                    {new Date(featuredReview.created_at).toLocaleDateString()}
                  </time>
                </div>
                <p>{featuredReview.review_body}</p>
              </article>
            </section>
          )}

          <section id="about" aria-labelledby="about-title" className="service-detail-about scroll-mt-24 border-b border-slate-200 pb-8">
            <h2 id="about-title" className="text-xl font-bold text-slate-900">About this service</h2>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-700">
              {serviceDescription || 'The freelancer has not added a service description yet.'}
            </p>
          </section>

          <section id="seller" aria-labelledby="seller-title" className="service-detail-seller-section scroll-mt-24 border-b border-slate-200 pb-8">
            <h2 id="seller-title" className="text-xl font-bold text-slate-900">
              Get to know {service.seller_name || 'the freelancer'}
            </h2>
            <article className="service-detail-seller-card">
              <div className="service-detail-seller-card-header">
                {service.seller_avatar ? (
                  <img src={service.seller_avatar} alt="" className="service-detail-seller-card-avatar" />
                ) : (
                  <span className="service-detail-seller-card-avatar service-detail-seller-initial">
                    {(service.seller_name || 'F').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="service-detail-seller-card-identity">
                  <div className="service-detail-seller-name">
                    <h3>{service.seller_name || 'Freelancer'}</h3>
                    <FreelancerTierBadge tier={service.seller_tier} />
                  </div>
                  {sellerProfile?.headline && <p>{sellerProfile.headline}</p>}
                  <FreelancerExperienceRating
                    rating={service.seller_experience_rating}
                    reviewCount={service.seller_experience_review_count}
                  />
                </div>
                {canMessage && <button
                  type="button"
                  onClick={onMessageSeller}
                  disabled={isMessaging}
                  className="service-detail-contact-button"
                >
                  <MessageCircle aria-hidden="true" />
                  Contact freelancer
                </button>}
              </div>
              <div className="service-detail-seller-card-body">
                <p className="service-detail-seller-specialty">Independent freelancer · {service.category}</p>
                {sellerProfile?.biography && <p className="service-detail-seller-biography">{sellerProfile.biography}</p>}
                {sellerProfile && <div className="service-detail-seller-badges">
                  <span>{sellerProfile.seller_level}</span>
                  {sellerProfile.verified_identity && <span><ShieldCheck aria-hidden="true" /> Identity verified</span>}
                  {sellerProfile.verified_skills && <span><CheckCircle2 aria-hidden="true" /> Skills verified</span>}
                </div>}
                {(sellerProfile?.skills?.length || 0) > 0 && <div className="service-detail-seller-skills" aria-label="Seller skills">
                  {(sellerProfile?.skills || []).map(skill => <span key={skill}>{skill}</span>)}
                </div>}
              </div>
              {sellerProfile?.work_experience?.length ? (
                <div className="service-detail-work-experience">
                  <h3>Work experience</h3>
                  <div>
                    {sellerProfile.work_experience.map((experience, index) => (
                      <article key={`${experience.start_date}-${experience.company}-${index}`}>
                        <h4>{experience.title}</h4>
                        <p>{experience.company}{experience.location ? ` · ${experience.location}` : ''}</p>
                        <span>{formatWorkDate(experience.start_date)} – {experience.is_current ? 'Present' : formatWorkDate(experience.end_date)}</span>
                        {experience.description && <p>{experience.description}</p>}
                      </article>
                    ))}
                  </div>
                </div>
              ) : null}
              {availabilityError && <p role="alert" className="mt-4 text-xs text-amber-700">{availabilityError}</p>}
              {sellerAvailability && <div className="service-detail-availability">
                <h3>Weekly availability</h3>
                <p>Times shown in {sellerAvailability.timezone || 'seller-local time (time zone not provided)'}. This schedule does not reserve appointments.</p>
                {sellerAvailability.weekly_schedule.length > 0
                  ? <ul>
                    {sellerAvailability.weekly_schedule.map(window => <li key={window.weekday}>
                      {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][window.weekday]}: {window.start_time}–{window.end_time}
                    </li>)}
                  </ul>
                  : <p>No weekly hours shared.</p>}
                {sellerAvailability.time_off_dates.length > 0 && <p>Time off: {sellerAvailability.time_off_dates.map(date => new Date(`${date}T00:00:00`).toLocaleDateString()).join(', ')}</p>}
                {sellerAvailability.availability_status === 'unavailable' && <p className="font-semibold text-amber-800">This freelancer is currently marked unavailable.</p>}
              </div>}
            </article>
          </section>

          <section id="portfolio" aria-labelledby="portfolio-title" className="service-detail-portfolio-section scroll-mt-24 border-b border-slate-200 pb-8">
            <h2 id="portfolio-title" className="text-xl font-bold text-slate-900">My Portfolio</h2>
            {sellerProfile?.portfolio?.length ? (
              <div className="service-detail-portfolio-grid">
                {sellerProfile.portfolio.map((item, index) => {
                  const portfolioItem = item as { title?: string; url?: string; description?: string };
                  const safeUrl = portfolioItem.url && /^https?:\/\//i.test(portfolioItem.url) ? portfolioItem.url : null;
                  return (
                    <article key={`${portfolioItem.title || 'portfolio'}-${index}`} className="service-detail-portfolio-card">
                      <span className="service-detail-portfolio-label">Featured work</span>
                      <h3>{portfolioItem.title || 'Portfolio project'}</h3>
                      {portfolioItem.description && <p>{portfolioItem.description}</p>}
                      {safeUrl && <a href={safeUrl} target="_blank" rel="noopener noreferrer nofollow">View project</a>}
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-6 text-sm text-slate-600">
                Portfolio examples are not attached to this freelancer profile yet.
              </p>
            )}
          </section>

          <section id="packages" aria-labelledby="packages-title" className="service-detail-package-comparison scroll-mt-24 border-b border-slate-200 pb-8">
            <div className="service-detail-section-heading">
              <h2 id="packages-title">Compare packages</h2>
              <span>Choose the option that fits your project</span>
            </div>
            <div className="service-detail-package-table-scroll">
              <table>
                <caption className="sr-only">Available service packages, pricing, delivery time, and details</caption>
                <thead>
                  <tr>
                    <th scope="col">Package</th>
                    {packages.map(servicePackage => (
                      <th key={servicePackage.tier} scope="col">
                        <span>{servicePackage.title}</span>
                        <strong>{formatMarketplacePrice(servicePackage.price_amount, servicePackage.currency)}</strong>
                        <button
                          type="button"
                          aria-pressed={selectedPackageTier === servicePackage.tier}
                          onClick={() => setSelectedPackageTier(servicePackage.tier)}
                        >
                          {selectedPackageTier === servicePackage.tier ? 'Selected' : 'Choose package'}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Delivery</th>
                    {packages.map(servicePackage => <td key={servicePackage.tier}>{servicePackage.delivery_days} days</td>)}
                  </tr>
                  <tr>
                    <th scope="row">Details</th>
                    {packages.map(servicePackage => (
                      <td key={servicePackage.tier}>
                        <ServicePackageDescription description={servicePackage.description} />
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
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
          {discoveryError && discoveryLoaded && (
            <p role="alert" className="text-sm text-rose-700">Service recommendations: {discoveryError}</p>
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
                <p className="mt-3 text-sm leading-6 text-slate-600">No. Trainluna currently sends unpaid requests only. A request does not reserve the freelancer or authorize work.</p>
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

          <section id="reviews" aria-labelledby="reviews-title" className="service-detail-reviews scroll-mt-24 border-b border-slate-200 pb-8">
            <div className="service-detail-section-heading">
              <h2 id="reviews-title">Reviews for this service</h2>
              {marketplaceRating?.review_count ? <span>{marketplaceRating.review_count} verified reviews</span> : null}
            </div>
            {reviewsLoading ? <div className="mt-4 rounded-xl bg-slate-50 px-5 py-6 text-sm text-slate-500">Loading verified reviews…</div> : marketplaceReviews.length === 0 ? <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-6"><p className="text-sm font-semibold text-slate-800">No marketplace reviews yet</p><p className="mt-1 text-sm text-slate-600">Only buyers with completed orders can review this service.</p></div> : <div className="mt-4 space-y-4">
              <div className="service-detail-review-summary">
                <strong>{marketplaceRating?.average_rating?.toFixed(1)}</strong>
                <span aria-hidden="true">★★★★★</span>
                <span>{marketplaceRating?.review_count} verified review{marketplaceRating?.review_count === 1 ? '' : 's'}</span>
              </div>
              {marketplaceReviews.map(review => <article key={review.id} className="service-detail-review-item">
                <div className="service-detail-review-meta">
                  <strong>Verified buyer</strong>
                  <span className="service-detail-review-stars" aria-label={`${review.rating} out of 5 stars`}>
                    {'★'.repeat(review.rating)}<span>{'★'.repeat(5 - review.rating)}</span>
                  </span>
                  <time dateTime={review.created_at}>{new Date(review.created_at).toLocaleDateString()}</time>
                </div>
                <p>{review.review_body}</p>
                {review.reply && <div className="service-detail-review-reply"><strong>Seller reply</strong><p>{review.reply.reply_body}</p></div>}
              </article>)}
            </div>}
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

        <aside className="service-detail-sidebar hidden min-w-0 lg:sticky lg:top-[120px] lg:block">
          <div className="service-detail-package-card overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {renderPackageTabs('desktop-service-package-details')}
            <div className="space-y-4 p-5">
              <div id="desktop-service-package-details" role="tabpanel" className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{selectedPackage.title} package</p>
                    <p className="mt-2 text-3xl font-semibold text-slate-900">{formatMarketplacePrice(selectedPackage.price_amount, selectedPackage.currency)}</p>
                  </div>
                  <span className="service-detail-delivery-pill">
                    <Clock aria-hidden="true" />
                    {selectedPackage.delivery_days}-day delivery
                  </span>
                </div>
                <ServicePackageDescription description={selectedPackage.description} compact />
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  Request first, confirm details with the freelancer
                </div>
                <button
                  type="button"
                  onClick={() => onRequest(selectedPackage.tier)}
                  disabled={!canRequest}
                  className="service-gig-order-button w-full rounded-lg bg-[#222325] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#404145] disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {requestLabel}
                </button>
                {canMessage && <button
                  type="button"
                  onClick={onMessageSeller}
                  disabled={isMessaging}
                  className="service-detail-contact-button w-full"
                >
                  <MessageCircle aria-hidden="true" />
                  Contact freelancer
                </button>}
              </div>
              {renderSubscriptionOptions()}
              <div className="service-gig-payment-overlay" role="note">
                <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Payment is collected only when you pay the order. An unpaid request does not reserve the freelancer or authorize work.</span>
              </div>
            </div>
          </div>
          {canMessage && <div className="service-detail-custom-scope">
            <h2>Need a custom scope?</h2>
            <p>Discuss your requirements with the freelancer before you send a request.</p>
            <button type="button" onClick={onMessageSeller} disabled={isMessaging}>
              <MessageCircle aria-hidden="true" />
              Discuss your project
            </button>
          </div>}
        </aside>
      </div>

    </div>
  );
};
