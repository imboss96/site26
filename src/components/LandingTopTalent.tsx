import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import {
  fetchTrendingMarketplaceServices,
  FreelancerService,
  getServiceMedia,
  recordMarketplaceServiceEvents,
  searchPublicFreelancerServices
} from '../lib/freelancerMarketplaceService';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';
import { ServiceMediaCarousel } from './ServiceMediaCarousel';

type LandingTopTalentProps = {
  onSelectService: (service: FreelancerService) => void;
  onSelectSeller: (sellerId: string) => void;
  onExplore: () => void;
  onExploreCategory: (category: string) => void;
};

const PAGE_SIZE = 3;
const SLIDE_INTERVAL_MS = 7000;
const MAX_ITEMS = 9;
const PROJECT_CATEGORIES = [
  'Software QA',
  'Web Development',
  'AI Evaluation',
  'Voice & Data Collection',
  'UX Research',
  'Graphics & Design',
  'Digital Marketing',
  'Writing & Translation',
  'Video & Animation',
  'Business'
];

const toNumber = (value: number | string | null | undefined) => Number(value ?? 0) || 0;

const chunk = <T,>(items: T[], size: number) => {
  const pages: T[][] = [];
  for (let index = 0; index < items.length; index += size) pages.push(items.slice(index, index + size));
  return pages;
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function SlideDeck<T>({ title, subtitle, items, getKey, renderItem }: {
  title: string;
  subtitle: string;
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T, isActivePage: boolean) => React.ReactNode;
}) {
  const pages = useMemo(() => chunk(items, PAGE_SIZE), [items]);
  const [pageIndex, setPageIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (pageIndex >= pages.length) setPageIndex(0);
  }, [pageIndex, pages.length]);

  useEffect(() => {
    if (pages.length < 2 || isPaused || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      setPageIndex(current => (current + 1) % pages.length);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [pages.length, isPaused]);

  const step = (direction: 1 | -1) => setPageIndex(current => (current + direction + pages.length) % pages.length);

  return (
    <div
      className="landing-top-talent-panel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
    >
      <div className="landing-top-talent-panel-head">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        {pages.length > 1 && (
          <div className="landing-top-talent-arrows">
            <button type="button" onClick={() => step(-1)} aria-label={`Previous ${title.toLowerCase()}`}><ChevronLeft size={18} /></button>
            <button type="button" onClick={() => step(1)} aria-label={`Next ${title.toLowerCase()}`}><ChevronRight size={18} /></button>
          </div>
        )}
      </div>
      <div className="landing-top-talent-viewport">
        <div className="landing-top-talent-track" style={{ transform: `translateX(-${pageIndex * 100}%)` }}>
          {pages.map((page, index) => (
            <div className="landing-top-talent-page" key={index} aria-hidden={index !== pageIndex}>
              {page.map(item => <React.Fragment key={getKey(item)}>{renderItem(item, index === pageIndex)}</React.Fragment>)}
            </div>
          ))}
        </div>
      </div>
      {pages.length > 1 && (
        <div className="landing-top-talent-dots" role="group" aria-label={`${title} slides`}>
          {pages.map((_, index) => (
            <button
              key={index}
              type="button"
              className={index === pageIndex ? 'is-active' : undefined}
              onClick={() => setPageIndex(index)}
              aria-label={`Show ${title.toLowerCase()} slide ${index + 1}`}
              aria-current={index === pageIndex}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export const LandingTopTalent: React.FC<LandingTopTalentProps> = ({
  onSelectService,
  onSelectSeller,
  onExplore,
  onExploreCategory
}) => {
  const [services, setServices] = useState<FreelancerService[]>([]);
  const [categoryServices, setCategoryServices] = useState<FreelancerService[]>([]);
  const [selectedCategory, setSelectedCategory] = useState(PROJECT_CATEGORIES[0]);
  const [isLoadingCategoryServices, setIsLoadingCategoryServices] = useState(false);
  const [categoryServicesError, setCategoryServicesError] = useState('');
  const [profilePage, setProfilePage] = useState(0);
  const [isProfileDeckPaused, setIsProfileDeckPaused] = useState(false);

  useEffect(() => {
    let active = true;
    fetchTrendingMarketplaceServices(24)
      .then(result => {
        if (!active) return;
        setServices(result);
        if (result.length) {
          void recordMarketplaceServiceEvents(result.slice(0, MAX_ITEMS).map(service => service.id), 'impression')
            .catch(error => console.error('Unable to record top-talent impressions:', error));
        }
      })
      .catch(error => console.error('Unable to load top marketplace talent:', error));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setCategoryServices([]);
    setProfilePage(0);
    setIsLoadingCategoryServices(true);
    setCategoryServicesError('');
    searchPublicFreelancerServices({
      categories: [selectedCategory],
      page: 1,
      pageSize: 24,
      sort: 'rating'
    })
      .then(result => {
        if (!active) return;
        setCategoryServices(result.services);
        if (result.services.length) {
          void recordMarketplaceServiceEvents(
            result.services.slice(0, MAX_ITEMS).map(service => service.id),
            'impression'
          ).catch(error => console.error('Unable to record featured category impressions:', error));
        }
      })
      .catch(error => {
        console.error(`Unable to load top freelancers for ${selectedCategory}:`, error);
        if (active) setCategoryServicesError('Freelancers for this category could not be loaded. Please try again.');
      })
      .finally(() => {
        if (active) setIsLoadingCategoryServices(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCategory]);

  const topGigs = useMemo(() => services.slice(0, MAX_ITEMS), [services]);

  // Show each freelancer once, using their best-ranked service in the selected category.
  const topProfiles = useMemo(() => {
    const bySeller = new Map<string, FreelancerService>();
    categoryServices.forEach(service => {
      if (!bySeller.has(service.seller_id)) bySeller.set(service.seller_id, service);
    });
    return [...bySeller.values()]
      .sort((first, second) =>
        toNumber(second.seller_experience_rating) - toNumber(first.seller_experience_rating)
        || toNumber(second.seller_experience_review_count) - toNumber(first.seller_experience_review_count))
      .slice(0, MAX_ITEMS);
  }, [categoryServices]);

  const profilePages = useMemo(() => chunk(topProfiles, PAGE_SIZE), [topProfiles]);
  const visibleProfiles = profilePages[profilePage] || [];

  useEffect(() => {
    if (profilePage >= profilePages.length) setProfilePage(0);
  }, [profilePage, profilePages.length]);

  useEffect(() => {
    if (profilePages.length < 2 || isProfileDeckPaused || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      setProfilePage(current => (current + 1) % profilePages.length);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isProfileDeckPaused, profilePages.length]);

  if (!topGigs.length) return null;

  return (
    <section className="landing-top-talent" aria-labelledby="landing-top-talent-title">
      <div className="landing-container">
        <h2 id="landing-top-talent-title" className="sr-only">Explore Trainluna freelance talent</h2>
        <div className="landing-top-talent-grid">
          <article className="landing-feature-callout landing-feature-callout-product">
            <div>
              <span className="landing-feature-eyebrow">Plan and build</span>
              <h3>Build your product</h3>
            </div>
            <button type="button" onClick={() => onExploreCategory('Programming & Tech')}>
              Explore product talent <ArrowRight size={18} aria-hidden="true" />
            </button>
          </article>

          <article className="landing-feature-callout landing-feature-callout-visuals">
            <div>
              <span className="landing-feature-eyebrow">Design and create</span>
              <h3>Create your visuals</h3>
            </div>
            <button type="button" onClick={() => onExploreCategory('Graphics & Design')}>
              Explore creative talent <ArrowRight size={18} aria-hidden="true" />
            </button>
          </article>

          <section
            className="landing-grow-panel"
            aria-labelledby="landing-grow-title"
            onMouseEnter={() => setIsProfileDeckPaused(true)}
            onMouseLeave={() => setIsProfileDeckPaused(false)}
            onFocus={() => setIsProfileDeckPaused(true)}
            onBlur={() => setIsProfileDeckPaused(false)}
          >
            <div className="landing-grow-panel-heading">
              <div>
                <span className="landing-feature-eyebrow">Find your next growth partner</span>
                <h3 id="landing-grow-title">Grow your business</h3>
              </div>
              <button type="button" onClick={onExplore} className="landing-grow-view-all">View all talent</button>
            </div>
            <div className="landing-business-categories" aria-label="Marketplace categories">
              {PROJECT_CATEGORIES.map(category => (
                <button
                  type="button"
                  key={category}
                  className={category === selectedCategory ? 'is-active' : undefined}
                  aria-pressed={category === selectedCategory}
                  onClick={() => {
                    if (category === selectedCategory) return;
                    setSelectedCategory(category);
                    setProfilePage(0);
                  }}
                >
                  {category}
                </button>
              ))}
            </div>
            {isLoadingCategoryServices ? (
              <div className="landing-grow-empty" role="status" aria-live="polite">
                <p>Finding top {selectedCategory} freelancers…</p>
              </div>
            ) : categoryServicesError ? (
              <div className="landing-grow-empty" role="alert">
                <p>{categoryServicesError}</p>
                <button type="button" onClick={() => onExploreCategory(selectedCategory)}>
                  Browse {selectedCategory} services <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            ) : visibleProfiles.length ? (
              <div className="landing-grow-freelancers">
                {visibleProfiles.map(service => {
                  const name = service.seller_name || 'Freelancer';
                  const rating = toNumber(service.seller_experience_rating);
                  const reviews = toNumber(service.seller_experience_review_count);
                  return (
                    <button
                      type="button"
                      key={service.seller_id}
                      className="landing-grow-freelancer-card"
                      onClick={() => onSelectSeller(service.seller_id)}
                      aria-label={`View ${name}'s profile`}
                    >
                      {service.seller_avatar
                        ? <img src={service.seller_avatar} alt="" loading="lazy" />
                        : <span className="landing-grow-freelancer-initial" aria-hidden="true">{name.trim().slice(0, 1).toUpperCase()}</span>}
                      <span className="landing-grow-freelancer-copy">
                        <strong title={name}>{name}</strong>
                        <span>
                          {reviews > 0
                            ? <><Star size={12} fill="currentColor" aria-hidden="true" /> {rating.toFixed(1)} ({reviews})</>
                            : service.seller_tier || service.category}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="landing-grow-empty" role="status">
                <p>No freelancers have published {selectedCategory} services yet.</p>
                <button type="button" onClick={() => onExploreCategory(selectedCategory)}>
                  Browse {selectedCategory} services <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            )}
            {profilePages.length > 1 && (
              <div className="landing-grow-controls">
                <button
                  type="button"
                  onClick={() => setProfilePage(current => (current - 1 + profilePages.length) % profilePages.length)}
                  aria-label="Previous featured freelancers"
                >
                  <ChevronLeft size={17} aria-hidden="true" />
                </button>
                <span>{profilePage + 1} / {profilePages.length}</span>
                <button
                  type="button"
                  onClick={() => setProfilePage(current => (current + 1) % profilePages.length)}
                  aria-label="Next featured freelancers"
                >
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </div>
            )}
          </section>
        </div>
        <SlideDeck
          title="Trending services"
          subtitle="Discover popular work from independent freelancers"
          items={topGigs}
          getKey={service => service.id}
          renderItem={(service, isActivePage) => {
            return (
              <ServiceMediaCarousel
                media={getServiceMedia(service)}
                alt={service.title}
                className="landing-top-talent-tile is-gig"
                onSelect={() => onSelectService(service)}
                ariaLabel={`${service.title} by ${service.seller_name || 'a freelancer'}`}
                tabIndex={isActivePage ? 0 : -1}
              >
                <span className="landing-top-talent-tile-copy">
                  <strong>{service.title}</strong>
                  <span className="landing-top-talent-meta">From {formatMarketplacePrice(service.price_amount, service.currency)}</span>
                </span>
              </ServiceMediaCarousel>
            );
          }}
        />
        <button type="button" className="landing-top-talent-more" onClick={onExplore}>Browse the marketplace <ArrowRight size={16} aria-hidden="true" /></button>
      </div>
    </section>
  );
};
