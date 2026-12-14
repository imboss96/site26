import React, { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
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
  Menu,
  Palette,
  PenTool,
  Search,
  Sparkles,
  Star,
  Video,
  X,
  type LucideIcon
} from 'lucide-react';
import { ServiceGigDetailPage } from './ServiceGigDetailPage';
import { ServiceMediaCarousel } from './ServiceMediaCarousel';
import { FreelancerExperienceRating, FreelancerTierBadge } from './FreelancerExperienceRating';
import { MarketplaceDiscoveryRail } from './MarketplaceDiscoveryRail';
import { LandingTopTalent } from './LandingTopTalent';
import { MarketplaceSellerProfilePage } from './MarketplaceSellerProfilePage';
import heroImage from '../../hero image2.png';
import {
  getServiceMedia,
  PublicFreelancerService,
  recordMarketplaceServiceEvents,
  searchPublicFreelancerServices
} from '../lib/freelancerMarketplaceService';
import { formatMarketplacePrice, MARKETPLACE_CURRENCIES } from '../lib/marketplaceCurrency';
import { useMarketplaceDiscovery } from '../hooks/useMarketplaceDiscovery';
import { buildMarketplaceServicePath } from '../lib/marketplaceSeoShared';
import { fetchLatestJobListings } from '../lib/jobBoardService';
import type { JobListing } from '../lib/jobBoardService';

type LandingPageProps = {
  onGetStarted: (projectId?: string, accountType?: 'tester' | 'client') => void;
  onLogin: () => void;
  onBrowseJobs: () => void;
  onRequestService: (serviceId: string) => void;
  onMessageService: (serviceId: string) => void;
};

type Category = {
  name: string;
  icon: LucideIcon;
  art: PopularService['art'];
};

type PopularService = {
  title: string;
  search: string;
  art: 'coding' | 'web' | 'video' | 'software' | 'publishing' | 'architecture' | 'logo' | 'design';
  accent: string;
};

const formatJobSalary = (job: JobListing) => {
  const singleAmount = job.salary_min ?? job.salary_max;
  if (singleAmount == null) return 'Compensation not listed';
  const amount = (value: number) => `${job.salary_currency} ${value.toLocaleString()}`;
  const range = job.salary_min != null && job.salary_max != null
    ? `${amount(job.salary_min)} – ${amount(job.salary_max)}`
    : amount(singleAmount);
  const period = {
    hourly: 'per hour',
    monthly: 'per month',
    yearly: 'per year',
    fixed: 'per project',
    unspecified: ''
  }[job.salary_period];
  return period ? `${range} ${period}` : range;
};

