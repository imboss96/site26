import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  Clock3,
  Code2,
  FileText,
  Globe,
  LayoutTemplate,
  Palette,
  PenTool,
  Search,
  Sparkles,
  Video,
  type LucideIcon
} from 'lucide-react';
import { ServiceGigDetailPage } from './ServiceGigDetailPage';
import { ServiceMediaCarousel } from './ServiceMediaCarousel';
import { FreelancerExperienceRating, FreelancerTierBadge } from './FreelancerExperienceRating';
import heroImage from '../../hero image2.png';
import {
  fetchPublicFreelancerServices,
  getServiceMedia,
  PublicFreelancerService
} from '../lib/freelancerMarketplaceService';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';

type LandingPageProps = {
  onGetStarted: (projectId?: string) => void;
  onLogin: () => void;
  onRequestService: (serviceId: string) => void;
  onMessageService: (serviceId: string) => void;
};

type Category = {
  name: string;
  icon: LucideIcon;
};

type PopularService = {
  title: string;
  search: string;
  icon: LucideIcon;
  accent: string;
};

const categories: Category[] = [
  { name: 'Programming & Tech', icon: Code2 },
  { name: 'Graphics & Design', icon: Palette },
  { name: 'Digital Marketing', icon: Sparkles },
  { name: 'Writing & Translation', icon: FileText },
  { name: 'Video & Animation', icon: Video },
  { name: 'AI Services', icon: Bot },
  { name: 'Music & Audio', icon: PenTool },
  { name: 'Business', icon: BriefcaseBusiness },
  { name: 'Consulting', icon: Building2 }
];

