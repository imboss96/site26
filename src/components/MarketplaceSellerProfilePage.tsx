import React, { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, Globe, LoaderCircle, MapPin, MessageCircle, Search, Send, Star } from 'lucide-react';
import {
  fetchPublicMarketplaceSellerProfile,
  fetchPublicMarketplaceSellerRecommendations,
  fetchPublicMarketplaceSellerRating,
  fetchPublicMarketplaceSellerReviews,
  fetchPublicMarketplaceSellerServices,
  FreelancerService,
  getCurrentMarketplaceUserId,
  getServiceMedia,
  PublicMarketplaceSellerRecommendation,
  PublicMarketplaceSellerProfile,
  PublicMarketplaceSellerRating,
  PublicMarketplaceSellerReview,
  PublicSellerReviewSort,
  submitMarketplaceSellerRecommendation
} from '../lib/freelancerMarketplaceService';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';
import { FreelancerExperienceRating, FreelancerTierBadge } from './FreelancerExperienceRating';

type Tab = 'about' | 'services' | 'portfolio' | 'experience' | 'reviews' | 'recommendations';

type Props = {
  target: { slug?: string; sellerId?: string };
  onBack: () => void;
  onSelectService: (service: FreelancerService) => void;
  onContact: (serviceId: string) => void;
  onLogin: () => void;
  onResolved?: (profile: PublicMarketplaceSellerProfile) => void;
};

const REVIEW_PAGE_SIZE = 5;
const BIO_PREVIEW_LENGTH = 420;
const SKILL_PREVIEW_COUNT = 8;

const availabilityLabels: Record<PublicMarketplaceSellerProfile['availability_status'], string> = {
  available: 'Available for work',
  limited: 'Limited availability',
  unavailable: 'Currently unavailable'
};

const formatResponseTime = (minutes: number | null) => {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} hour${hours === 1 ? '' : 's'}` : `${Math.round(hours / 24)} day(s)`;
};

const getLocalTime = (timezone: string | null) => {
  if (!timezone) return null;
  try {
    return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZone: timezone }).format(new Date());
  } catch {
    return null;
  }
};

const toNumber = (value: number | string | null | undefined) => Number(value ?? 0) || 0;
const formatWorkDate = (value: string | null) => value
  ? new Date(`${value}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  : 'Present';

const Stars: React.FC<{ rating: number; size?: number }> = ({ rating, size = 14 }) => (
  <span className="inline-flex items-center gap-0.5 text-slate-900" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map(value => (
      <Star key={value} size={size} className={value <= Math.round(rating) ? 'fill-current' : 'text-slate-300'} aria-hidden="true" />
    ))}
  </span>
);