const formatJobPostedDate = (createdAt: string) => {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const categories: Category[] = [
  { name: 'Programming & Tech', icon: Code2, art: 'coding' },
  { name: 'Graphics & Design', icon: Palette, art: 'logo' },
  { name: 'Digital Marketing', icon: Sparkles, art: 'software' },
  { name: 'Writing & Translation', icon: FileText, art: 'publishing' },
  { name: 'Video & Animation', icon: Video, art: 'video' },
  { name: 'AI Services', icon: Bot, art: 'coding' },
  { name: 'Music & Audio', icon: PenTool, art: 'design' },
  { name: 'Business', icon: BriefcaseBusiness, art: 'architecture' },
  { name: 'Consulting', icon: Building2, art: 'web' }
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
  { title: 'Vibe Coding', search: 'vibe coding', art: 'coding', accent: '#c9f4df' },
  { title: 'Website Development', search: 'website development', art: 'web', accent: '#d9e9ff' },
  { title: 'Video Editing', search: 'video editing', art: 'video', accent: '#ffe0d1' },
  { title: 'Software Development', search: 'software development', art: 'software', accent: '#e5dcff' },
  { title: 'Book Publishing', search: 'book publishing', art: 'publishing', accent: '#fff0bd' },
  { title: 'Architecture & Interior Design', search: 'architecture interior design', art: 'architecture', accent: '#d4f1ed' },
  { title: 'Logo Design', search: 'logo design', art: 'logo', accent: '#ffe0eb' },
  { title: 'Website Design', search: 'website design', art: 'design', accent: '#e8efc9' }
];

const PopularServiceArt: React.FC<{ type: PopularService['art'] }> = ({ type }) => {
  const scenes: Record<PopularService['art'], React.ReactNode> = {
    coding: <>
      <rect x="0" y="0" width="400" height="240" rx="18" fill="#c9f4df" />
      <circle cx="333" cy="48" r="67" fill="#a7e8c8" />
      <path d="M62 174h229l-18 20H82z" fill="#173c32" />
      <rect x="86" y="54" width="196" height="122" rx="12" fill="#173c32" />
      <rect x="96" y="64" width="176" height="101" rx="6" fill="#f6fff9" />
      <circle cx="108" cy="76" r="3" fill="#ee8166" /><circle cx="119" cy="76" r="3" fill="#f0bf62" /><circle cx="130" cy="76" r="3" fill="#67c992" />
      <path d="m126 101-13 11 13 11m28-22 13 11-13 11m33-25-12 28" fill="none" stroke="#168766" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M126 140h88m-88 10h58" stroke="#b8cfc4" strokeWidth="5" strokeLinecap="round" />
      <path d="m306 130 10 10 22-27" fill="none" stroke="#ee8166" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </>,
    web: <>
      <rect width="400" height="240" rx="18" fill="#d9e9ff" /><circle cx="64" cy="54" r="82" fill="#a6ccfb" />
      <rect x="62" y="38" width="275" height="166" rx="14" fill="#fff" stroke="#254a78" strokeWidth="5" />
      <path d="M62 66h275" stroke="#d5dfec" strokeWidth="4" /><circle cx="79" cy="52" r="4" fill="#ee8166" /><circle cx="94" cy="52" r="4" fill="#f0bf62" /><circle cx="109" cy="52" r="4" fill="#67c992" />
      <rect x="80" y="82" width="239" height="58" rx="8" fill="#244f88" /><circle cx="278" cy="110" r="22" fill="#ffbe8c" /><path d="M95 101h103m-103 13h78" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      <rect x="80" y="151" width="69" height="36" rx="6" fill="#e8f2ff" /><rect x="157" y="151" width="69" height="36" rx="6" fill="#e8f2ff" /><rect x="234" y="151" width="85" height="36" rx="6" fill="#fce5d5" />
    </>,
    video: <>
      <rect width="400" height="240" rx="18" fill="#ffe0d1" /><circle cx="345" cy="45" r="76" fill="#f6c3ad" />
      <rect x="47" y="38" width="223" height="137" rx="12" fill="#233b42" /><rect x="58" y="49" width="201" height="115" rx="7" fill="#f5a88b" />
      <circle cx="162" cy="106" r="32" fill="#fff2e9" fillOpacity=".88" /><path d="m154 89 26 17-26 17z" fill="#bd5c52" />
      <rect x="286" y="54" width="68" height="115" rx="10" fill="#fff8f3" stroke="#233b42" strokeWidth="4" /><rect x="299" y="69" width="42" height="47" rx="5" fill="#f4b299" /><path d="M299 128h42m-42 12h30" stroke="#d59c89" strokeWidth="5" strokeLinecap="round" />
      <rect x="67" y="188" width="283" height="13" rx="6" fill="#f5b49a" /><rect x="67" y="188" width="182" height="13" rx="6" fill="#c66156" /><circle cx="249" cy="194" r="8" fill="#fff8f3" stroke="#233b42" strokeWidth="3" />
    </>,
    software: <>
      <rect width="400" height="240" rx="18" fill="#e5dcff" /><circle cx="335" cy="184" r="90" fill="#c9b9fa" />
      <rect x="52" y="39" width="296" height="166" rx="14" fill="#263454" /><rect x="64" y="51" width="272" height="141" rx="7" fill="#fff" />
      <rect x="64" y="51" width="54" height="141" rx="7" fill="#eef0fb" /><circle cx="82" cy="70" r="7" fill="#8773d7" /><path d="M77 91h28m-28 14h22m-22 14h26" stroke="#c5c7dc" strokeWidth="5" strokeLinecap="round" />
      <rect x="132" y="65" width="88" height="47" rx="7" fill="#e4dcff" /><rect x="231" y="65" width="91" height="47" rx="7" fill="#d9f1e5" />
      <path d="M145 99v-9l12-8 12 5 14-12 22 8" fill="none" stroke="#7362c5" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="132" y="122" width="190" height="56" rx="7" fill="#f6f7fc" /><path d="M146 163v-15m22 15v-25m22 25v-19m22 19v-34m22 34v-24m22 24v-29m22 29v-17" stroke="#68b88e" strokeWidth="8" strokeLinecap="round" />
    </>,
    publishing: <>
      <rect width="400" height="240" rx="18" fill="#fff0bd" /><circle cx="75" cy="52" r="87" fill="#f9dc8c" />
      <path d="m112 43 120-18 57 17v146l-57-18-120 18z" fill="#8e4a3a" /><path d="m112 43 120-18v145l-120 18z" fill="#fff8e5" /><path d="m232 25 57 17v146l-57-18z" fill="#e8bf78" />
      <path d="M137 71h69m-69 12h56" stroke="#b58b6d" strokeWidth="5" strokeLinecap="round" />
      <circle cx="174" cy="129" r="24" fill="#e98d69" /><path d="M161 131c9-18 24-19 32-6-4 19-17 27-32 6z" fill="#6b8062" />
      <path d="M256 68h20m-20 11h20" stroke="#f7e5c1" strokeWidth="4" strokeLinecap="round" />
    </>,
    architecture: <>
      <rect width="400" height="240" rx="18" fill="#d4f1ed" /><circle cx="338" cy="43" r="81" fill="#a9ddd5" />
      <path d="m76 179 130-76 122 67-132 65z" fill="#fff8ed" /><path d="m76 179 120 56V141l-120 38z" fill="#75b8a9" /><path d="m196 235 132-65V96l-132 45z" fill="#438f80" />
      <path d="m130 147 66-39 68 36-68 39z" fill="#e8a97f" /><path d="m130 147 66 36v-51l-66-37z" fill="#f4c29e" /><path d="m196 132 68 12v-43l-68-34z" fill="#fff1d9" />
      <path d="M112 194v-36m25 50v-39m129 43v-37m25 24v-38" stroke="#f4e4c9" strokeWidth="7" strokeLinecap="round" />
      <path d="M196 61v18m-9-9h18" stroke="#328674" strokeWidth="5" strokeLinecap="round" />
    </>,
    logo: <>
      <rect width="400" height="240" rx="18" fill="#ffe0eb" /><circle cx="327" cy="60" r="75" fill="#ffc2d7" />
      <rect x="48" y="41" width="304" height="158" rx="16" fill="#fff9fc" stroke="#633849" strokeWidth="4" />
      <circle cx="92" cy="84" r="23" fill="#f18b6d" /><path d="m145 62 28 45h-56z" fill="#5b8f7d" /><rect x="196" y="63" width="44" height="44" rx="12" fill="#e8bd56" />
      <path d="M269 62h51M269 78h38" stroke="#dab2c1" strokeWidth="6" strokeLinecap="round" />
      <rect x="72" y="126" width="245" height="48" rx="10" fill="#f7d2df" /><path d="M94 151h158" stroke="#b55776" strokeWidth="8" strokeLinecap="round" /><circle cx="281" cy="150" r="10" fill="#f18b6d" />
      <path d="m323 134 8 8 14-17" fill="none" stroke="#5b8f7d" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </>,
    design: <>
      <rect width="400" height="240" rx="18" fill="#e8efc9" /><circle cx="68" cy="184" r="94" fill="#d1dda5" />
      <rect x="57" y="39" width="206" height="158" rx="14" fill="#2b3d35" /><rect x="68" y="50" width="184" height="137" rx="8" fill="#fbfff2" />
      <path d="M68 73h184" stroke="#dce5d5" strokeWidth="3" /><circle cx="80" cy="61" r="3" fill="#e8896b" /><circle cx="91" cy="61" r="3" fill="#e8bd56" />
      <rect x="82" y="87" width="77" height="84" rx="6" fill="#f0b17f" /><path d="M82 138q39-50 77 0v33H82z" fill="#65927a" />
      <rect x="171" y="87" width="67" height="37" rx="6" fill="#e3eabf" /><path d="M181 105h46" stroke="#82956a" strokeWidth="5" strokeLinecap="round" />
      <rect x="171" y="134" width="67" height="37" rx="6" fill="#e5d9f6" />
      <rect x="283" y="66" width="64" height="126" rx="13" fill="#fff" stroke="#2b3d35" strokeWidth="4" /><rect x="292" y="81" width="46" height="81" rx="5" fill="#e8c0a3" /><circle cx="315" cy="175" r="5" fill="#80947c" />
    </>
  };

  return <svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{scenes[type]}</svg>;
};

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
  const requestedPage = Number(params.get('servicePage'));
  return {
    browse: params.get('publicBrowse') === '1',
    query: params.get('serviceSearch') || '',
    category: params.get('serviceCategory') || 'all',
    page: Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 89000000) : 1,
    currency: params.get('serviceCurrency') || 'all',
    budget: params.get('serviceBudget') || 'all',
    delivery: params.get('serviceDelivery') || 'all',
    rating: params.get('serviceRating') || 'all',
    level: params.get('serviceLevel') || 'all',
    availability: params.get('serviceAvailability') || 'all',
    country: params.get('serviceCountry') || '',
    timezone: params.get('serviceTimezone') || ''
  };
};

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'Unable to load public services.';
};