const marketplaceCategories = [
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

const popularServices: PopularService[] = [
  { title: 'Vibe Coding', search: 'vibe coding', icon: Bot, accent: '#a4f5c5' },
  { title: 'Website Development', search: 'website development', icon: Code2, accent: '#a9d8ff' },
  { title: 'Video Editing', search: 'video editing', icon: Video, accent: '#f5c5a4' },
  { title: 'Software Development', search: 'software development', icon: LayoutTemplate, accent: '#d8c4ff' },
  { title: 'Book Publishing', search: 'book publishing', icon: FileText, accent: '#f8e29c' },
  { title: 'Architecture & Interior Design', search: 'architecture interior design', icon: Building2, accent: '#b7eee8' },
  { title: 'Logo Design', search: 'logo design', icon: Palette, accent: '#ffc6d9' },
  { title: 'Website Design', search: 'website design', icon: PenTool, accent: '#d4e4a8' }
];

const freelancerStories = [
  {
    title: 'Product-minded tester',
    category: 'Software QA',
    description: 'I help teams find issues early and make digital products more reliable.',
    image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=900&q=85'
  },
  {
    title: 'Practical AI builder',
    category: 'AI Services',
    description: 'I turn ambitious ideas into useful AI workflows and clear next steps.',
    image: heroImage
  },
  {
    title: 'Brand storyteller',
    category: 'Digital Marketing',
    description: 'I help small teams connect with the people who need what they make.',
    image: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=900&q=85'
  }
];

const heroSearches = ['Website Development', 'Video Editing', 'AI Services'];

const categoryServiceMatches: Record<string, string[]> = {
  'Programming & Tech': ['Software QA', 'Web Development'],
  'Graphics & Design': ['Graphics & Design'],
  'Digital Marketing': ['Digital Marketing'],
  'Writing & Translation': ['Writing & Translation'],
  'Video & Animation': ['Video & Animation'],
  'AI Services': ['AI Evaluation'],
  'Music & Audio': ['Music & Audio'],
  Business: ['Business'],
  Consulting: ['UX Research']
};

const searchCategoryMatches: Record<string, string[]> = {
  'website development': ['Web Development'],
  'video editing': ['Video & Animation'],
  'ai services': ['AI Evaluation'],
  'vibe coding': ['AI Evaluation', 'Web Development'],
  'software development': ['Software QA', 'Web Development'],
  'book publishing': ['Writing & Translation'],
  'architecture interior design': ['Graphics & Design'],
  'logo design': ['Graphics & Design'],
  'website design': ['Web Development', 'Graphics & Design']
};

const readInitialBrowseState = () => {
  const params = new URLSearchParams(window.location.search);
  return {
    browse: params.get('publicBrowse') === '1',
    query: params.get('serviceSearch') || '',
    category: params.get('serviceCategory') || 'all'
  };
};

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'Unable to load public services.';
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onGetStarted,
  onLogin,
  onRequestService,
  onMessageService
}) => {
  const initialBrowseState = useMemo(readInitialBrowseState, []);
  const [isMarketplaceOpen, setIsMarketplaceOpen] = useState(initialBrowseState.browse);
  const [searchTerm, setSearchTerm] = useState(initialBrowseState.query);
  const [selectedCategory, setSelectedCategory] = useState(initialBrowseState.category);
  const [openHeaderMenu, setOpenHeaderMenu] = useState<'freelancers' | null>(null);
  const [services, setServices] = useState<PublicFreelancerService[]>([]);
  const [selectedService, setSelectedService] = useState<PublicFreelancerService | null>(null);
  const [isLoadingServices, setIsLoadingServices] = useState(false);
  const [servicesError, setServicesError] = useState('');
  const [visibleCount, setVisibleCount] = useState(8);

  useEffect(() => {
    if (!isMarketplaceOpen) return;

    let active = true;
    setIsLoadingServices(true);
    setServicesError('');
    fetchPublicFreelancerServices()
      .then(data => {
        if (active) setServices(data);
      })
      .catch(error => {
        if (active) setServicesError(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setIsLoadingServices(false);
      });

    return () => {
      active = false;
    };
  }, [isMarketplaceOpen]);

  const updateBrowseUrl = (browse: boolean, query = '', category = 'all') => {
    const params = new URLSearchParams(window.location.search);
    if (browse) {
      params.set('publicBrowse', '1');
      if (query.trim()) params.set('serviceSearch', query.trim());
      else params.delete('serviceSearch');
      if (category !== 'all') params.set('serviceCategory', category);
      else params.delete('serviceCategory');
    } else {
      params.delete('publicBrowse');
      params.delete('serviceSearch');
      params.delete('serviceCategory');
    }

    const queryString = params.toString();
    window.history.replaceState(
      {},
      document.title,
      `${window.location.pathname}${queryString ? `?${queryString}` : ''}${window.location.hash}`
    );
  };

  const openMarketplace = (query = '', category = 'all') => {
    setOpenHeaderMenu(null);
    setSelectedService(null);
    setSearchTerm(query);
    setSelectedCategory(category);
    setVisibleCount(8);
    setIsMarketplaceOpen(true);
    updateBrowseUrl(true, query, category);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    openMarketplace(searchTerm, selectedCategory);
  };

  const filteredServices = useMemo(() => {
    const normalizedQuery = searchTerm.trim().toLowerCase();
    const matchedCategories = categoryServiceMatches[selectedCategory] || [selectedCategory];
    const queryCategories = searchCategoryMatches[normalizedQuery] || [];

    return services.filter(service => {
      const matchesQuery = !normalizedQuery || [
        service.title,
        service.description,
        service.category,
        service.seller_name || ''
      ].some(value => value.toLowerCase().includes(normalizedQuery)) || queryCategories.includes(service.category);
      const matchesCategory = selectedCategory === 'all' || matchedCategories.includes(service.category);
      return matchesQuery && matchesCategory;
    });
  }, [searchTerm, selectedCategory, services]);

  const handleCategorySelect = (category: string) => {
    openMarketplace('', category);
  };

  const isCategoryActive = (category: string) =>
    selectedCategory === category || (categoryServiceMatches[selectedCategory] || []).includes(category);

  const closeMarketplace = () => {
    setOpenHeaderMenu(null);
    setSelectedService(null);
    setIsMarketplaceOpen(false);
    setSearchTerm('');
    setSelectedCategory('all');
    updateBrowseUrl(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isProjectApplicationLink = new URLSearchParams(window.location.search).get('apply') === '1';

  return (
    <div className="landing-page">
      <header className="landing-fiverr-header">
        <div className="landing-fiverr-topbar search-visible">
          <button type="button" className="landing-logo" onClick={closeMarketplace} aria-label="Connectfy home">
            <span>connectfy</span><i>.</i>
          </button>
          <form className="landing-fiverr-header-search" onSubmit={handleSearch} role="search">
            <input
              aria-label="Search services"
              placeholder="What service are you looking for today?"
              value={searchTerm}
              onChange={event => setSearchTerm(event.target.value)}
            />
            <button type="submit" aria-label="Search"><Search /></button>
          </form>
          <nav className="landing-fiverr-header-actions" aria-label="Main navigation">
            <div className="landing-header-menu-wrap landing-header-freelancer">
              <button
                type="button"
                className="landing-header-menu-trigger"
                aria-haspopup="menu"
                aria-expanded={openHeaderMenu === 'freelancers'}
                onClick={() => setOpenHeaderMenu(current => current === 'freelancers' ? null : 'freelancers')}
              >
                <span>Become a freelancer</span><ChevronDown size={17} />
              </button>
              {openHeaderMenu === 'freelancers' && (
                <div className="landing-header-dropdown" role="menu">
                  <button type="button" role="menuitem" onClick={() => { setOpenHeaderMenu(null); onGetStarted(); }}>
                    Join as a freelancer
                  </button>
                  <button type="button" role="menuitem" onClick={() => openMarketplace()}>
                    Browse services
                  </button>
                </div>
              )}
            </div>
            <button type="button" className="landing-header-auth-button" onClick={onLogin}>Sign in</button>
            <button type="button" className="landing-header-join-button" onClick={() => onGetStarted()}>Join</button>
          </nav>
        </div>
      </header>

      <nav className="landing-fiverr-category-bar" aria-label="Service categories">
        <div>
          {categories.map(category => (
            <button key={category.name} type="button" onClick={() => handleCategorySelect(category.name)}>
              {category.name}
            </button>
          ))}
        </div>
      </nav>

      {isProjectApplicationLink && !isMarketplaceOpen && (
        <div className="landing-container landing-apply-banner">
          <div>
            <p className="landing-eyebrow">Project invitation</p>
            <h2>Ready to apply?</h2>
            <p>Sign in or create your account to continue with this project invitation.</p>
          </div>
          <button type="button" onClick={() => onGetStarted()}>
            Continue <ArrowUpRight size={18} />
          </button>
        </div>
      )}

      {isMarketplaceOpen ? selectedService ? (
        <main>
          <ServiceGigDetailPage
            service={selectedService}
            relatedServices={services}
            onBack={() => {
              setSelectedService(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSelectService={service => {
              setSelectedService(service);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onRequest={() => onRequestService(selectedService.id)}
            onMessageSeller={() => onMessageService(selectedService.id)}
            requestLabel="Sign in to request"
            canRequest
            canMessage
          />
        </main>
      ) : (
        <main className="landing-container landing-marketplace-section">
          <div className="landing-marketplace-heading">
            <div>
              <p className="landing-eyebrow">Connectfy marketplace</p>
              <h1>{searchTerm ? `Results for “${searchTerm}”` : 'Explore services'}</h1>
              <p>{isLoadingServices ? 'Loading published services...' : `${filteredServices.length} services available from independent freelancers.`}</p>
            </div>
            <form className="landing-marketplace-search" onSubmit={handleSearch} role="search">
              <Search />
              <input
                aria-label="Search marketplace services"
                placeholder="What service are you looking for?"
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
              />
              <button type="submit" aria-label="Search services"><ArrowRight size={18} /></button>
            </form>
          </div>

          <div className="landing-marketplace-filters" aria-label="Filter by category">
            <button
              type="button"
              className={selectedCategory === 'all' ? 'is-active' : ''}
              onClick={() => openMarketplace(searchTerm, 'all')}
            >
              All services
            </button>
            {marketplaceCategories.map(category => (
              <button
                key={category}
                type="button"
                className={isCategoryActive(category) ? 'is-active' : ''}
                onClick={() => openMarketplace(searchTerm, category)}
              >
                {category}
              </button>
            ))}
          </div>

          {isLoadingServices ? (
            <div className="landing-marketplace-state" role="status">
              <span className="landing-loading-spinner" />
              <h2>Loading services</h2>
              <p>Finding published services for you.</p>
            </div>
          ) : servicesError ? (
            <div className="landing-marketplace-state is-error" role="alert">
              <h2>Services are temporarily unavailable</h2>
              <p>{servicesError}</p>
              <button type="button" onClick={closeMarketplace}>Back to home</button>
            </div>
          ) : filteredServices.length ? (
            <>
              <div className="landing-service-grid">
                {filteredServices.slice(0, visibleCount).map(service => (
                  <article className="landing-service-card" key={service.id}>
                    <ServiceMediaCarousel
                      media={getServiceMedia(service)}
                      alt={service.title}
                      className="landing-service-card-media"
                      onSelect={() => {
                        setSelectedService(service);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    />
                    <div className="landing-service-card-content">
                      <div className="landing-service-seller">
                        {service.seller_avatar
                          ? <img src={service.seller_avatar} alt="" loading="lazy" />
                          : <span>{(service.seller_name || 'F').slice(0, 1).toUpperCase()}</span>}
                        <div>
                          <div className="landing-service-seller-name">
                            <strong>{service.seller_name || 'Freelancer'}</strong>
                            <FreelancerTierBadge tier={service.seller_tier} />
                          </div>
                          <small>{service.category}</small>
                        </div>
                      </div>
                      <h2 className="mb-1 line-clamp-2 min-h-11 text-sm font-semibold leading-5 text-[#222325]">
                        <button
                          type="button"
                          className="text-left hover:underline"
                          onClick={() => {
                            setSelectedService(service);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          {service.title}
                        </button>
                      </h2>
                      <FreelancerExperienceRating
                        rating={service.seller_experience_rating}
                        reviewCount={service.seller_experience_review_count}
                      />
                      <p className="landing-service-description">{service.description}</p>
                      <div className="landing-service-meta">
                        <span><Clock3 /> {service.delivery_days} days delivery</span>
                        <strong>From {formatMarketplacePrice(service.price_amount, service.currency)}</strong>
                      </div>
                      <button
                        type="button"
                        className="landing-service-request"
                        onClick={() => {
                          setSelectedService(service);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        View details
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {visibleCount < filteredServices.length && (
                <div className="landing-marketplace-load-more">
                  <button type="button" onClick={() => setVisibleCount(count => count + 8)}>Show more services</button>
                  <span>{Math.min(visibleCount, filteredServices.length)} of {filteredServices.length}</span>
                </div>
              )}
            </>
          ) : (
            <div className="landing-marketplace-state">
              <Search />
              <h2>No services found</h2>
              <p>Try a different search or category, or check back as more freelancers publish services.</p>
              {(searchTerm || selectedCategory !== 'all') && (
                <button type="button" onClick={() => openMarketplace()}>Clear filters</button>
              )}
            </div>
          )}
          <p className="landing-marketplace-disclaimer">
            Service requests are submitted to the freelancer. Payment is not collected on Connectfy yet.
          </p>
        </main>
      ) : (
        <main>
          <section className="landing-fiverr-hero">
            <img className="landing-fiverr-hero-bg" src={heroImage} alt="" />
            <div className="landing-fiverr-hero-overlay" />
            <div className="landing-fiverr-hero-content">
              <p className="landing-eyebrow landing-home-eyebrow">A better way to get work done</p>
              <h1>Our freelancers<br />will take it from here</h1>
              <form className="landing-fiverr-search" onSubmit={handleSearch} role="search">
                <Search aria-hidden="true" />
                <input
                  aria-label="Search for a service"
                  placeholder="Search for any service..."
                  value={searchTerm}
                  onChange={event => setSearchTerm(event.target.value)}
                />
                <button type="submit" aria-label="Search services"><Search /></button>
              </form>
              <div className="landing-fiverr-chip-row" aria-label="Popular searches">
                <span>Popular:</span>
                {heroSearches.map(search => (
                  <button key={search} type="button" onClick={() => openMarketplace(search)}>
                    {search}
                  </button>
                ))}
              </div>
            </div>
            <div className="landing-fiverr-hero-sub">
              <span>Trusted by teams at</span>
              <strong>Google</strong>
              <strong>Meta</strong>
              <strong>Netflix</strong>
              <strong>P&amp;G</strong>
              <strong>PayPal</strong>
            </div>
          </section>

          <section className="landing-market-categories landing-container" aria-labelledby="landing-categories-title">
            <h2 id="landing-categories-title">Explore the marketplace</h2>
            <div className="landing-market-categories-row">
              {categories.map(category => {
                const Icon = category.icon;
                return (
                  <button key={category.name} type="button" onClick={() => handleCategorySelect(category.name)}>
                    <span className="landing-category-icon"><Icon aria-hidden="true" /></span>
                    <span>{category.name}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="landing-popular-services landing-container" aria-labelledby="landing-popular-title">
            <div className="landing-popular-heading">
              <div>
                <p className="landing-eyebrow">Get inspired</p>
                <h2 id="landing-popular-title">Popular services</h2>
              </div>
              <button type="button" onClick={() => openMarketplace()}>
                Explore all services <ArrowRight size={18} />
              </button>
            </div>
            <div className="landing-popular-grid">
              {popularServices.map(service => {
                const Icon = service.icon;
                return (
                  <button
                    className="landing-popular-card"
                    key={service.title}
                    type="button"
                    onClick={() => openMarketplace(service.search)}
                  >
                    <span className="landing-popular-card-title">{service.title}<ArrowUpRight size={18} /></span>
                    <span className="landing-popular-card-art" style={{ '--service-accent': service.accent } as React.CSSProperties}>
                      <Icon aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="landing-people-section landing-container" aria-labelledby="landing-people-title">
            <div className="landing-people-heading">
              <h2 id="landing-people-title">Hire people, not profiles</h2>
              <p>Meet the people behind the work. Discover their expertise, perspectives, and what it’s like to work with them.</p>
            </div>
            <div className="landing-people-grid">
              {freelancerStories.map(story => (
                <button
                  type="button"
                  className="landing-people-card"
                  key={story.title}
                  onClick={() => openMarketplace('', story.category)}
                  aria-label={`Explore ${story.category} services: ${story.title}`}
                >
                  <img src={story.image} alt="" loading="lazy" />
                  <span className="landing-people-card-copy">
                    <strong>{story.title}</strong>
                    <span className="landing-people-card-category">{story.category}</span>
                    <span>{story.description}</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="landing-people-cta">
              Are you a freelancer?{' '}
              <button type="button" onClick={() => onGetStarted()}>Create your Connectfy profile</button>
            </p>
          </section>
        </main>
      )}

      <footer className="landing-footer">
        <div className="landing-container landing-footer-columns">
          <div>
            <h3>Categories</h3>
            <ul>
              <li><button type="button" onClick={() => handleCategorySelect('Graphics & Design')}>Graphics &amp; Design</button></li>
              <li><button type="button" onClick={() => handleCategorySelect('Programming & Tech')}>Programming &amp; Tech</button></li>
              <li><button type="button" onClick={() => handleCategorySelect('Digital Marketing')}>Digital Marketing</button></li>
              <li><button type="button" onClick={() => handleCategorySelect('Video & Animation')}>Video &amp; Animation</button></li>
            </ul>
          </div>
          <div>
            <h3>For Clients</h3>
            <ul>
              <li><button type="button" onClick={() => openMarketplace()}>Browse services</button></li>
              <li><button type="button" onClick={onLogin}>Sign in</button></li>
            </ul>
          </div>
          <div>
            <h3>For Freelancers</h3>
            <ul>
              <li><button type="button" onClick={() => onGetStarted()}>Become a freelancer</button></li>
              <li><button type="button" onClick={() => openMarketplace()}>Find services</button></li>
            </ul>
          </div>
          <div>
            <h3>Business Solutions</h3>
            <ul>
              <li><button type="button" onClick={() => openMarketplace('', 'Software QA')}>Software QA</button></li>
              <li><button type="button" onClick={() => openMarketplace('', 'UX Research')}>UX Research</button></li>
              <li><button type="button" onClick={() => openMarketplace('', 'Voice & Data Collection')}>Voice &amp; Data Collection</button></li>
            </ul>
          </div>
          <div>
            <h3>Company</h3>
            <ul>
              <li><button type="button" onClick={closeMarketplace}>About Connectfy</button></li>
              <li><a href="/terms">Terms of Service</a></li>
              <li><a href="/privacy">Privacy Policy</a></li>
            </ul>
          </div>
        </div>
        <div className="landing-container landing-footer-bottom landing-footer-bottom-bar">
          <div className="landing-footer-branding">
            <button className="landing-logo" type="button" onClick={closeMarketplace}><span>connectfy</span><i>.</i></button>
            <span>© Connectfy 2026. All rights reserved.</span>
          </div>
          <div className="landing-footer-locale" aria-label="Language English, currency Kenyan shilling">
            <Globe size={17} aria-hidden="true" />
            <span>English</span>
            <strong>Seller-set currencies</strong>
          </div>
        </div>
      </footer>
    </div>
  );
};