export const MarketplaceSellerProfilePage: React.FC<Props> = ({ target, onBack, onSelectService, onContact, onLogin, onResolved }) => {
  const [profile, setProfile] = useState<PublicMarketplaceSellerProfile | null>(null);
  const [services, setServices] = useState<FreelancerService[]>([]);
  const [rating, setRating] = useState<PublicMarketplaceSellerRating | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('about');
  const [isCompact, setIsCompact] = useState(false);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [skillsExpanded, setSkillsExpanded] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  const [reviews, setReviews] = useState<PublicMarketplaceSellerReview[]>([]);
  const [reviewTotal, setReviewTotal] = useState(0);
  const [reviewSearch, setReviewSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [reviewSort, setReviewSort] = useState<PublicSellerReviewSort>('newest');
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [recommendations, setRecommendations] = useState<PublicMarketplaceSellerRecommendation[]>([]);
  const [isLoadingRecommendations, setIsLoadingRecommendations] = useState(false);
  const [recommendationsError, setRecommendationsError] = useState('');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isCheckingRecommendationUser, setIsCheckingRecommendationUser] = useState(false);
  const [recommendationRelationship, setRecommendationRelationship] = useState('');
  const [recommenderTitle, setRecommenderTitle] = useState('');
  const [recommenderCompany, setRecommenderCompany] = useState('');
  const [recommendationText, setRecommendationText] = useState('');
  const [recommendationFormError, setRecommendationFormError] = useState('');
  const [recommendationSubmitted, setRecommendationSubmitted] = useState(false);
  const [isSubmittingRecommendation, setIsSubmittingRecommendation] = useState(false);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    fetchPublicMarketplaceSellerProfile(target)
      .then(async result => {
        if (!active) return;
        if (!result) {
          setProfile(null);
          setError('This freelancer profile is not available.');
          return;
        }
        const [sellerServices, sellerRating] = await Promise.all([
          fetchPublicMarketplaceSellerServices(result.seller_id),
          fetchPublicMarketplaceSellerRating(result.seller_id)
        ]);
        if (!active) return;
        setProfile(result);
        setServices(sellerServices);
        setRating(sellerRating);
        onResolved?.(result);
      })
      .catch(loadError => {
        console.error('Unable to load the freelancer profile:', loadError);
        if (active) setError('This freelancer profile could not be loaded. Please try again.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
    // onResolved only updates the address bar, so it must not retrigger loading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.slug, target.sellerId]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const observer = new IntersectionObserver(([entry]) => setIsCompact(!entry.isIntersecting), {
      rootMargin: '-140px 0px 0px 0px'
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, [profile]);

  const sellerId = profile?.seller_id;
  useEffect(() => {
    setRecommendations([]);
    setCurrentUserId(null);
    setRecommendationSubmitted(false);
    setRecommendationFormError('');
    setRecommendationRelationship('');
    setRecommenderTitle('');
    setRecommenderCompany('');
    setRecommendationText('');
  }, [sellerId]);

  useEffect(() => {
    if (!sellerId || tab !== 'reviews') return;
    let active = true;
    setIsLoadingReviews(true);
    setReviewError('');
    fetchPublicMarketplaceSellerReviews(sellerId, { search: appliedSearch, sort: reviewSort, limit: REVIEW_PAGE_SIZE })
      .then(result => {
        if (!active) return;
        setReviews(result.reviews);
        setReviewTotal(result.totalCount);
      })
      .catch(loadError => {
        console.error('Unable to load seller reviews:', loadError);
        if (active) setReviewError('Reviews could not be loaded. Please try again.');
      })
      .finally(() => {
        if (active) setIsLoadingReviews(false);
      });
    return () => {
      active = false;
    };
  }, [sellerId, tab, appliedSearch, reviewSort]);

  useEffect(() => {
    if (!sellerId || tab !== 'recommendations') return;
    let active = true;
    setIsLoadingRecommendations(true);
    setRecommendationsError('');
    fetchPublicMarketplaceSellerRecommendations(sellerId)
      .then(result => {
        if (active) setRecommendations(result);
      })
      .catch(loadError => {
        console.error('Unable to load seller recommendations:', loadError);
        if (active) setRecommendationsError('Recommendations could not be loaded. Please try again.');
      })
      .finally(() => {
        if (active) setIsLoadingRecommendations(false);
      });

    setIsCheckingRecommendationUser(true);
    getCurrentMarketplaceUserId()
      .then(userId => {
        if (active) setCurrentUserId(userId);
      })
      .catch(loadError => {
        console.error('Unable to check recommendation sign-in status:', loadError);
        if (active) setRecommendationFormError('Sign-in status could not be checked. Please refresh and try again.');
      })
      .finally(() => {
        if (active) setIsCheckingRecommendationUser(false);
      });
    return () => {
      active = false;
    };
  }, [sellerId, tab]);

  const handleRecommendationSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sellerId) return;
    setIsSubmittingRecommendation(true);
    setRecommendationFormError('');
    try {
      await submitMarketplaceSellerRecommendation({
        sellerId,
        recommenderTitle,
        company: recommenderCompany,
        relationship: recommendationRelationship,
        recommendationText
      });
      setRecommendationSubmitted(true);
      setRecommendationText('');
    } catch (submitError) {
      console.error('Unable to submit seller recommendation:', submitError);
      setRecommendationFormError(submitError instanceof Error
        ? submitError.message
        : 'Your recommendation could not be submitted. Please try again.');
    } finally {
      setIsSubmittingRecommendation(false);
    }
  };

  const showMoreReviews = async () => {
    if (!sellerId) return;
    setIsLoadingReviews(true);
    setReviewError('');
    try {
      const result = await fetchPublicMarketplaceSellerReviews(sellerId, {
        search: appliedSearch, sort: reviewSort, limit: REVIEW_PAGE_SIZE, offset: reviews.length
      });
      setReviews(current => [...current, ...result.reviews]);
      setReviewTotal(result.totalCount);
    } catch (loadError) {
      console.error('Unable to load more seller reviews:', loadError);
      setReviewError('More reviews could not be loaded. Please try again.');
    } finally {
      setIsLoadingReviews(false);
    }
  };

  if (isLoading) {
    return <div className="landing-container flex items-center gap-2 py-24 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading profile…</div>;
  }
  if (!profile) {
    return (
      <div className="landing-container py-24">
        <button type="button" onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700"><ArrowLeft size={16} /> Back</button>
        <p role="alert" className="text-slate-700">{error || 'This freelancer profile is not available.'}</p>
      </div>
    );
  }

  const contactServiceId = services[0]?.id;
  const firstName = profile.seller_name.trim().split(/\s+/)[0] || 'this freelancer';
  const displayName = profile.seller_name.trim() || 'Freelancer';
  const reviewCount = rating?.review_count ?? 0;
  const averageRating = rating?.average_rating ?? null;
  const responseTime = formatResponseTime(profile.response_time_minutes);
  const localTime = getLocalTime(profile.timezone);
  const languages = profile.languages.filter(item => item.language);
  const portfolioItems = profile.portfolio.filter(item => item.title);
  const biography = profile.biography.trim();
  const isLongBio = biography.length > BIO_PREVIEW_LENGTH;
  const visibleSkills = skillsExpanded ? profile.skills : profile.skills.slice(0, SKILL_PREVIEW_COUNT);
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'about', label: 'About Me' },
    { id: 'services', label: 'Services' },
    { id: 'portfolio', label: 'Portfolio' },
    { id: 'experience', label: 'Work Experience' },
    { id: 'reviews', label: 'Reviews' },
    { id: 'recommendations', label: 'Recommendations' }
  ];

  const contactButton = (
    <button
      type="button"
      disabled={!contactServiceId}
      onClick={() => contactServiceId && onContact(contactServiceId)}
      className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Send size={16} aria-hidden="true" /> Contact me
    </button>
  );

  const avatar = (size: string, text: string) => profile.seller_avatar
    ? <img src={profile.seller_avatar} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
    : <span aria-hidden="true" className={`${size} ${text} flex shrink-0 items-center justify-center rounded-full bg-[#f0f0f0] font-bold text-[#74767e]`}>{profile.seller_name.trim().slice(0, 1).toUpperCase()}</span>;

  const ratingLine = (
    <FreelancerExperienceRating
      rating={profile.experience_rating}
      reviewCount={profile.experience_review_count}
    />
  );

  const stickyTop = 'var(--landing-topbar-height, 88px)';

  return (
    <div className="marketplace-seller-profile pb-24">
      <div className="landing-container pt-2">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-950"><ArrowLeft size={16} aria-hidden="true" /> Back</button>
      </div>

      <header ref={headerRef} className="landing-container grid gap-6 py-5 lg:grid-cols-[1fr_420px]">
        <div className="flex flex-col gap-5 sm:flex-row">
          {avatar('h-28 w-28 sm:h-36 sm:w-36', 'text-4xl')}
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-2xl font-extrabold text-slate-900">
              <span className="min-w-0 break-words">{displayName}</span>
              <span className="text-base font-normal text-slate-500">@{profile.public_slug}</span>
              {(profile.verified_identity || profile.verified_skills) && <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-800">Verified</span>}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {ratingLine}
              <FreelancerTierBadge tier={profile.seller_tier} />
              {profile.completed_order_count > 0 && <span className="text-slate-600">{profile.completed_order_count} completed order{profile.completed_order_count === 1 ? '' : 's'}</span>}
            </div>
            {profile.headline && <p className="mt-3 text-slate-800">{profile.headline}</p>}
            {profile.hourly_rate_kes !== null && (
              <p className="mt-3 inline-flex items-baseline gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
                <span className="font-medium">Hourly rate</span>
                <strong className="text-base">KES {Number(profile.hourly_rate_kes).toLocaleString()}/hr</strong>
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-700">
              {profile.country && <span className="inline-flex items-center gap-1.5"><MapPin size={15} aria-hidden="true" />{profile.country}</span>}
              {languages.length > 0 && <span className="inline-flex items-center gap-1.5"><Globe size={15} aria-hidden="true" />{languages.map(item => item.language).join(', ')}</span>}
            </div>
          </div>
        </div>

        <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm" aria-label={`Contact ${profile.seller_name}`}>
          <div className="flex items-center gap-3">
            {avatar('h-11 w-11', 'text-base')}
            <div className="min-w-0">
              <p className="break-words font-bold text-slate-900">{displayName}</p>
              <p className="text-sm text-slate-500">{availabilityLabels[profile.availability_status]}{localTime ? ` • ${localTime} local time` : ''}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-col">{contactButton}</div>
          {responseTime && <p className="mt-3 text-center text-sm text-slate-500">Average response time: {responseTime}</p>}
        </aside>
      </header>

      <div
        className="sticky z-30 border-b border-slate-200 bg-white"
        style={{ top: stickyTop }}
      >
        <div className="landing-container">
          {isCompact && (
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2">
              <div className="flex min-w-0 items-center gap-3">
                {avatar('h-9 w-9', 'text-sm')}
                <div className="min-w-0">
                  <p className="break-words text-sm font-bold text-slate-900">{displayName}</p>
                  <div className="text-xs">{ratingLine}</div>
                </div>
              </div>
              {contactButton}
            </div>
          )}
          <div role="tablist" aria-label="Profile sections" className="flex gap-6 overflow-x-auto">
            {tabs.map(item => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`-mb-px whitespace-nowrap border-b-2 py-3 text-base font-semibold transition ${tab === item.id ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="landing-container py-8" role="tabpanel">
        {tab === 'about' && (
          <div className="max-w-4xl space-y-8">
            {biography && (
              <section>
                <h2 className="mb-2 text-lg font-bold text-slate-900">About me</h2>
                <p className="whitespace-pre-wrap leading-relaxed text-slate-700">
                  {isLongBio && !bioExpanded ? `${biography.slice(0, BIO_PREVIEW_LENGTH).trimEnd()}… ` : biography}
                  {isLongBio && <button type="button" className="font-semibold underline" onClick={() => setBioExpanded(expanded => !expanded)}>{bioExpanded ? ' Show less' : 'Read more'}</button>}
                </p>
              </section>
            )}
            {profile.skills.length > 0 && (
              <section>
                <h2 className="mb-3 text-lg font-bold text-slate-900">Skills</h2>
                <div className="flex flex-wrap gap-2">
                  {visibleSkills.map(skill => <span key={skill} className="rounded-full border border-slate-300 px-4 py-1.5 text-sm text-slate-800">{skill}</span>)}
                  {!skillsExpanded && profile.skills.length > SKILL_PREVIEW_COUNT && (
                    <button type="button" className="px-1 text-sm font-bold underline" onClick={() => setSkillsExpanded(true)}>+{profile.skills.length - SKILL_PREVIEW_COUNT}</button>
                  )}
                </div>
              </section>
            )}
            {languages.length > 0 && (
              <section>
                <h2 className="mb-3 text-lg font-bold text-slate-900">Languages</h2>
                <ul className="space-y-1 text-slate-700">
                  {languages.map(item => <li key={item.language}>{item.language}{item.proficiency ? <span className="text-slate-500"> — {item.proficiency}</span> : null}</li>)}
                </ul>
              </section>
            )}
            {profile.certifications.filter(item => item.name).length > 0 && (
              <section>
                <h2 className="mb-3 text-lg font-bold text-slate-900">Certifications</h2>
                <ul className="space-y-2 text-slate-700">
                  {profile.certifications.filter(item => item.name).map(item => (
                    <li key={`${item.name}-${item.issuer || ''}`}>
                      <span className="font-semibold">{item.name}</span>{item.issuer ? <span className="text-slate-500"> · {item.issuer}</span> : null}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!biography && profile.skills.length === 0 && languages.length === 0 && (
              <section>
                <h2 className="mb-2 text-lg font-bold text-slate-900">About me</h2>
                <p className="text-slate-500">{firstName} hasn't added an introduction or skills yet.</p>
              </section>
            )}
            {services.length > 0 && (
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900">See my services</h2>
                  {services.length > 2 && <button type="button" className="text-sm font-semibold underline" onClick={() => setTab('services')}>View all {services.length}</button>}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {services.slice(0, 2).map(service => <ServiceCard key={service.id} service={service} onSelect={onSelectService} />)}
                </div>
              </section>
            )}
          </div>
        )}

        {tab === 'services' && (
          <section>
            <h2 className="mb-4 text-2xl font-extrabold text-slate-900">See my services</h2>
            {services.length ? (
              <div className="grid gap-5 md:grid-cols-2">
                {services.map(service => <ServiceCard key={service.id} service={service} onSelect={onSelectService} />)}
              </div>
            ) : <p className="text-slate-500">No published services right now.</p>}
          </section>
        )}

        {tab === 'portfolio' && (
          <section className="max-w-4xl">
            <h2 className="mb-4 text-2xl font-extrabold text-slate-900">Portfolio</h2>
            {portfolioItems.length ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {portfolioItems.map(item => {
                  const safeUrl = item.url && /^https?:\/\//i.test(item.url) ? item.url : null;
                  return (
                    <article key={`${item.title}-${item.url || ''}`} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="font-bold text-slate-900">{item.title}</h3>
                      {item.description && <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>}
                      {safeUrl && (
                        <a href={safeUrl} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline">
                          View project <ExternalLink size={14} aria-hidden="true" />
                        </a>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : <p className="text-slate-500">No portfolio projects have been shared yet.</p>}
          </section>
        )}

        {tab === 'experience' && (
          <section className="max-w-4xl">
            <h2 className="mb-4 text-2xl font-extrabold text-slate-900">Work Experience</h2>
            {profile.work_experience.length ? (
              <div className="space-y-4">
                {profile.work_experience.map((experience, index) => (
                  <article key={`${experience.start_date}-${experience.company}-${index}`} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="font-bold text-slate-900">{experience.title}</h3>
                    <p className="mt-1 text-sm font-medium text-slate-700">
                      {experience.company}{experience.location ? ` · ${experience.location}` : ''}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {formatWorkDate(experience.start_date)} – {experience.is_current ? 'Present' : formatWorkDate(experience.end_date)}
                    </p>
                    {experience.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{experience.description}</p>}
                  </article>
                ))}
              </div>
            ) : <p className="text-slate-500">No work experience has been shared yet.</p>}
          </section>
        )}

        {tab === 'reviews' && (
          <section>
            <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{reviewCount.toLocaleString()} Review{reviewCount === 1 ? '' : 's'}</h2>
                {rating && reviewCount > 0 && (
                  <ul className="mt-3 space-y-2">
                    {([[5, rating.five_star], [4, rating.four_star], [3, rating.three_star], [2, rating.two_star], [1, rating.one_star]] as const).map(([stars, count]) => (
                      <li key={stars} className="flex items-center gap-3 text-sm">
                        <span className="w-14 text-slate-700">{stars} Star{stars === 1 ? '' : 's'}</span>
                        <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                          <span className="block h-full rounded-full bg-slate-900" style={{ width: `${reviewCount ? (count / reviewCount) * 100 : 0}%` }} />
                        </span>
                        <span className="w-10 text-right text-slate-500">({count})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {averageRating !== null && reviewCount > 0 && (
                <div className="flex items-start gap-2 lg:justify-end">
                  <Stars rating={averageRating} size={18} />
                  <span className="font-bold text-slate-900">{averageRating.toFixed(1)}</span>
                </div>
              )}
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6">
              <form
                role="search"
                onSubmit={(event: FormEvent) => { event.preventDefault(); setAppliedSearch(reviewSearch); }}
                className="flex"
              >
                <input
                  aria-label="Search reviews"
                  value={reviewSearch}
                  onChange={event => setReviewSearch(event.target.value)}
                  placeholder="Search reviews"
                  className="w-56 rounded-l-lg border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-slate-900 sm:w-72"
                />
                <button type="submit" aria-label="Search reviews" className="rounded-r-lg bg-slate-900 px-4 text-white"><Search size={16} /></button>
              </form>
              <label className="text-sm text-slate-600">
                Sort by{' '}
                <select
                  value={reviewSort}
                  onChange={event => setReviewSort(event.target.value as PublicSellerReviewSort)}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 font-semibold text-slate-900"
                >
                  <option value="newest">Most recent</option>
                  <option value="highest">Highest rated</option>
                  <option value="lowest">Lowest rated</option>
                </select>
              </label>
            </div>

            {reviewError && <p role="alert" className="mt-4 text-sm text-rose-700">{reviewError}</p>}
            <p className="mt-4 text-sm text-slate-500">
              {reviewTotal > 0 ? `1-${reviews.length} out of ${reviewTotal.toLocaleString()} review${reviewTotal === 1 ? '' : 's'}` : isLoadingReviews ? 'Loading reviews…' : 'No reviews found.'}
            </p>
            <div className="mt-4 space-y-4">
              {reviews.map(review => (
                <article key={review.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-700 font-bold text-white">{review.reviewer_name.slice(0, 1).toUpperCase()}</span>
                    <div>
                      <p className="font-bold text-slate-900">{review.reviewer_name}</p>
                      {review.reviewer_country && <p className="text-sm text-slate-500">{review.reviewer_country}</p>}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 text-sm">
                    <Stars rating={review.rating} />
                    <span className="font-bold">{review.rating}</span>
                    <span className="text-slate-500">· {new Date(review.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-slate-700">{review.review_body}</p>
                  {review.service_title && <p className="mt-2 text-xs font-semibold text-slate-500">Service: {review.service_title}</p>}
                  {review.reply_body && (
                    <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                      <p className="mb-1 font-bold text-slate-900">Response from {firstName}</p>
                      <p className="whitespace-pre-wrap">{review.reply_body}</p>
                    </div>
                  )}
                </article>
              ))}
            </div>
            {reviews.length < reviewTotal && (
              <button
                type="button"
                disabled={isLoadingReviews}
                onClick={() => void showMoreReviews()}
                className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-400 px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-60"
              >
                {isLoadingReviews && <LoaderCircle className="h-4 w-4 animate-spin" />} Show More Reviews
              </button>
            )}
          </section>
        )}

        {tab === 'recommendations' && (
          <section className="max-w-4xl">
            <h2 className="mb-4 text-2xl font-extrabold text-slate-900">Recommendations</h2>
            {recommendationsError && <p role="alert" className="mb-4 text-sm text-rose-700">{recommendationsError}</p>}
            {isLoadingRecommendations ? (
              <p className="flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading recommendations…</p>
            ) : recommendations.length ? (
              <div className="space-y-4">
                {recommendations.map(recommendation => (
                  <article key={recommendation.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <p className="text-sm leading-relaxed text-slate-700">“{recommendation.recommendation_text}”</p>
                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <p className="font-bold text-slate-900">{recommendation.recommender_name}</p>
                      {(recommendation.recommender_title || recommendation.company) && (
                        <p className="mt-0.5 text-sm text-slate-600">
                          {[recommendation.recommender_title, recommendation.company].filter(Boolean).join(' at ')}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-slate-500">
                        {recommendation.relationship} · Member-submitted, approved by the freelancer
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            ) : !isLoadingRecommendations && !recommendationsError && <p className="text-slate-500">No recommendations have been shared yet.</p>}

            <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-lg font-bold text-slate-900">Recommend {firstName}</h3>
              <p className="mt-1 text-sm text-slate-600">
                Recommendations are submitted by signed-in members and only appear after the freelancer approves them.
              </p>
              {recommendationFormError && <p role="alert" className="mt-4 text-sm text-rose-700">{recommendationFormError}</p>}
              {recommendationSubmitted ? (
                <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
                  Your recommendation was submitted and is waiting for the freelancer’s approval.
                </p>
              ) : isCheckingRecommendationUser ? (
                <p className="mt-4 flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" /> Checking sign-in…</p>
              ) : !currentUserId ? (
                <button type="button" onClick={onLogin} className="mt-4 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700">
                  Sign in to recommend
                </button>
              ) : currentUserId === profile.seller_id ? (
                <p className="mt-4 text-sm text-slate-500">You can’t submit a recommendation for your own profile.</p>
              ) : (
                <form onSubmit={handleRecommendationSubmit} className="mt-4 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm font-medium text-slate-700">
                      How you worked together
                      <input
                        required
                        minLength={2}
                        maxLength={120}
                        value={recommendationRelationship}
                        onChange={event => setRecommendationRelationship(event.target.value)}
                        placeholder="e.g. Hired for a design project"
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-slate-900"
                      />
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Your professional title <span className="font-normal text-slate-400">(optional)</span>
                      <input
                        maxLength={120}
                        value={recommenderTitle}
                        onChange={event => setRecommenderTitle(event.target.value)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-slate-900"
                      />
                    </label>
                  </div>
                  <label className="block text-sm font-medium text-slate-700">
                    Company <span className="font-normal text-slate-400">(optional)</span>
                    <input
                      maxLength={120}
                      value={recommenderCompany}
                      onChange={event => setRecommenderCompany(event.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-slate-900"
                    />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Your recommendation
                    <textarea
                      required
                      minLength={30}
                      maxLength={2000}
                      rows={5}
                      value={recommendationText}
                      onChange={event => setRecommendationText(event.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-slate-900"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={isSubmittingRecommendation}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSubmittingRecommendation && <LoaderCircle className="h-4 w-4 animate-spin" />}
                    Submit recommendation
                  </button>
                </form>
              )}
            </div>
          </section>
        )}
      </div>

      {contactServiceId && (
        <button
          type="button"
          onClick={() => onContact(contactServiceId)}
          className="fixed bottom-5 left-5 z-40 hidden max-w-xs items-center gap-3 rounded-full border border-slate-200 bg-white py-2 pl-2 pr-5 text-left shadow-xl transition hover:shadow-2xl lg:flex"
        >
          {avatar('h-10 w-10', 'text-sm')}
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900"><MessageCircle size={14} aria-hidden="true" /> Message {firstName}</span>
            <span className="block truncate text-xs text-slate-500">
              {availabilityLabels[profile.availability_status]}{responseTime ? ` • Avg. response time: ${responseTime}` : ''}
            </span>
          </span>
        </button>
      )}
    </div>
  );
};

const ServiceCard: React.FC<{ service: FreelancerService; onSelect: (service: FreelancerService) => void }> = ({ service, onSelect }) => {
  const image = getServiceMedia(service).find(media => media.resource_type === 'image')?.url;
  const serviceRating = toNumber(service.service_rating);
  const reviewCount = toNumber(service.service_review_count);
  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex gap-4">
        {image
          ? <img src={image} alt="" loading="lazy" className="h-24 w-32 shrink-0 rounded-lg bg-slate-100 object-cover" />
          : <div aria-hidden="true" className="h-24 w-32 shrink-0 rounded-lg bg-gradient-to-br from-emerald-50 to-slate-100" />}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{service.category}</p>
          <h3 className="mt-1 line-clamp-2 font-medium text-slate-700">{service.title}</h3>
          {reviewCount > 0 && (
            <p className="mt-2 flex items-center gap-1.5 text-sm"><Stars rating={serviceRating} size={12} /><span className="font-semibold">{serviceRating.toFixed(1)}</span><span className="text-slate-500">({reviewCount})</span></p>
          )}
        </div>
      </div>
      <div className="mt-5 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">From</p>
          <p className="font-bold text-slate-900">{formatMarketplacePrice(toNumber(service.price_amount), service.currency)}</p>
        </div>
        <button type="button" onClick={() => onSelect(service)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50">More details</button>
      </div>
    </article>
  );
};