type SellerProfileTarget = { slug?: string; sellerId?: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// /freelancers/<public slug> (or /freelancers/<seller id> until the slug is known)
const readSellerTargetFromPath = (): SellerProfileTarget | null => {
  const match = window.location.pathname.match(/^\/freelancers\/([^/]+)\/?$/);
  if (!match) return null;
  const value = decodeURIComponent(match[1]);
  return UUID_PATTERN.test(value) ? { sellerId: value } : { slug: value.toLowerCase() };
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onGetStarted,
  onLogin,
  onBrowseJobs,
  onRequestService,
  onMessageService
}) => {
  const initialBrowseState = useMemo(readInitialBrowseState, []);
  const [isMarketplaceOpen, setIsMarketplaceOpen] = useState(initialBrowseState.browse);
  const [searchTerm, setSearchTerm] = useState(initialBrowseState.query);
  const [selectedCategory, setSelectedCategory] = useState(initialBrowseState.category);
  const [page, setPage] = useState(initialBrowseState.page);
  const [currencyFilter, setCurrencyFilter] = useState(initialBrowseState.currency);
  const [budgetFilter, setBudgetFilter] = useState(initialBrowseState.budget);
  const [deliveryFilter, setDeliveryFilter] = useState(initialBrowseState.delivery);
  const [ratingFilter, setRatingFilter] = useState(initialBrowseState.rating);
  const [sellerLevelFilter, setSellerLevelFilter] = useState(initialBrowseState.level);
  const [availabilityFilter, setAvailabilityFilter] = useState(initialBrowseState.availability);
  const [countryFilter, setCountryFilter] = useState(initialBrowseState.country);
  const [timezoneFilter, setTimezoneFilter] = useState(initialBrowseState.timezone);
  const [openHeaderMenu, setOpenHeaderMenu] = useState<'freelancers' | null>(null);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const freelancerMenuRef = useRef<HTMLDivElement>(null);
  const heroSearchRef = useRef<HTMLFormElement>(null);
  const [isHeaderSearchVisible, setIsHeaderSearchVisible] = useState(initialBrowseState.browse);
  const [services, setServices] = useState<PublicFreelancerService[]>([]);
  const [totalServices, setTotalServices] = useState(0);
  const [selectedService, setSelectedService] = useState<PublicFreelancerService | null>(null);
  const [sellerTarget, setSellerTarget] = useState<SellerProfileTarget | null>(readSellerTargetFromPath);
  const [isLoadingServices, setIsLoadingServices] = useState(false);
  const [servicesError, setServicesError] = useState('');
  const [serviceDeepLinkError, setServiceDeepLinkError] = useState('');
  const [featuredJobs, setFeaturedJobs] = useState<JobListing[]>([]);
  const [areFeaturedJobsLoading, setAreFeaturedJobsLoading] = useState(true);
  const [featuredJobsError, setFeaturedJobsError] = useState('');
  const [expandedFeaturedJobId, setExpandedFeaturedJobId] = useState<string | null>(null);
  const discovery = useMarketplaceDiscovery(isMarketplaceOpen && !selectedService);

  useEffect(() => {
    if (isMarketplaceOpen || selectedService || sellerTarget) return;
    let active = true;
    setAreFeaturedJobsLoading(true);
    setFeaturedJobsError('');
    void fetchLatestJobListings()
      .then(rows => {
        if (active) setFeaturedJobs(rows);
      })
      .catch(loadError => {
        if (active) setFeaturedJobsError(loadError instanceof Error ? loadError.message : 'Organization jobs could not be loaded.');
      })
      .finally(() => {
        if (active) setAreFeaturedJobsLoading(false);
      });
    return () => { active = false; };
  }, [isMarketplaceOpen, selectedService, sellerTarget]);

  useEffect(() => {
    if (!openHeaderMenu) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !freelancerMenuRef.current?.contains(event.target)) {
        setOpenHeaderMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenHeaderMenu(null);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openHeaderMenu]);

  useEffect(() => {
    if (!isMobileNavOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileNavOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth >= 768) setIsMobileNavOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [isMobileNavOpen]);

  useEffect(() => {
    const serviceIds = [
      ...discovery.trending,
      ...discovery.recommended,
      ...discovery.recentlyViewed
    ].map(service => service.id);
    if (!serviceIds.length) return;
    void recordMarketplaceServiceEvents(serviceIds, 'impression')
      .catch(error => console.error('Unable to record discovery-rail impressions:', error));
  }, [discovery.recommended, discovery.recentlyViewed, discovery.trending]);

  useEffect(() => {
    if (!isMarketplaceOpen) return;

    let active = true;
    const timer = window.setTimeout(() => {
      setIsLoadingServices(true);
      setServicesError('');
      const selectedCategories = categoryServiceMatches[selectedCategory] || (selectedCategory === 'all' ? undefined : [selectedCategory]);
      const normalizedQuery = searchTerm.trim().toLowerCase();
      const queryCategoryAliases = searchCategoryMatches[normalizedQuery];
      void searchPublicFreelancerServices({
        search: searchTerm,
        categories: selectedCategories,
        searchCategoryAliases: queryCategoryAliases,
        currency: currencyFilter,
        maxPrice: budgetFilter === 'all' ? undefined : Number(budgetFilter),
        maxDeliveryDays: deliveryFilter === 'all' ? undefined : Number(deliveryFilter),
        minRating: ratingFilter === 'all' ? undefined : Number(ratingFilter),
        sellerLevel: sellerLevelFilter === 'all' ? undefined : sellerLevelFilter as 'New Seller' | 'Rising Seller' | 'Top Rated' | 'Expert Seller',
        availability: availabilityFilter === 'all' ? undefined : availabilityFilter as 'available' | 'limited' | 'unavailable',
        country: countryFilter,
        timezone: timezoneFilter,
        page,
        pageSize: 24,
        sort: 'relevance'
      })
        .then(result => {
          if (!active) return;
          setServices(result.services);
          setTotalServices(result.totalCount);
          if (result.services.length) {
            void recordMarketplaceServiceEvents(result.services.map(service => service.id), 'impression')
              .catch(error => console.error('Unable to record public marketplace impressions:', error));
          }
          if (result.totalCount > 0 && page > Math.ceil(result.totalCount / 24)) {
            setPage(Math.max(1, Math.ceil(result.totalCount / 24)));
          }
        })
        .catch(error => {
          if (active) setServicesError(getErrorMessage(error));
        })
        .finally(() => {
          if (active) setIsLoadingServices(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    availabilityFilter, budgetFilter, countryFilter, currencyFilter, deliveryFilter,
    isMarketplaceOpen, page, ratingFilter, searchTerm, selectedCategory,
    sellerLevelFilter, timezoneFilter
  ]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const serviceId = params.get('marketplaceService');
    if (!serviceId || params.get('marketplaceAction') !== 'view') return;

    params.delete('marketplaceService');
    params.delete('marketplaceAction');
    params.delete('marketplaceMessage');
    params.delete('marketplace');
    const query = params.toString();
    window.history.replaceState(
      {},
      document.title,
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    );
    setIsMarketplaceOpen(true);
    void searchPublicFreelancerServices({ serviceId, pageSize: 1 })
      .then(result => {
        const service = result.services[0];
        if (!service) {
          setServiceDeepLinkError('That service is no longer available.');
          return;
        }
        setServiceDeepLinkError('');
        setSelectedService(service);
        window.history.pushState({}, document.title, buildMarketplaceServicePath(service));
      })
      .catch(error => setServiceDeepLinkError(getErrorMessage(error)));
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const sellerFromPath = readSellerTargetFromPath();
      if (sellerFromPath) {
        setSelectedService(null);
        setSellerTarget(sellerFromPath);
        return;
      }
      setSellerTarget(null);
      const match = window.location.pathname.match(/^\/services\/([^/]+)\/[^/]+\/?$/);
      if (!match) {
        setSelectedService(null);
        return;
      }
      const serviceId = decodeURIComponent(match[1]);
      void searchPublicFreelancerServices({ serviceId, pageSize: 1 })
        .then(result => {
          const service = result.services[0];
          setSelectedService(service || null);
          setServiceDeepLinkError(service ? '' : 'That service is no longer available.');
        })
        .catch(error => setServiceDeepLinkError(getErrorMessage(error)));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const updateBrowseUrl = (browse: boolean, query = '', category = 'all', nextPage = 1) => {
    const params = new URLSearchParams(window.location.search);
    if (browse) {
      params.set('publicBrowse', '1');
      if (query.trim()) params.set('serviceSearch', query.trim());
      else params.delete('serviceSearch');
      if (category !== 'all') params.set('serviceCategory', category);
      else params.delete('serviceCategory');
      if (nextPage > 1) params.set('servicePage', String(nextPage));
      else params.delete('servicePage');
      const filters: Array<[string, string, string]> = [
        ['serviceCurrency', currencyFilter, 'all'],
        ['serviceBudget', budgetFilter, 'all'],
        ['serviceDelivery', deliveryFilter, 'all'],
        ['serviceRating', ratingFilter, 'all'],
        ['serviceLevel', sellerLevelFilter, 'all'],
        ['serviceAvailability', availabilityFilter, 'all'],
        ['serviceCountry', countryFilter.trim(), ''],
        ['serviceTimezone', timezoneFilter.trim(), '']
      ];
      filters.forEach(([key, value, defaultValue]) => {
        if (!value || value === defaultValue) params.delete(key);
        else params.set(key, value);
      });
    } else {
      for (const key of [
        'publicBrowse', 'serviceSearch', 'serviceCategory', 'servicePage',
        'serviceCurrency', 'serviceBudget', 'serviceDelivery', 'serviceRating',
        'serviceLevel', 'serviceAvailability', 'serviceCountry', 'serviceTimezone'
      ]) params.delete(key);
    }

    const queryString = params.toString();
    const pathname = window.location.pathname.startsWith('/services/') || window.location.pathname.startsWith('/freelancers/')
      ? '/'
      : window.location.pathname;
    window.history.replaceState(
      {},
      document.title,
      `${pathname}${queryString ? `?${queryString}` : ''}${window.location.hash}`
    );
  };

  useEffect(() => {
    if (isMarketplaceOpen && !selectedService && !sellerTarget) {
      updateBrowseUrl(true, searchTerm, selectedCategory, page);
    }
  }, [
    availabilityFilter, budgetFilter, currencyFilter, countryFilter, deliveryFilter,
    isMarketplaceOpen, page, ratingFilter, searchTerm, selectedCategory, selectedService, sellerTarget,
    sellerLevelFilter, timezoneFilter
  ]);

  const openMarketplace = (query = '', category = 'all') => {
    setOpenHeaderMenu(null);
    setSelectedService(null);
    setServiceDeepLinkError('');
    setSearchTerm(query);
    setSelectedCategory(category);
    setPage(1);
    setIsMarketplaceOpen(true);
    updateBrowseUrl(true, query, category, 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    openMarketplace(searchTerm, selectedCategory);
  };

  useEffect(() => {
    if (isMarketplaceOpen || selectedService || sellerTarget) {
      setIsHeaderSearchVisible(true);
      return;
    }

    const heroSearch = heroSearchRef.current;
    if (!heroSearch) {
      setIsHeaderSearchVisible(true);
      return;
    }

    let observer: IntersectionObserver | null = null;
    const observeHeroSearch = () => {
      observer?.disconnect();
      observer = new IntersectionObserver(([entry]) => {
        setIsHeaderSearchVisible(!entry.isIntersecting);
      }, {
        rootMargin: `-${getComputedStyle(document.documentElement).getPropertyValue('--landing-topbar-height').trim() || '88px'} 0px 0px 0px`,
        threshold: 0
      });
      observer.observe(heroSearch);
    };

    observeHeroSearch();
    window.addEventListener('resize', observeHeroSearch);
    return () => {
      window.removeEventListener('resize', observeHeroSearch);
      observer?.disconnect();
    };
  }, [isMarketplaceOpen, selectedService, sellerTarget]);

  const filteredServices = services;

  const handleCategorySelect = (category: string) => {
    openMarketplace('', category);
  };

  const openServiceDetails = (service: PublicFreelancerService) => {
    setServiceDeepLinkError('');
    setSellerTarget(null);
    setIsMarketplaceOpen(true);
    setSelectedService(service);
    window.history.pushState({}, document.title, buildMarketplaceServicePath(service));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openSellerProfile = (sellerId: string) => {
    setServiceDeepLinkError('');
    setSelectedService(null);
    setSellerTarget({ sellerId });
    window.history.pushState({}, document.title, `/freelancers/${encodeURIComponent(sellerId)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeSellerProfile = () => {
    setSellerTarget(null);
    setSelectedService(null);
    const params = new URLSearchParams(window.location.search);
    const queryString = params.toString();
    window.history.pushState({}, document.title, `/${queryString ? `?${queryString}` : ''}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isCategoryActive = (category: string) =>
    selectedCategory === category || (categoryServiceMatches[selectedCategory] || []).includes(category);

  const closeMarketplace = () => {
    setOpenHeaderMenu(null);
    setSelectedService(null);
    setSellerTarget(null);
    setServiceDeepLinkError('');
    setIsMarketplaceOpen(false);
    setSearchTerm('');
    setSelectedCategory('all');
    setPage(1);
    setCurrencyFilter('all');
    setBudgetFilter('all');
    setDeliveryFilter('all');
    setRatingFilter('all');
    setSellerLevelFilter('all');
    setAvailabilityFilter('all');
    setCountryFilter('');
    setTimezoneFilter('');
    updateBrowseUrl(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isProjectApplicationLink = new URLSearchParams(window.location.search).get('apply') === '1';
  const shouldShowDockedSearch = isHeaderSearchVisible && !isMobileNavOpen;

  return (
    <div className={sellerTarget ? 'landing-page landing-seller-profile' : 'landing-page'}>
      <header className="landing-fiverr-header">
        <div className={`landing-fiverr-topbar ${shouldShowDockedSearch ? 'search-visible' : 'search-hidden'}`}>
          <button
            type="button"
            className="landing-mobile-menu-toggle"
            onClick={() => setIsMobileNavOpen(open => !open)}
            aria-label={isMobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMobileNavOpen}
            aria-controls="landing-mobile-nav"
          >
            {isMobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="landing-mobile-center-slot">
            <button type="button" className="landing-logo" onClick={closeMarketplace} aria-label="Trainluna home">
              <span>trainluna</span><i>.</i>
            </button>
            <form className="landing-fiverr-header-search" onSubmit={handleSearch} role="search">
              <input
                className="landing-header-search-input-desktop"
                aria-label="Search services"
                placeholder="What service are you looking for today?"
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
              />
              <input
                className="landing-header-search-input-mobile"
                aria-label="Search services"
                placeholder="Find services"
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
              />
              <button type="submit" aria-label="Search"><Search /></button>
            </form>
          </div>
          <nav className="landing-fiverr-header-actions" aria-label="Main navigation">
            <div ref={freelancerMenuRef} className="landing-header-menu-wrap landing-header-freelancer">
              <button
                type="button"
                className="landing-header-menu-trigger"
                aria-haspopup="menu"
                aria-expanded={openHeaderMenu === 'freelancers'}
                onClick={() => setOpenHeaderMenu(current => current === 'freelancers' ? null : 'freelancers')}
              >
                <span>Join Trainluna</span><ChevronDown size={17} />
              </button>
              {openHeaderMenu === 'freelancers' && (
                <div className="landing-header-dropdown" role="menu">
                  <button type="button" role="menuitem" onClick={() => { setOpenHeaderMenu(null); onGetStarted(); }}>
                    Join as a freelancer
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setOpenHeaderMenu(null); onGetStarted(undefined, 'client'); }}>
                    Join as an organization
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setOpenHeaderMenu(null); onBrowseJobs(); }}>
                    Browse jobs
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
        {isMobileNavOpen && (
          <div className="landing-mobile-nav-backdrop" onClick={() => setIsMobileNavOpen(false)}>
            <nav
              id="landing-mobile-nav"
              className="landing-mobile-nav-panel"
              aria-label="Mobile navigation"
              onClick={event => event.stopPropagation()}
            >
              <button type="button" onClick={() => { setIsMobileNavOpen(false); onBrowseJobs(); }}>
                Find jobs
              </button>
              <p>Browse services</p>
              {categories.map(category => (
                <button
                  type="button"
                  key={category.name}
                  onClick={() => { setIsMobileNavOpen(false); handleCategorySelect(category.name); }}
                >
                  {category.name}
                </button>
              ))}
            </nav>
          </div>
        )}
      </header>

      {!sellerTarget && (
        <nav className="landing-fiverr-category-bar" aria-label="Service categories">
          <div>
            <button type="button" onClick={onBrowseJobs}>Find jobs</button>
            {categories.map(category => (
              <button key={category.name} type="button" onClick={() => handleCategorySelect(category.name)}>
                {category.name}
              </button>
            ))}
          </div>
        </nav>
      )}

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

      {sellerTarget ? (
        <main>
          <MarketplaceSellerProfilePage
            target={sellerTarget}
            onBack={closeSellerProfile}
            onSelectService={openServiceDetails}
            onContact={onMessageService}
            onLogin={onLogin}
            onResolved={profile => {
              const slugPath = `/freelancers/${encodeURIComponent(profile.public_slug)}`;
              if (window.location.pathname !== slugPath) window.history.replaceState({}, document.title, slugPath);
            }}
          />
        </main>
      ) : isMarketplaceOpen ? selectedService ? (
        <main>
          <ServiceGigDetailPage
            service={selectedService}
            relatedServices={services}
            onBack={() => {
              window.history.back();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSelectService={openServiceDetails}
            onRequest={() => onRequestService(selectedService.id)}
            onSubscribe={() => onRequestService(selectedService.id)}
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
              <p className="landing-eyebrow">Trainluna marketplace</p>
              <h1>{searchTerm ? `Results for “${searchTerm}”` : 'Explore services'}</h1>
              <p>{isLoadingServices ? 'Loading published services...' : `${totalServices.toLocaleString()} services available from independent freelancers.`}</p>
            </div>
            <form className="landing-marketplace-search" onSubmit={handleSearch} role="search">
              <Search />
              <input
                aria-label="Search marketplace services"
                placeholder="What service are you looking for?"
                value={searchTerm}
                onChange={event => { setSearchTerm(event.target.value); setPage(1); }}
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
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="sr-only" htmlFor="public-marketplace-currency">Currency</label>
            <select id="public-marketplace-currency" value={currencyFilter} onChange={event => { setCurrencyFilter(event.target.value); setBudgetFilter('all'); setPage(1); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="all">All currencies</option>
              {MARKETPLACE_CURRENCIES.map(currency => <option key={currency.code} value={currency.code}>{currency.code} · {currency.name}</option>)}
            </select>
            <label className="sr-only" htmlFor="public-marketplace-budget">Maximum price</label>
            <select id="public-marketplace-budget" value={budgetFilter} disabled={currencyFilter === 'all'} onChange={event => { setBudgetFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50">
              <option value="all">Any price</option>
              {[5000, 15000, 50000, 100000].map(amount => <option key={amount} value={amount}>{`Up to ${formatMarketplacePrice(amount, currencyFilter === 'all' ? 'USD' : currencyFilter)}`}</option>)}
            </select>
            <label className="sr-only" htmlFor="public-marketplace-delivery">Delivery speed</label>
            <select id="public-marketplace-delivery" value={deliveryFilter} onChange={event => { setDeliveryFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="all">Any delivery time</option>
              <option value="1">Up to 1 day</option>
              <option value="3">Up to 3 days</option>
              <option value="7">Up to 7 days</option>
              <option value="14">Up to 14 days</option>
            </select>
            <label className="sr-only" htmlFor="public-marketplace-rating">Minimum rating</label>
            <select id="public-marketplace-rating" value={ratingFilter} onChange={event => { setRatingFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="all">Any rating</option>
              <option value="4">4+ stars</option>
              <option value="4.5">4.5+ stars</option>
            </select>
            <label className="sr-only" htmlFor="public-marketplace-level">Seller level</label>
            <select id="public-marketplace-level" value={sellerLevelFilter} onChange={event => { setSellerLevelFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="all">All seller levels</option>
              <option value="New Seller">New Seller</option>
              <option value="Rising Seller">Rising Seller</option>
              <option value="Top Rated">Top Rated</option>
              <option value="Expert Seller">Expert Seller</option>
            </select>
            <label className="sr-only" htmlFor="public-marketplace-availability">Seller availability</label>
            <select id="public-marketplace-availability" value={availabilityFilter} onChange={event => { setAvailabilityFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="all">Any availability</option>
              <option value="available">Available</option>
              <option value="limited">Limited</option>
              <option value="unavailable">Unavailable</option>
            </select>
            <label className="sr-only" htmlFor="public-marketplace-country">Freelancer country</label>
            <input id="public-marketplace-country" value={countryFilter} onChange={event => { setCountryFilter(event.target.value); setPage(1); }} placeholder="Freelancer country" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <label className="sr-only" htmlFor="public-marketplace-timezone">Freelancer time zone</label>
            <input id="public-marketplace-timezone" value={timezoneFilter} onChange={event => { setTimezoneFilter(event.target.value); setPage(1); }} placeholder="Freelancer time zone" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </div>

          <MarketplaceDiscoveryRail
            title="Trending services"
            services={discovery.trending}
            onSelectService={openServiceDetails}
          />
          {serviceDeepLinkError && (
            <p role="alert" className="mb-4 text-sm text-rose-700">{serviceDeepLinkError}</p>
          )}
          <MarketplaceDiscoveryRail
            title="Recommended for you"
            services={discovery.recommended}
            onSelectService={openServiceDetails}
          />
          <MarketplaceDiscoveryRail
            title="Recently viewed"
            services={discovery.recentlyViewed}
            onSelectService={openServiceDetails}
          />
          {discovery.error && !discovery.trending.length && !discovery.recommended.length && !discovery.recentlyViewed.length && (
            <p role="alert" className="mb-4 text-sm text-rose-700">Marketplace discovery: {discovery.error}</p>
          )}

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
                {filteredServices.map(service => (
                  <article className="landing-service-card" key={service.id}>
                    <ServiceMediaCarousel
                      media={getServiceMedia(service)}
                      alt={service.title}
                      className="landing-service-card-media"
                      onSelect={() => openServiceDetails(service)}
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
                          onClick={() => openServiceDetails(service)}
                        >
                          {service.title}
                        </button>
                      </h2>
                      <FreelancerExperienceRating
                        rating={service.seller_experience_rating}
                        reviewCount={service.seller_experience_review_count}
                      />
                      {Number(service.service_review_count || 0) > 0 && (
                        <p className="inline-flex items-center gap-1 text-xs text-amber-700" aria-label={`${Number(service.service_rating).toFixed(1)} stars from ${Number(service.service_review_count)} service reviews`}>
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                          {Number(service.service_rating).toFixed(1)} <span className="text-slate-400">({Number(service.service_review_count)} service reviews)</span>
                        </p>
                      )}
                      <p className="landing-service-description">{service.description}</p>
                      <div className="landing-service-meta">
                        <span><Clock3 /> {service.delivery_days} days delivery</span>
                        <strong>From {formatMarketplacePrice(service.price_amount, service.currency)}</strong>
                      </div>
                      <button
                        type="button"
                        className="landing-service-request"
                        onClick={() => openServiceDetails(service)}
                      >
                        View details
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {totalServices > 24 && (
                <div className="landing-marketplace-load-more">
                  <button
                    type="button"
                    disabled={page <= 1 || isLoadingServices}
                    onClick={() => {
                      const nextPage = Math.max(1, page - 1);
                      setPage(nextPage);
                      updateBrowseUrl(true, searchTerm, selectedCategory, nextPage);
                    }}
                  >Previous</button>
                  <span>Page {page} of {Math.ceil(totalServices / 24)} · {totalServices.toLocaleString()} services</span>
                  <button
                    type="button"
                    disabled={page >= Math.ceil(totalServices / 24) || isLoadingServices}
                    onClick={() => {
                      const nextPage = page + 1;
                      setPage(nextPage);
                      updateBrowseUrl(true, searchTerm, selectedCategory, nextPage);
                    }}
                  >Next</button>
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
            Service requests are submitted to the freelancer. Payment is not collected on Trainluna yet.
          </p>
        </main>
      ) : (
        <main>
          <section className="landing-fiverr-hero">
            <img className="landing-fiverr-hero-bg" src={heroImage} alt="" />
            <div className="landing-fiverr-hero-overlay" />
            <div className="landing-fiverr-hero-content">
              <p className="landing-eyebrow landing-home-eyebrow">A better way to get work done</p>
              <h1>Our freelancers<br /><span>will take it from here</span></h1>
              <form ref={heroSearchRef} className="landing-fiverr-search" onSubmit={handleSearch} role="search">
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

          <LandingTopTalent
            onSelectService={openServiceDetails}
            onSelectSeller={openSellerProfile}
            onExplore={() => openMarketplace()}
            onExploreCategory={handleCategorySelect}
          />

          <section className="landing-market-categories landing-container" aria-labelledby="landing-categories-title">
            <h2 id="landing-categories-title">Explore the marketplace</h2>
            <div className="landing-market-categories-row">
              {categories.map(category => {
                const Icon = category.icon;
                return (
                  <button key={category.name} type="button" onClick={() => handleCategorySelect(category.name)}>
                    <span className="landing-category-art"><PopularServiceArt type={category.art} /></span>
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
                return (
                  <button
                    className="landing-popular-card"
                    key={service.title}
                    type="button"
                    onClick={() => openMarketplace(service.search)}
                  >
                    <span className="landing-popular-card-art" style={{ '--service-accent': service.accent } as React.CSSProperties}>
                      <PopularServiceArt type={service.art} />
                    </span>
                    <span className="landing-popular-card-title">{service.title}<ArrowUpRight size={18} /></span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="landing-job-opportunities landing-container" aria-labelledby="landing-jobs-title">
            <div className="landing-job-opportunities-heading">
              <div>
                <p className="landing-eyebrow">Organization openings</p>
                <h2 id="landing-jobs-title">Latest jobs</h2>
                <p>Recent opportunities posted by organizations on Trainluna.</p>
              </div>
              <button type="button" onClick={onBrowseJobs}>
                Browse all jobs <ArrowUpRight size={18} />
              </button>
            </div>
            {areFeaturedJobsLoading ? (
              <div className="landing-jobs-status" role="status">Loading the latest jobs…</div>
            ) : featuredJobsError ? (
              <div className="landing-jobs-status is-error" role="alert">
                <span>Organization jobs could not be loaded: {featuredJobsError}</span>
                <button type="button" onClick={onBrowseJobs}>Open jobs page</button>
              </div>
            ) : featuredJobs.length === 0 ? (
              <div className="landing-jobs-status">
                No new organization jobs right now. Check back soon for fresh opportunities.
              </div>
            ) : (
              <div className="landing-jobs-grid">
                {featuredJobs.map(job => {
                  const expanded = expandedFeaturedJobId === job.id;
                  const detailsId = `featured-job-details-${job.id}`;
                  return (
                    <article className="landing-job-card" key={job.id}>
                      <div className="landing-job-company">
                        <span className="landing-job-company-icon"><Building2 aria-hidden="true" /></span>
                        <strong>{job.organization_name}</strong>
                        {formatJobPostedDate(job.created_at) && (
                          <time dateTime={job.created_at}>Posted {formatJobPostedDate(job.created_at)}</time>
                        )}
                      </div>
                      <h3>{job.title}</h3>
                      <div className="landing-job-details">
                        <span>{job.employment_type}</span>
                        <span>{job.workplace_type}</span>
                        {job.location && <span>{job.location}</span>}
                        <span className="landing-job-status">{job.status === 'published' ? 'Open' : 'Closed'}</span>
                      </div>
                      <p className="landing-job-salary">{formatJobSalary(job)}</p>
                      <button
                        type="button"
                        className="landing-job-card-trigger"
                        aria-expanded={expanded}
                        aria-controls={detailsId}
                        onClick={() => setExpandedFeaturedJobId(expanded ? null : job.id)}
                      >
                        {expanded ? 'Hide details' : 'View job details'} <ArrowUpRight aria-hidden="true" />
                      </button>
                      <div className="landing-job-expanded" id={detailsId} hidden={!expanded}>
                        <p className="landing-job-expanded-status">
                          <strong>Job status</strong>
                          <span>{job.status === 'published' ? 'Open' : 'Closed'}</span>
                        </p>
                        <p>{job.description}</p>
                        {job.requirements && <p><strong>Requirements:</strong> {job.requirements}</p>}
                        {job.application_deadline && (
                          <p className="landing-job-expanded-deadline">
                            Apply by {new Date(`${job.application_deadline}T00:00:00`).toLocaleDateString()}
                          </p>
                        )}
                        <button type="button" onClick={onBrowseJobs}>Open jobs page to apply</button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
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
              <button type="button" onClick={() => onGetStarted()}>Create your Trainluna profile</button>
            </p>
          </section>
        </main>
      )}

      <footer className="landing-footer trainluna-footer">
        <div className="trainluna-footer-card">
          <div className="landing-container landing-footer-columns trainluna-footer-columns">
            <div className="trainluna-footer-brand">
              <button className="landing-logo trainluna-footer-logo" type="button" onClick={closeMarketplace} aria-label="Trainluna home">
                <span>trainluna</span><i>.</i>
              </button>
              <p>Connecting clients with skilled freelancers and meaningful project work.</p>
            </div>
            <div>
              <h3>Explore services</h3>
              <ul>
                <li><button type="button" onClick={() => handleCategorySelect('Graphics & Design')}>Graphics &amp; Design</button></li>
                <li><button type="button" onClick={() => handleCategorySelect('Programming & Tech')}>Programming &amp; Tech</button></li>
                <li><button type="button" onClick={() => handleCategorySelect('Digital Marketing')}>Digital Marketing</button></li>
                <li><button type="button" onClick={() => handleCategorySelect('Video & Animation')}>Video &amp; Animation</button></li>
                <li><button type="button" onClick={() => handleCategorySelect('Software QA')}>Software QA</button></li>
                <li><button type="button" onClick={() => handleCategorySelect('UX Research')}>UX Research</button></li>
                <li><button type="button" onClick={() => handleCategorySelect('Voice & Data Collection')}>Voice &amp; Data Collection</button></li>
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
              <h3>For freelancers</h3>
              <ul>
                <li><button type="button" onClick={() => onGetStarted()}>Become a freelancer</button></li>
                <li><button type="button" onClick={() => openMarketplace()}>Find services</button></li>
              </ul>
            </div>
          </div>
          <div className="landing-container trainluna-footer-bottom">
            <nav className="trainluna-footer-legal" aria-label="About and legal">
              <button type="button" onClick={closeMarketplace}>About Trainluna</button>
              <a href="/terms">Terms &amp; Conditions</a>
              <a href="/privacy">Privacy Policy</a>
            </nav>
            <span className="trainluna-footer-copyright">© Trainluna 2026. All rights reserved.</span>
            <div className="trainluna-footer-locale" aria-label="Language English, currency Kenyan shilling">
              <Globe size={15} aria-hidden="true" />
              <span>English</span>
              <strong>Seller-set currencies</strong>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
