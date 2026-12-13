import React, { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  BriefcaseBusiness,
  ChevronLeft,
  Check,
  Clock3,
  Heart,
  ImagePlus,
  LoaderCircle,
  Minus,
  Smartphone,
  Plus,
  Search,
  SlidersHorizontal,
  ShoppingBag,
  Star,
  RotateCcw,
  Trash2,
  X
} from 'lucide-react';
import {
  formatMarketplacePrice,
  getMarketplaceCurrencyForCountry,
  getMarketplaceCurrencyPrecision,
  isMarketplaceCurrency,
  MARKETPLACE_CURRENCIES
} from '../lib/marketplaceCurrency';
import type { MarketplaceCurrency } from '../lib/marketplaceCurrency';
import { ServiceGigDetailPage } from './ServiceGigDetailPage';
import { ServiceMediaCarousel } from './ServiceMediaCarousel';
import { MarketplaceDiscoveryRail } from './MarketplaceDiscoveryRail';
import { FreelancerMessagePopup } from './FreelancerMessagePopup';
import { FreelancerExperienceRating, FreelancerTierBadge } from './FreelancerExperienceRating';
import MarketplaceOrderWorkspace from './MarketplaceOrderWorkspace';
import MarketplaceDashboard from './MarketplaceDashboard';
import MarketplaceBuyerBriefs from './MarketplaceBuyerBriefs';
import { useApp } from '../context/AppContext';
import { isCloudinaryConfigured, uploadToCloudinary } from '../lib/cloudinary';
import {
  createServiceOrderRequest,
  createMarketplaceSubscription,
  beginMarketplacePayment,
  fetchMarketplacePayment,
  fetchMarketplacePaymentQuote,
  MarketplacePaymentQuote,
  deleteFreelancerService,
  fetchFavoriteServiceIds,
  fetchFreelancerServices,
  fetchMyServiceOrderRequests,
  waitForMarketplacePayment,
  getServicePackage,
  getServiceMedia,
  getServicePackages,
  FreelancerService,
  FreelancerServiceDraft,
  ServiceMediaItem,
  ServicePackageTier,
  ServiceOrderRequest,
  MarketplaceSubscriptionPeriod,
  saveFreelancerService,
  recordMarketplaceServiceEvents,
  searchPublicFreelancerServices,
  fetchPublicMarketplaceCategories,
  setServiceFavorite,
  startFreelancerServiceConversation
} from '../lib/freelancerMarketplaceService';
import { useMarketplaceDiscovery } from '../hooks/useMarketplaceDiscovery';
import { buildMarketplaceServicePath } from '../lib/marketplaceSeoShared';

type MarketplaceView = 'dashboard' | 'browse' | 'saved' | 'my-services' | 'orders' | 'briefs';
type OrderRequestStep = 'options' | 'details';
type MarketplaceFilterDraft = {
  category: string;
  seller: string;
  currency: string;
  budget: string;
  delivery: string;
  rating: string;
  sellerLevel: string;
  availability: string;
  country: string;
  timezone: string;
  sortOrder: string;
};
type ServiceForm = {
  title: string;
  description: string;
  category: string;
  priceAmount: string;
  currency: MarketplaceCurrency;
  deliveryDays: string;
  standardPriceAmount: string;
  standardDeliveryDays: string;
  standardDescription: string;
  premiumPriceAmount: string;
  premiumDeliveryDays: string;
  premiumDescription: string;
  weeklySubscriptionEnabled: boolean;
  monthlySubscriptionEnabled: boolean;
  media: ServiceMediaItem[];
  status: 'draft' | 'published' | 'paused';
};

const fallbackMarketplaceCategories = [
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

const MAX_SERVICE_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_SERVICE_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_SERVICE_IMAGES = 3;
const SERVICE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const SERVICE_VIDEO_TYPES = new Set(['video/mp4', 'video/webm']);

const homeFallbackCategories = [
  { category: 'Software QA', title: 'Software QA & testing', image: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=700&auto=format&fit=crop&q=80' },
  { category: 'Web Development', title: 'Website development', image: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=700&auto=format&fit=crop&q=80' },
  { category: 'Graphics & Design', title: 'Graphics & design', image: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=700&auto=format&fit=crop&q=80' },
  { category: 'Digital Marketing', title: 'Digital marketing', image: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=700&auto=format&fit=crop&q=80' }
];

const emptyServiceForm: ServiceForm = {
  title: '',
  description: '',
  category: fallbackMarketplaceCategories[0],
  priceAmount: '',
  currency: 'USD',
  deliveryDays: '3',
  standardPriceAmount: '',
  standardDeliveryDays: '',
  standardDescription: '',
  premiumPriceAmount: '',
  premiumDeliveryDays: '',
  premiumDescription: '',
  weeklySubscriptionEnabled: false,
  monthlySubscriptionEnabled: false,
  media: [],
  status: 'published'
};

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
};

const getMarketplaceErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return fallback;
};

export const FreelancerMarketplace: React.FC<{ isHome?: boolean }> = ({ isHome = false }) => {
  const { role, testerProfile, clientProfile, setActiveTab } = useApp();
  const homeListingRef = useRef<HTMLElement | null>(null);
  const isSeller = role === 'tester';
  const displayName = isSeller ? testerProfile.name : clientProfile.name;
  const firstName = displayName.trim().split(/\s+/)[0] || 'there';
  const profileFields = isSeller
    ? [
      testerProfile.name,
      testerProfile.avatar,
      testerProfile.country,
      testerProfile.headline || '',
      testerProfile.bio || '',
      testerProfile.skills?.length ? 'skills' : '',
      testerProfile.languages?.length ? 'languages' : ''
    ]
    : [
      clientProfile.name,
      clientProfile.company,
      clientProfile.contactPerson || '',
      clientProfile.email,
      clientProfile.phone || '',
      clientProfile.avatar,
      clientProfile.industry || '',
      clientProfile.website || ''
    ];
  const profileCompletion = Math.round(
    (profileFields.filter(value => value.trim().length > 0).length / profileFields.length) * 100
  );
  const [view, setView] = useState<MarketplaceView>(() => {
    if (isHome) return 'browse';
    const requestedView = new URLSearchParams(window.location.search).get('marketplaceView');
    if (requestedView === 'dashboard') return 'dashboard';
    if (requestedView === 'orders') return 'orders';
    if (requestedView === 'briefs') return 'briefs';
    if (requestedView === 'my-services' && isSeller) return 'my-services';
    if (requestedView === 'saved') return 'saved';
    return 'browse';
  });
  const [services, setServices] = useState<FreelancerService[]>([]);
  const [sellerServices, setSellerServices] = useState<FreelancerService[]>([]);
  const [categories, setCategories] = useState<string[]>(fallbackMarketplaceCategories);
  const [categoryLoadError, setCategoryLoadError] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [orders, setOrders] = useState<ServiceOrderRequest[]>([]);
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('serviceSearch') || '');
  const [categoryFilter, setCategoryFilter] = useState(() => {
    const requestedCategory = new URLSearchParams(window.location.search).get('serviceCategory');
    return requestedCategory && categories.includes(requestedCategory) ? requestedCategory : 'all';
  });
  const [sellerFilter, setSellerFilter] = useState(() => new URLSearchParams(window.location.search).get('serviceSeller') || 'all');
  const [currencyFilter, setCurrencyFilter] = useState(() => {
    const requestedCurrency = new URLSearchParams(window.location.search).get('serviceCurrency');
    return requestedCurrency && isMarketplaceCurrency(requestedCurrency) ? requestedCurrency : 'all';
  });
  const [budgetFilter, setBudgetFilter] = useState(() => new URLSearchParams(window.location.search).get('serviceBudget') || 'all');
  const [deliveryFilter, setDeliveryFilter] = useState(() => new URLSearchParams(window.location.search).get('serviceDelivery') || 'all');
  const [ratingFilter, setRatingFilter] = useState(() => new URLSearchParams(window.location.search).get('serviceRating') || 'all');
  const [sellerLevelFilter, setSellerLevelFilter] = useState(() => new URLSearchParams(window.location.search).get('serviceLevel') || 'all');
  const [availabilityFilter, setAvailabilityFilter] = useState(() => new URLSearchParams(window.location.search).get('serviceAvailability') || 'all');
  const [countryFilter, setCountryFilter] = useState(() => new URLSearchParams(window.location.search).get('serviceCountry') || '');
  const [timezoneFilter, setTimezoneFilter] = useState(() => new URLSearchParams(window.location.search).get('serviceTimezone') || '');
  const [sortOrder, setSortOrder] = useState(() => new URLSearchParams(window.location.search).get('serviceSort') || 'relevance');
  const [filterDraft, setFilterDraft] = useState<MarketplaceFilterDraft>({
    category: categoryFilter,
    seller: sellerFilter,
    currency: currencyFilter,
    budget: budgetFilter,
    delivery: deliveryFilter,
    rating: ratingFilter,
    sellerLevel: sellerLevelFilter,
    availability: availabilityFilter,
    country: countryFilter,
    timezone: timezoneFilter,
    sortOrder
  });
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterTriggerRef = useRef<HTMLButtonElement | null>(null);
  const filterDialogRef = useRef<HTMLElement | null>(null);
  const [page, setPage] = useState(() => {
    const requestedPage = Number(new URLSearchParams(window.location.search).get('servicePage'));
    return Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 89000000) : 1;
  });
  const [totalServices, setTotalServices] = useState(0);
  const [searchRevision, setSearchRevision] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [savingServiceId, setSavingServiceId] = useState<string | null>(null);
  const [form, setForm] = useState<ServiceForm | null>(null);
  const [editingService, setEditingService] = useState<FreelancerService | null>(null);
  const [detailsService, setDetailsService] = useState<FreelancerService | null>(null);
  const [orderingService, setOrderingService] = useState<FreelancerService | null>(null);
  const [messageConversationId, setMessageConversationId] = useState<string | null>(null);
  const [isStartingConversation, setIsStartingConversation] = useState(false);
  const [orderPackageTier, setOrderPackageTier] = useState<ServicePackageTier>('basic');
  const [subscriptionPeriod, setSubscriptionPeriod] = useState<MarketplaceSubscriptionPeriod | null>(null);
  const [orderRequestStep, setOrderRequestStep] = useState<OrderRequestStep>('options');
  const [orderQuantity, setOrderQuantity] = useState(1);
  const [requirements, setRequirements] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentDialogOrder, setPaymentDialogOrder] = useState<ServiceOrderRequest | null>(null);
  const [paymentPhone, setPaymentPhone] = useState('');
  const [paymentDialogError, setPaymentDialogError] = useState('');
  const [paymentQuote, setPaymentQuote] = useState<MarketplacePaymentQuote | null>(null);
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);
  const [workspaceOrderId, setWorkspaceOrderId] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [mediaUploadError, setMediaUploadError] = useState('');
  const discovery = useMarketplaceDiscovery(view === 'browse' && !detailsService);

  useEffect(() => {
    let isCurrent = true;
    void fetchPublicMarketplaceCategories().then(activeCategories => {
      if (!isCurrent) return;
      setCategories(activeCategories);
      setCategoryLoadError('');
      setCategoryFilter(current => current === 'all' || activeCategories.includes(current) ? current : 'all');
      setForm(current => {
        if (!current || activeCategories.length === 0 || activeCategories.includes(current.category)) return current;
        return { ...current, category: activeCategories[0] };
      });
    }).catch(categoryError => {
      if (!isCurrent) return;
      console.error('Marketplace categories could not be loaded:', categoryError);
      setCategoryLoadError('Marketplace categories could not be loaded. Showing the saved category list until the catalog service is available.');
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  const homeCategoryCards = useMemo(() => categories.map(category =>
    homeFallbackCategories.find(item => item.category === category) || {
      category,
      title: category,
      image: homeFallbackCategories[0].image
    }
  ), [categories]);

  useEffect(() => {
    const serviceIds = [
      ...discovery.trending,
      ...discovery.recommended,
      ...discovery.recentlyViewed
    ].map(service => service.id);
    if (!serviceIds.length) return;
    void recordMarketplaceServiceEvents(serviceIds, 'impression')
      .catch(discoveryError => console.error('Unable to record marketplace discovery impressions:', discoveryError));
  }, [discovery.recommended, discovery.recentlyViewed, discovery.trending]);

  const beginOrderRequest = useCallback((service: FreelancerService, packageTier: ServicePackageTier = 'basic') => {
    setRequirements('');
    setOrderQuantity(1);
    setOrderPackageTier(packageTier);
    setSubscriptionPeriod(null);
    setOrderRequestStep('options');
    setError('');
    setOrderingService(service);
  }, []);

  const beginSubscriptionRequest = useCallback((
    service: FreelancerService,
    packageTier: ServicePackageTier,
    period: MarketplaceSubscriptionPeriod
  ) => {
    setRequirements('');
    setOrderQuantity(1);
    setOrderPackageTier(packageTier);
    setSubscriptionPeriod(period);
    setOrderRequestStep('details');
    setError('');
    setOrderingService(service);
  }, []);

  const startConversation = useCallback(async (serviceId: string, buyerId?: string) => {
    setIsStartingConversation(true);
    setError('');
    try {
      const conversationId = await startFreelancerServiceConversation(serviceId, buyerId);
      const params = new URLSearchParams(window.location.search);
      for (const key of ['publicBrowse', 'marketplaceService', 'marketplaceMessage', 'conversationId']) {
        params.delete(key);
      }
      const query = params.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
      setMessageConversationId(conversationId);
    } catch (conversationError) {
      setError(getMarketplaceErrorMessage(conversationError, 'Unable to open a conversation.'));
    } finally {
      setIsStartingConversation(false);
    }
  }, [setActiveTab]);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [own, favorites, myOrders] = await Promise.all([
        isSeller ? fetchFreelancerServices({ sellerOnly: true }) : Promise.resolve([]),
        fetchFavoriteServiceIds(),
        fetchMyServiceOrderRequests()
      ]);
      setSellerServices(own);
      setFavoriteIds(favorites);
      setOrders(myOrders);
      setSearchRevision(revision => revision + 1);
    } catch (loadError) {
      setError(getMarketplaceErrorMessage(loadError, 'Unable to load marketplace data.'));
    } finally {
      setIsLoading(false);
    }
  }, [categories, isSeller]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const paymentId = new URLSearchParams(window.location.search).get('marketplacePaymentSuccess');
    if (!paymentId) return;
    let active = true;
    void fetchMarketplacePayment(paymentId).then(payment => {
      if (!active || payment.status !== 'paid') return;
      setView('orders');
      setNotice('Payment successful. Your order is confirmed and ready for the freelancer.');
      void refresh();
    }).catch(() => {
      // Do not show a success state unless the server confirms this payment belongs to the signed-in user.
    });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    if (!paymentDialogOrder) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !payingOrderId) setPaymentDialogOrder(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [paymentDialogOrder, payingOrderId]);

  useEffect(() => {
    if (view !== 'browse' && view !== 'saved') return;
    let active = true;
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setError('');
      void searchPublicFreelancerServices({
        search,
        category: categoryFilter,
        currency: currencyFilter,
        sellerName: sellerFilter === 'all' ? undefined : sellerFilter,
        maxPrice: budgetFilter === 'all' ? undefined : Number(budgetFilter),
        maxDeliveryDays: deliveryFilter === 'all' ? undefined : Number(deliveryFilter),
        minRating: ratingFilter === 'all' ? undefined : Number(ratingFilter),
        sellerLevel: sellerLevelFilter === 'all' ? undefined : sellerLevelFilter as 'New Seller' | 'Rising Seller' | 'Top Rated' | 'Expert Seller',
        availability: availabilityFilter === 'all' ? undefined : availabilityFilter as 'available' | 'limited' | 'unavailable',
        country: countryFilter,
        timezone: timezoneFilter,
        page,
        pageSize: 24,
        savedOnly: view === 'saved',
        sort: sortOrder === 'price-low' ? 'price_low'
          : sortOrder === 'price-high' ? 'price_high'
            : sortOrder === 'delivery' ? 'delivery'
              : sortOrder === 'rating' ? 'rating'
                : sortOrder === 'newest' ? 'newest'
                  : 'relevance'
      }).then(result => {
        if (!active) return;
        setServices(result.services);
        setTotalServices(result.totalCount);
        if (result.services.length) {
          void recordMarketplaceServiceEvents(result.services.map(service => service.id), 'impression')
            .catch(impressionError => console.error('Unable to record marketplace search impressions:', impressionError));
        }
        if (result.totalCount > 0 && page > Math.ceil(result.totalCount / 24)) {
          setPage(Math.max(1, Math.ceil(result.totalCount / 24)));
        }
      }).catch(searchError => {
        if (active) setError(getMarketplaceErrorMessage(searchError, 'Unable to search marketplace services.'));
      }).finally(() => {
        if (active) setIsLoading(false);
      });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    availabilityFilter, budgetFilter, categoryFilter, countryFilter, currencyFilter, deliveryFilter,
    timezoneFilter,
    page, ratingFilter, search, searchRevision, sellerFilter, sellerLevelFilter, sortOrder, view
  ]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const values: Array<[string, string, string]> = [
      ['serviceSearch', search.trim(), ''],
      ['serviceCategory', categoryFilter, 'all'],
      ['serviceSeller', sellerFilter, 'all'],
      ['serviceCurrency', currencyFilter, 'all'],
      ['serviceBudget', budgetFilter, 'all'],
      ['serviceDelivery', deliveryFilter, 'all'],
      ['serviceRating', ratingFilter, 'all'],
      ['serviceLevel', sellerLevelFilter, 'all'],
      ['serviceAvailability', availabilityFilter, 'all'],
      ['serviceCountry', countryFilter.trim(), ''],
      ['serviceTimezone', timezoneFilter.trim(), ''],
      ['serviceSort', sortOrder, 'relevance'],
      ['servicePage', String(page), '1']
    ];
    values.forEach(([key, value, defaultValue]) => {
      if (!value || value === defaultValue) params.delete(key);
      else params.set(key, value);
    });
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  }, [
    availabilityFilter, budgetFilter, categoryFilter, countryFilter, currencyFilter, deliveryFilter,
    timezoneFilter,
    page, ratingFilter, search, sellerFilter, sellerLevelFilter, sortOrder
  ]);

  useEffect(() => {
    const handleMarketplaceSearch = (event: Event) => {
      setSearch((event as CustomEvent<string>).detail);
      setPage(1);
      setView('browse');
    };
    window.addEventListener('connectfy-marketplace-search', handleMarketplaceSearch);
    return () => window.removeEventListener('connectfy-marketplace-search', handleMarketplaceSearch);
  }, []);

  useEffect(() => {
    const resetHomeFilters = () => {
      setView('browse');
      setSearch('');
      setCategoryFilter('all');
      setSellerFilter('all');
      setCurrencyFilter('all');
      setBudgetFilter('all');
      setDeliveryFilter('all');
      setRatingFilter('all');
      setSellerLevelFilter('all');
      setAvailabilityFilter('all');
      setCountryFilter('');
      setTimezoneFilter('');
      setSortOrder('relevance');
      setPage(1);
      setNotice('');
      setError('');
    };
    window.addEventListener('connectfy-marketplace-home-request', resetHomeFilters);
    return () => window.removeEventListener('connectfy-marketplace-home-request', resetHomeFilters);
  }, []);

  useEffect(() => {
    const handleMarketplaceCategory = (event: Event) => {
      const requestedCategory = (event as CustomEvent<string>).detail;
      setCategoryFilter(requestedCategory === 'all' || categories.includes(requestedCategory) ? requestedCategory : 'all');
      setDetailsService(null);
      setPage(1);
    };
    const handleMarketplaceView = (event: Event) => {
      const requestedView = (event as CustomEvent<string>).detail;
      if (requestedView === 'orders') setView('orders');
      else if (requestedView === 'briefs') setView('briefs');
      else if (requestedView === 'my-services' && isSeller) setView('my-services');
      else if (requestedView === 'saved') setView('saved');
      else if (requestedView === 'browse') setView('browse');
    };
    window.addEventListener('connectfy-marketplace-category', handleMarketplaceCategory);
    window.addEventListener('connectfy-marketplace-view', handleMarketplaceView);
    return () => {
      window.removeEventListener('connectfy-marketplace-category', handleMarketplaceCategory);
      window.removeEventListener('connectfy-marketplace-view', handleMarketplaceView);
    };
  }, [isSeller]);

  useEffect(() => {
    if (isLoading || error) return;
    const params = new URLSearchParams(window.location.search);
    const requestedServiceId = params.get('marketplaceService');
    if (!requestedServiceId) return;
    const shouldStartConversation = params.get('marketplaceMessage') === '1';
    const shouldViewService = params.get('marketplaceAction') === 'view';

    params.delete('marketplaceService');
    params.delete('marketplaceMessage');
    params.delete('marketplaceAction');
    const query = params.toString();
    const pathname = window.location.pathname.startsWith('/services/') ? '/' : window.location.pathname;
    window.history.replaceState({}, document.title, `${pathname}${query ? `?${query}` : ''}${window.location.hash}`);

    const handleRequestedService = (requestedService: FreelancerService | undefined) => {
      if (!requestedService) {
        setError('That service is no longer available. Browse the current published listings instead.');
        return;
      }
      if (shouldViewService) {
        setDetailsService(requestedService);
        window.history.pushState({}, document.title, buildMarketplaceServicePath(requestedService));
        return;
      }
      if (sellerServices.some(service => service.id === requestedService.id)) {
        setNotice(shouldStartConversation ? 'You cannot message yourself.' : 'You cannot request your own service.');
        return;
      }
      if (shouldStartConversation) {
        setDetailsService(requestedService);
        void startConversation(requestedService.id);
        return;
      }
      beginOrderRequest(requestedService);
    };
    const requestedService = services.find(service => service.id === requestedServiceId);
    if (requestedService) {
      handleRequestedService(requestedService);
    } else {
      void searchPublicFreelancerServices({ serviceId: requestedServiceId, pageSize: 1 })
        .then(result => handleRequestedService(result.services[0]))
        .catch(loadError => setError(getMarketplaceErrorMessage(loadError, 'Unable to load that service.')));
    }
  }, [beginOrderRequest, error, isLoading, sellerServices, services, startConversation]);

  useEffect(() => {
    const handlePopState = () => {
      const match = window.location.pathname.match(/^\/services\/([^/]+)\/[^/]+\/?$/);
      if (!match) {
        setDetailsService(null);
        return;
      }
      const serviceId = decodeURIComponent(match[1]);
      void searchPublicFreelancerServices({ serviceId, pageSize: 1 })
        .then(result => setDetailsService(result.services[0] || null))
        .catch(loadError => setError(getMarketplaceErrorMessage(loadError, 'Unable to load that service.')));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const visibleServices = useMemo(() => {
    if (view === 'browse' || view === 'saved') return services;
    const source = sellerServices;
    const normalizedSearch = search.trim().toLowerCase();
    const filtered = source.filter(service => {
      const matchesCategory = categoryFilter === 'all' || service.category === categoryFilter;
      const matchesSearch = !normalizedSearch
        || `${service.title} ${service.description} ${service.category} ${service.seller_name || ''}`.toLowerCase().includes(normalizedSearch);
      const matchesSeller = sellerFilter === 'all' || service.seller_name === sellerFilter;
      const matchesCurrency = currencyFilter === 'all' || service.currency === currencyFilter;
      const matchesBudget = budgetFilter === 'all' || service.price_amount <= Number(budgetFilter);
      const matchesDelivery = deliveryFilter === 'all' || service.delivery_days <= Number(deliveryFilter);
      return matchesCategory && matchesSearch && matchesSeller && matchesCurrency && matchesBudget && matchesDelivery;
    });
    return filtered.sort((left, right) => {
      if (sortOrder === 'price-low' && currencyFilter !== 'all') return left.price_amount - right.price_amount;
      if (sortOrder === 'price-high' && currencyFilter !== 'all') return right.price_amount - left.price_amount;
      if (sortOrder === 'delivery') return left.delivery_days - right.delivery_days;
      return new Date(right.created_at).getTime() - new Date(left.created_at).getTime();
    });
  }, [budgetFilter, categoryFilter, currencyFilter, deliveryFilter, search, sellerFilter, sellerServices, sortOrder, view, services]);

  const openNewServiceForm = () => {
    setEditingService(null);
    setMediaUploadError('');
    setForm({ ...emptyServiceForm, currency: getMarketplaceCurrencyForCountry(testerProfile.country) });
  };

  const openEditServiceForm = (service: FreelancerService) => {
    setEditingService(service);
    setMediaUploadError('');
    setForm({
      title: service.title,
      description: service.description,
      category: service.category,
      priceAmount: String(service.price_amount),
      currency: service.currency,
      deliveryDays: String(service.delivery_days),
      standardPriceAmount: service.standard_price_amount == null ? '' : String(service.standard_price_amount),
      standardDeliveryDays: service.standard_delivery_days == null ? '' : String(service.standard_delivery_days),
      standardDescription: service.standard_description || '',
      premiumPriceAmount: service.premium_price_amount == null ? '' : String(service.premium_price_amount),
      premiumDeliveryDays: service.premium_delivery_days == null ? '' : String(service.premium_delivery_days),
      premiumDescription: service.premium_description || '',
      weeklySubscriptionEnabled: service.weekly_subscription_enabled || false,
      monthlySubscriptionEnabled: service.monthly_subscription_enabled || false,
      media: getServiceMedia(service),
      status: service.status
    });
  };

  const handleServiceMediaUpload = async (files: File[]) => {
    if (!files.length || !form) return;
    const images = form.media.filter(item => item.resource_type === 'image').length;
    const videos = form.media.filter(item => item.resource_type === 'video').length;
    const addedImages = files.filter(file => SERVICE_IMAGE_TYPES.has(file.type)).length;
    const addedVideos = files.filter(file => SERVICE_VIDEO_TYPES.has(file.type)).length;
    const unsupportedFiles = files.some(file => !SERVICE_IMAGE_TYPES.has(file.type) && !SERVICE_VIDEO_TYPES.has(file.type));
    if (unsupportedFiles) {
      setMediaUploadError('Use JPG, PNG, GIF, or WEBP images and MP4 or WEBM videos.');
      return;
    }
    if (images + addedImages > MAX_SERVICE_IMAGES) {
      setMediaUploadError(`A listing can have up to ${MAX_SERVICE_IMAGES} images.`);
      return;
    }
    if (videos + addedVideos > 1) {
      setMediaUploadError('A listing can have one video.');
      return;
    }
    if (files.some(file => SERVICE_IMAGE_TYPES.has(file.type) && file.size > MAX_SERVICE_IMAGE_BYTES)) {
      setMediaUploadError('Images must be 10 MB or smaller.');
      return;
    }
    if (files.some(file => SERVICE_VIDEO_TYPES.has(file.type) && file.size > MAX_SERVICE_VIDEO_BYTES)) {
      setMediaUploadError('Videos must be 50 MB or smaller.');
      return;
    }
    if (!isCloudinaryConfigured) {
      setMediaUploadError('Cloudinary settings are missing in the running app. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in .env or .env.local, then restart the dev server.');
      return;
    }

    setIsUploadingMedia(true);
    setMediaUploadError('');
    let uploadedMedia = [...form.media];
    try {
      for (const file of files) {
        const resourceType = SERVICE_IMAGE_TYPES.has(file.type) ? 'image' : 'video';
        const result = await uploadToCloudinary(file);
        if (!result.secure_url || result.resource_type !== resourceType) {
          throw new Error(`The ${resourceType} upload did not return a valid media URL.`);
        }
        uploadedMedia = [...uploadedMedia, { url: result.secure_url, resource_type: resourceType }];
        setForm(current => current ? { ...current, media: uploadedMedia } : current);
      }
    } catch (uploadError) {
      setMediaUploadError(getMarketplaceErrorMessage(uploadError, 'Unable to upload listing media.'));
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const submitService = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form) return;
    const title = form.title.trim();
    const description = form.description.trim();
    const priceAmount = Number(form.priceAmount);
    const deliveryDays = Number(form.deliveryDays);
    if (title.length < 10 || title.length > 120) {
      setError('Service title must be between 10 and 120 characters.');
      return;
    }
    if (description.length < 30 || description.length > 5000) {
      setError('Service description must be between 30 and 5,000 characters.');
      return;
    }
    const fractionDigits = getMarketplaceCurrencyPrecision(form.currency);
    const precision = 10 ** fractionDigits;
    if (!Number.isFinite(priceAmount) || priceAmount <= 0 || priceAmount > 1000000 || Math.abs(Math.round(priceAmount * precision) - priceAmount * precision) > 1e-8) {
      setError(`Enter a price greater than 0 and no more than 1,000,000 ${form.currency}, using up to ${fractionDigits} decimal places.`);
      return;
    }
    if (!Number.isInteger(deliveryDays) || deliveryDays < 1 || deliveryDays > 365) {
      setError('Delivery time must be between 1 and 365 days.');
      return;
    }
    const readOptionalPackage = (
      name: string,
      priceInput: string,
      daysInput: string,
      packageDescriptionInput: string,
      minimumPrice: number
    ) => {
      const packageDescription = packageDescriptionInput.trim();
      const hasAnyValue = Boolean(priceInput.trim() || daysInput.trim() || packageDescription);
      if (!hasAnyValue) return null;
      if (!priceInput.trim() || !daysInput.trim() || packageDescription.length < 10 || packageDescription.length > 500) {
        setError(`${name} requires a price, delivery time, and a description between 10 and 500 characters.`);
        return undefined;
      }

      const packagePrice = Number(priceInput);
      const packageDeliveryDays = Number(daysInput);
      if (!Number.isFinite(packagePrice) || packagePrice < minimumPrice || packagePrice > 1000000
        || Math.abs(Math.round(packagePrice * precision) - packagePrice * precision) > 1e-8) {
        setError(`${name} price must be at least ${formatMarketplacePrice(minimumPrice, form.currency)} and no more than 1,000,000 ${form.currency}, using up to ${fractionDigits} decimal places.`);
        return undefined;
      }
      if (!Number.isInteger(packageDeliveryDays) || packageDeliveryDays < 1 || packageDeliveryDays > 365) {
        setError(`${name} delivery time must be between 1 and 365 days.`);
        return undefined;
      }
      return { price: packagePrice, deliveryDays: packageDeliveryDays, description: packageDescription };
    };
    const standardPackage = readOptionalPackage(
      'Standard package',
      form.standardPriceAmount,
      form.standardDeliveryDays,
      form.standardDescription,
      priceAmount
    );
    if (standardPackage === undefined) return;
    const premiumPackage = readOptionalPackage(
      'Premium package',
      form.premiumPriceAmount,
      form.premiumDeliveryDays,
      form.premiumDescription,
      standardPackage?.price ?? priceAmount
    );
    if (premiumPackage === undefined) return;
    const subscriptionPackages = [
      { price: priceAmount, deliveryDays },
      ...(standardPackage ? [standardPackage] : []),
      ...(premiumPackage ? [premiumPackage] : [])
    ];
    if (form.weeklySubscriptionEnabled && !subscriptionPackages.some(item => item.deliveryDays <= 7 && Number.isInteger(item.price))) {
      setError('Weekly subscriptions need a whole-shilling KES package delivered within 7 days.');
      return;
    }
    if (form.monthlySubscriptionEnabled && !subscriptionPackages.some(item => item.deliveryDays <= 28 && Number.isInteger(item.price))) {
      setError('Monthly subscriptions need a whole-shilling KES package delivered within 28 days.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const draft: FreelancerServiceDraft = {
        title,
        description,
        category: form.category,
        price_amount: priceAmount,
        currency: form.currency,
        delivery_days: deliveryDays,
        standard_price_amount: standardPackage?.price ?? null,
        standard_delivery_days: standardPackage?.deliveryDays ?? null,
        standard_description: standardPackage?.description ?? null,
        premium_price_amount: premiumPackage?.price ?? null,
        premium_delivery_days: premiumPackage?.deliveryDays ?? null,
        premium_description: premiumPackage?.description ?? null,
        weekly_subscription_enabled: form.weeklySubscriptionEnabled,
        monthly_subscription_enabled: form.monthlySubscriptionEnabled,
        image_url: form.media.find(item => item.resource_type === 'image')?.url || null,
        media: form.media,
        status: form.status
      };
      const savedService = await saveFreelancerService(draft, editingService?.id);
      setForm(null);
      setEditingService(null);
      setNotice(savedService.moderation_status === 'pending'
        ? 'Service submitted for admin review and hidden until approved.'
        : editingService ? 'Service listing updated.' : 'Service listing created.');
      await refresh();
    } catch (saveError) {
      setError(getMarketplaceErrorMessage(saveError, 'Unable to save this service listing.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleFavorite = async (service: FreelancerService) => {
    const wasFavorite = favoriteIds.has(service.id);
    setSavingServiceId(service.id);
    setError('');
    try {
      await setServiceFavorite(service.id, wasFavorite);
      setFavoriteIds(previous => {
        const next = new Set(previous);
        if (wasFavorite) next.delete(service.id);
        else next.add(service.id);
        return next;
      });
      setSearchRevision(revision => revision + 1);
    } catch (favoriteError) {
      setError(getMarketplaceErrorMessage(favoriteError, 'Unable to update saved services.'));
    } finally {
      setSavingServiceId(null);
    }
  };

  const removeService = async (service: FreelancerService) => {
    if (!window.confirm(`Delete "${service.title}"? This cannot be undone.`)) return;
    setSavingServiceId(service.id);
    setError('');
    try {
      await deleteFreelancerService(service.id);
      setNotice('Service listing deleted.');
      await refresh();
    } catch (deleteError) {
      setError(getMarketplaceErrorMessage(deleteError, 'Unable to delete this listing.'));
    } finally {
      setSavingServiceId(null);
    }
  };

  const submitOrderRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!orderingService) return;
    setIsSubmitting(true);
    setError('');
    try {
      if (subscriptionPeriod) {
        await createMarketplaceSubscription(orderingService.id, orderPackageTier, subscriptionPeriod, requirements);
      } else {
        await createServiceOrderRequest(orderingService, requirements, orderQuantity, orderPackageTier);
      }
      setOrderingService(null);
      setRequirements('');
      setOrderQuantity(1);
      setOrderPackageTier('basic');
      setNotice(subscriptionPeriod
        ? 'Subscription created. Pay the first period in Orders to activate it.'
        : 'Order created and awaiting payment. No work has been booked until payment is confirmed.');
      setSubscriptionPeriod(null);
      setView('orders');
      await refresh();
    } catch (orderError) {
      setError(getMarketplaceErrorMessage(orderError, 'Unable to send this order request.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const payForOrder = async (order: ServiceOrderRequest) => {
    if (order.viewer_role !== 'buyer' || order.status !== 'awaiting_payment') return;
    const defaultPhone = role === 'tester' ? testerProfile.phone : clientProfile.phone;
    setPaymentPhone(defaultPhone || '');
    setPaymentDialogError('');
    setPaymentQuote(null);
    setPaymentDialogOrder(order);
    if (order.currency === 'KES') return;
    try {
      setPaymentQuote(await fetchMarketplacePaymentQuote(order.id));
    } catch (quoteError) {
      setPaymentDialogError(getMarketplaceErrorMessage(quoteError, 'Unable to get the KES amount for this order.'));
    }
  };

  const confirmOrderPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!paymentDialogOrder) return;
    const normalizedPhone = paymentPhone.replace(/[\s()-]/g, '');
    if (!/^(?:\+?254|0)[17]\d{8}$/.test(normalizedPhone)) {
      setPaymentDialogError('Enter a valid Kenyan mobile number, such as 0712345678 or +254712345678.');
      return;
    }
    const order = paymentDialogOrder;
    setPayingOrderId(order.id);
    setPaymentDialogError('');
    try {
      const payment = await beginMarketplacePayment(order.id, normalizedPhone);
      const finalPayment = payment.status === 'pending' || payment.status === 'initiating'
        ? await waitForMarketplacePayment(payment.id)
        : payment;
      if (finalPayment.status !== 'paid') {
        throw new Error(finalPayment.failure_reason || 'The payment was not completed.');
      }
      setPaymentDialogOrder(null);
      const params = new URLSearchParams(window.location.search);
      params.set('marketplaceView', 'orders');
      params.set('marketplacePaymentSuccess', payment.id);
      const query = params.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
      setView('orders');
      setNotice('Payment successful. Your order is confirmed and ready for the freelancer.');
      await refresh();
    } catch (paymentError) {
      setPaymentDialogError(getMarketplaceErrorMessage(paymentError, 'Unable to complete marketplace payment.'));
    } finally {
      setPayingOrderId(null);
    }
  };

  const updateSearch = (value: string) => {
    setSearch(value);
    setPage(1);
    const params = new URLSearchParams(window.location.search);
    if (value.trim()) params.set('serviceSearch', value);
    else params.delete('serviceSearch');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-search-updated', { detail: value }));
  };

  const openMarketplaceBrowse = (marketplaceView: 'browse' | 'saved' = 'browse') => {
    const params = new URLSearchParams(window.location.search);
    if (marketplaceView === 'browse') params.delete('marketplaceView');
    else params.set('marketplaceView', marketplaceView);
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setActiveTab('marketplace');
  };

  const selectView = (nextView: MarketplaceView) => {
    setDetailsService(null);
    setView(nextView);
    setNotice('');
    const params = new URLSearchParams(window.location.search);
    if (nextView === 'browse') params.delete('marketplaceView');
    else params.set('marketplaceView', nextView);
    params.delete('marketplacePaymentSuccess');
    const query = params.toString();
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  };

  const openServiceDetails = (service: FreelancerService) => {
    setDetailsService(service);
    window.history.pushState({}, document.title, buildMarketplaceServicePath(service));
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const tabs: { id: MarketplaceView; label: string }[] = [
    ...(!isHome ? [{ id: 'dashboard' as const, label: 'Dashboard' }] : []),
    { id: 'browse', label: 'Browse services' },
    { id: 'briefs', label: isSeller ? 'Find briefs' : 'My briefs' },
    ...(isSeller
      ? [{ id: 'my-services' as const, label: 'My services' }, { id: 'saved' as const, label: 'Saved' }, { id: 'orders' as const, label: 'Orders' }]
      : [{ id: 'saved' as const, label: 'Saved' }, { id: 'orders' as const, label: 'My orders' }])
  ];
  const selectedOrderPackage = orderingService
    ? getServicePackage(orderingService, orderPackageTier) || getServicePackage(orderingService, 'basic')
    : undefined;
  const maxOrderQuantity = selectedOrderPackage
    ? Math.max(1, Math.min(10, Math.floor(1000000 / selectedOrderPackage.price_amount)))
    : 1;
  const recommendedService = discovery.recommended[0];
  const homeDiscoveryServices = discovery.recommended.length ? discovery.recommended : discovery.trending;
  const showHomeCategoryResults = isHome && view === 'browse' && categoryFilter !== 'all';
  const listingServiceCount = view === 'browse' || view === 'saved' ? totalServices : visibleServices.length;
  const activeFilterCount = [
    categoryFilter !== 'all',
    sellerFilter !== 'all',
    currencyFilter !== 'all',
    budgetFilter !== 'all',
    deliveryFilter !== 'all',
    ratingFilter !== 'all',
    sellerLevelFilter !== 'all',
    availabilityFilter !== 'all',
    Boolean(countryFilter.trim()),
    Boolean(timezoneFilter.trim())
  ].filter(Boolean).length;

  const updateFilterDraft = (key: keyof MarketplaceFilterDraft, value: string) => {
    setFilterDraft(current => ({ ...current, [key]: value }));
  };

  const openFilterDialog = (trigger?: HTMLButtonElement) => {
    if (trigger) filterTriggerRef.current = trigger;
    setFilterDraft({
      category: categoryFilter,
      seller: sellerFilter,
      currency: currencyFilter,
      budget: budgetFilter,
      delivery: deliveryFilter,
      rating: ratingFilter,
      sellerLevel: sellerLevelFilter,
      availability: availabilityFilter,
      country: countryFilter,
      timezone: timezoneFilter,
      sortOrder
    });
    setIsFilterOpen(true);
  };

  const saveMarketplaceFilters = () => {
    setCategoryFilter(filterDraft.category);
    window.dispatchEvent(new CustomEvent('connectfy-marketplace-category', { detail: filterDraft.category }));
    setSellerFilter(filterDraft.seller);
    setCurrencyFilter(filterDraft.currency);
    setBudgetFilter(filterDraft.currency === 'all' ? 'all' : filterDraft.budget);
    setDeliveryFilter(filterDraft.delivery);
    setRatingFilter(filterDraft.rating);
    setSellerLevelFilter(filterDraft.sellerLevel);
    setAvailabilityFilter(filterDraft.availability);
    setCountryFilter(filterDraft.country);
    setTimezoneFilter(filterDraft.timezone);
    setSortOrder(
      filterDraft.currency === 'all' && (filterDraft.sortOrder === 'price-low' || filterDraft.sortOrder === 'price-high')
        ? 'relevance'
        : filterDraft.sortOrder
    );
    setPage(1);
    setIsFilterOpen(false);
  };

  const clearFilterDraft = () => {
    setFilterDraft({
      category: 'all',
      seller: 'all',
      currency: 'all',
      budget: 'all',
      delivery: 'all',
      rating: 'all',
      sellerLevel: 'all',
      availability: 'all',
      country: '',
      timezone: '',
      sortOrder: 'relevance'
    });
  };

  useEffect(() => {
    if (!isFilterOpen) return;

    const previousBodyOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFilterOpen(false);
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    filterDialogRef.current?.focus();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      filterTriggerRef.current?.focus();
    };
  }, [isFilterOpen]);

  useEffect(() => {
    if (!showHomeCategoryResults) return;

    const frame = window.requestAnimationFrame(() => {
      homeListingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [categoryFilter, showHomeCategoryResults]);

  if (detailsService) {
    const isOwnService = sellerServices.some(item => item.id === detailsService.id);
    return (
      <section className={isHome ? 'connectfy-fiverr-index' : 'w-full'}>
        <ServiceGigDetailPage
          service={detailsService}
          relatedServices={services}
          onBack={() => {
            setDetailsService(null);
            window.history.back();
          }}
          onSelectService={openServiceDetails}
          onRequest={packageTier => {
            beginOrderRequest(detailsService, packageTier);
            setDetailsService(null);
          }}
          onSubscribe={(packageTier, period) => {
            beginSubscriptionRequest(detailsService, packageTier, period);
            setDetailsService(null);
          }}
          onMessageSeller={() => void startConversation(detailsService.id)}
          requestLabel={isOwnService ? 'Your service' : 'Request to order'}
          canRequest={!isOwnService}
          canMessage={!isOwnService && role !== 'admin'}
          isMessaging={isStartingConversation}
          isSaved={favoriteIds.has(detailsService.id)}
          onToggleSaved={isOwnService ? undefined : () => void toggleFavorite(detailsService)}
          errorMessage={error}
        />
        {messageConversationId && (
          <FreelancerMessagePopup
            conversationId={messageConversationId}
            onClose={() => setMessageConversationId(null)}
            onOpenOrders={() => {
              setMessageConversationId(null);
              selectView('orders');
            }}
          />
        )}
      </section>
    );
  }

  if (view === 'dashboard' && !isHome) {
    return <section className="w-full"><div className="mx-auto max-w-[1160px] px-4 pb-16 pt-6 sm:px-6 lg:px-8"><nav className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">{tabs.map(tab => <button key={tab.id} type="button" onClick={() => selectView(tab.id)} className={`rounded-lg px-3 py-2 text-xs font-bold ${view === tab.id ? 'bg-slate-900 text-[#fff]' : 'text-slate-600 hover:bg-slate-100'}`}>{tab.label}</button>)}</nav><MarketplaceDashboard orders={orders} isSeller={isSeller} onOpenOrders={() => selectView('orders')} /></div></section>;
  }

  return (
    <section className={`${isHome ? 'connectfy-fiverr-index' : 'w-full space-y-6'} ${showHomeCategoryResults ? 'connectfy-fiverr-category-results' : ''}`}>
      {isHome ? (
        showHomeCategoryResults ? null : (
        <>
          <header className="marketplace-home-intro">
            <h1>Welcome back, <span>{firstName}</span></h1>
          </header>
          <section className="marketplace-home-shortcuts" aria-label="Marketplace shortcuts">
            <article className="marketplace-home-highlight marketplace-home-search-card">
              <span className="marketplace-home-highlight-label"><Search aria-hidden="true" /> Trainluna discovery</span>
              <h2>What are you looking for today?</h2>
              <form className="marketplace-home-hero-search" onSubmit={event => {
                event.preventDefault();
                setCategoryFilter('all');
                setPage(1);
                updateSearch(search);
              }}>
                <input
                  aria-label="Search services from the welcome panel"
                  value={search}
                  onChange={event => updateSearch(event.target.value)}
                  placeholder="Try web development or UX research"
                />
                <button type="submit" aria-label="Search for services"><ArrowUpRight aria-hidden="true" /></button>
              </form>
            </article>
            <article className="marketplace-home-highlight marketplace-home-recommendation-card">
              <span className="marketplace-home-highlight-icon"><BriefcaseBusiness aria-hidden="true" /></span>
              <div className="marketplace-home-highlight-copy">
                <span className="marketplace-home-highlight-label">Recommended for you</span>
                <h2>{recommendedService?.title || 'Explore services from skilled people'}</h2>
                <p>{recommendedService ? `By ${recommendedService.seller_name || 'a Trainluna freelancer'}` : 'Find a match for your next project.'}</p>
              </div>
              <button
                type="button"
                onClick={() => recommendedService ? openServiceDetails(recommendedService) : openMarketplaceBrowse()}
                aria-label={recommendedService ? `View recommended service: ${recommendedService.title}` : 'Browse marketplace services'}
              >
                <ArrowUpRight aria-hidden="true" />
              </button>
            </article>
            <article className="marketplace-home-highlight marketplace-home-profile-card" aria-label="Your profile progress">
              <span className="marketplace-home-highlight-icon"><Check aria-hidden="true" /></span>
              <div className="marketplace-home-highlight-copy">
                <span className="marketplace-home-highlight-label">Profile progress</span>
                <h2>{profileCompletion}% complete</h2>
                <p>{profileCompletion === 100 ? 'Your profile is ready for tailored suggestions.' : 'Complete it to get tailored suggestions.'}</p>
                <div className="marketplace-home-profile-meter" role="progressbar" aria-label="Profile completeness" aria-valuenow={profileCompletion} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${profileCompletion}%` }} />
                </div>
              </div>
              <button type="button" onClick={() => setActiveTab('profile_settings')} aria-label={profileCompletion === 100 ? 'View your profile' : 'Complete your profile'}>
                <ArrowUpRight aria-hidden="true" />
              </button>
            </article>
          </section>
        </>
        )
      ) : (
        <header className="connectfy-marketplace-banner rounded-2xl p-6 shadow-sm sm:p-8">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Trainluna marketplace</p>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-black text-[#222325] sm:text-3xl">{isSeller ? 'Share what you do best' : 'Find a service for your next project'}</h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-300">
                {isSeller
                ? 'Publish a clear service offer, set your price and currency, and manage buyer requests.'
                  : 'Explore freelancer services, save useful listings, and send an order request.'}
              </p>
            </div>
            {isSeller && (
              <button type="button" onClick={openNewServiceForm} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1DBF73] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#19a463]">
                <Plus className="h-4 w-4" /> Create a service
              </button>
            )}
          </div>
        </header>
      )}

      {isHome && (
        <>
          {view === 'browse' && !showHomeCategoryResults && (
            <section className="marketplace-home-discovery" aria-label="Discover marketplace services">
              <MarketplaceDiscoveryRail
                title="Based on what you might be looking for"
                services={homeDiscoveryServices}
                onSelectService={openServiceDetails}
                layout="carousel"
                onKeepExploring={() => openMarketplaceBrowse()}
                savedServiceIds={favoriteIds}
                onToggleSaved={toggleFavorite}
                savingServiceId={savingServiceId}
              />
              {discovery.error && !discovery.trending.length && !discovery.recommended.length && (
                <p role="alert" className="text-sm text-rose-700">Marketplace discovery: {discovery.error}</p>
              )}
            </section>
          )}
        </>
      )}

      {!isHome && (
        <div className="flex gap-2 overflow-x-auto border-b border-slate-200">
          {tabs.map(tab => (
            <button key={tab.id} type="button" onClick={() => selectView(tab.id)}
              className={`shrink-0 border-b-2 px-4 py-3 text-sm font-semibold ${view === tab.id ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">{notice}</div>}
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
      {categoryLoadError && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{categoryLoadError}</div>}

      {view === 'briefs' && (
        <MarketplaceBuyerBriefs
          isSeller={isSeller}
          categories={categories}
          onOpenConversation={setMessageConversationId}
          onOpenOrders={() => selectView('orders')}
        />
      )}

      {(view === 'browse' || view === 'saved' || view === 'my-services') && (
        <>
          {isHome && search.trim() && (
            <div className="connectfy-fiverr-results-heading">
              <h2>Results for “{search.trim()}”</h2>
              <p>{isLoading ? 'Searching services…' : `${totalServices.toLocaleString()} ${totalServices === 1 ? 'service' : 'services'} found`}</p>
            </div>
          )}
          {!isHome && (
            <>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
                <label className="relative block">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input value={search} onChange={event => updateSearch(event.target.value)} placeholder="Search services, skills, or freelancers"
                    className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
                </label>
                <select value={categoryFilter} onChange={event => { setCategoryFilter(event.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-emerald-500">
                  <option value="all">All categories</option>
                  {categories.map(category => <option key={category} value={category}>{category}</option>)}
                </select>
              </div>
              <label className="block">
                <span className="sr-only">Filter by price currency</span>
                <select
                  value={currencyFilter}
                  onChange={event => { setCurrencyFilter(event.target.value); setBudgetFilter('all'); setPage(1); }}
                  aria-label="Filter by price currency"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-emerald-500 sm:max-w-[220px]"
                >
                  <option value="all">All price currencies</option>
                  {MARKETPLACE_CURRENCIES.map(currency => <option key={currency.code} value={currency.code}>{currency.code} · {currency.name}</option>)}
                </select>
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="sr-only" htmlFor="marketplace-rating-filter">Minimum service rating</label>
                <select id="marketplace-rating-filter" value={ratingFilter} onChange={event => { setRatingFilter(event.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                  <option value="all">Any rating</option>
                  <option value="4">4+ stars</option>
                  <option value="4.5">4.5+ stars</option>
                </select>
                <label className="sr-only" htmlFor="marketplace-level-filter">Seller level</label>
                <select id="marketplace-level-filter" value={sellerLevelFilter} onChange={event => { setSellerLevelFilter(event.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                  <option value="all">All seller levels</option>
                  <option value="New Seller">New Seller</option>
                  <option value="Rising Seller">Rising Seller</option>
                  <option value="Top Rated">Top Rated</option>
                  <option value="Expert Seller">Expert Seller</option>
                </select>
                <label className="sr-only" htmlFor="marketplace-availability-filter">Seller availability</label>
                <select id="marketplace-availability-filter" value={availabilityFilter} onChange={event => { setAvailabilityFilter(event.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                  <option value="all">Any availability</option>
                  <option value="available">Available</option>
                  <option value="limited">Limited</option>
                  <option value="unavailable">Unavailable</option>
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="sr-only" htmlFor="marketplace-country-filter">Freelancer country</label>
                <input id="marketplace-country-filter" value={countryFilter} onChange={event => { setCountryFilter(event.target.value); setPage(1); }} placeholder="Freelancer country" className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm" />
                <label className="sr-only" htmlFor="marketplace-timezone-filter">Freelancer time zone</label>
                <input id="marketplace-timezone-filter" value={timezoneFilter} onChange={event => { setTimezoneFilter(event.target.value); setPage(1); }} placeholder="Freelancer time zone" className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm" />
              </div>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-none" aria-label="Popular service categories">
                <button
                  type="button"
                  onClick={() => { setCategoryFilter('all'); setPage(1); }}
                  aria-pressed={categoryFilter === 'all'}
                  className={`marketplace-category-chip shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${categoryFilter === 'all' ? 'is-active border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'}`}
                >
                  All services
                </button>
                {categories.map(category => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => { setCategoryFilter(category); setPage(1); }}
                    aria-pressed={categoryFilter === category}
                    className={`marketplace-category-chip shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${categoryFilter === category ? 'is-active border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'}`}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </>
          )}

          {isHome && (
            <section ref={homeListingRef} className="connectfy-fiverr-listing-header">
              <p className="connectfy-fiverr-listing-breadcrumb">
                Home <span>/</span> Services
                {categoryFilter !== 'all' && <><span>/</span> {categoryFilter}</>}
                <span className="connectfy-fiverr-service-count">
                  {listingServiceCount.toLocaleString()} {listingServiceCount === 1 ? 'service' : 'services'}
                </span>
              </p>
              <div className="connectfy-fiverr-listing-title-row">
                <div>
                  {categoryFilter === 'all' && <h2>Explore services</h2>}
                  <p>Find the right freelancer for your next project.</p>
                </div>
                <button type="button" onClick={() => openMarketplaceBrowse()}>
                  Browse all services <ArrowUpRight aria-hidden="true" />
                </button>
              </div>
              {isFilterOpen && createPortal(
                <div
                  className="marketplace-filter-overlay"
                  onMouseDown={event => {
                    if (event.target === event.currentTarget) setIsFilterOpen(false);
                  }}
                >
                  <section
                    ref={filterDialogRef}
                    className="marketplace-filter-dialog"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="marketplace-filter-dialog-title"
                    tabIndex={-1}
                  >
                    <header className="marketplace-filter-dialog-header">
                      <div>
                        <h2 id="marketplace-filter-dialog-title">Filter and sort services</h2>
                        <p>Choose your preferences, then save to update the results.</p>
                      </div>
                      <button type="button" onClick={() => setIsFilterOpen(false)} aria-label="Close filters">
                        <X aria-hidden="true" />
                      </button>
                    </header>
                    <div className="marketplace-filter-dialog-body">
                      <div className="connectfy-fiverr-filter-panel" role="group" aria-label="Filter services">
                        <div className="connectfy-fiverr-filter-heading">
                          <div className="connectfy-fiverr-filter-title">
                            <span className="connectfy-fiverr-filter-icon"><SlidersHorizontal aria-hidden="true" /></span>
                            <div>
                              <h3>Refine services</h3>
                              <p>Choose the details that matter to you.</p>
                            </div>
                          </div>
                          <div className="connectfy-fiverr-filter-actions">
                            {activeFilterCount > 0 && (
                              <span>{activeFilterCount} active</span>
                            )}
                            <button type="button" onClick={clearFilterDraft}>
                              <RotateCcw aria-hidden="true" /> Clear filters
                            </button>
                          </div>
                        </div>
                        <div className="connectfy-fiverr-filter-row">
                          <label className="connectfy-fiverr-filter-field">
                            <span>Category</span>
                            <select value={filterDraft.category} onChange={event => updateFilterDraft('category', event.target.value)} aria-label="Category">
                              <option value="all">All categories</option>
                              {categories.map(category => <option key={category} value={category}>{category}</option>)}
                            </select>
                          </label>
                          <label className="connectfy-fiverr-filter-field">
                            <span>Freelancer</span>
                            <div className="connectfy-fiverr-filter-input">
                              <Search aria-hidden="true" />
                              <input
                                value={filterDraft.seller === 'all' ? '' : filterDraft.seller}
                                onChange={event => updateFilterDraft('seller', event.target.value.trim() ? event.target.value : 'all')}
                                placeholder="Freelancer name"
                                aria-label="Freelancer name"
                              />
                            </div>
                          </label>
                          <label className="connectfy-fiverr-filter-field">
                            <span>Currency</span>
                            <select
                              value={filterDraft.currency}
                              onChange={event => {
                                const currency = event.target.value;
                                setFilterDraft(current => ({
                                  ...current,
                                  currency,
                                  budget: 'all',
                                  sortOrder: currency === 'all' && (current.sortOrder === 'price-low' || current.sortOrder === 'price-high') ? 'relevance' : current.sortOrder
                                }));
                              }}
                              aria-label="Price currency"
                            >
                              <option value="all">All currencies</option>
                              {MARKETPLACE_CURRENCIES.map(currency => <option key={currency.code} value={currency.code}>{currency.code} · {currency.name}</option>)}
                            </select>
                          </label>
                          <label className="connectfy-fiverr-filter-field">
                            <span>Maximum budget</span>
                            <select value={filterDraft.budget} onChange={event => updateFilterDraft('budget', event.target.value)} aria-label="Maximum budget" disabled={filterDraft.currency === 'all'}>
                              <option value="all">Any budget</option>
                              {[5000, 15000, 50000, 100000].map(amount => (
                                <option key={amount} value={amount}>{`Up to ${formatMarketplacePrice(amount, filterDraft.currency === 'all' ? 'USD' : filterDraft.currency)}`}</option>
                              ))}
                            </select>
                          </label>
                          <label className="connectfy-fiverr-filter-field">
                            <span>Delivery time</span>
                            <select value={filterDraft.delivery} onChange={event => updateFilterDraft('delivery', event.target.value)} aria-label="Delivery time">
                              <option value="all">Any delivery time</option>
                              <option value="1">Up to 1 day</option>
                              <option value="3">Up to 3 days</option>
                              <option value="7">Up to 7 days</option>
                              <option value="14">Up to 14 days</option>
                            </select>
                          </label>
                          <label className="connectfy-fiverr-filter-field">
                            <span>Minimum rating</span>
                            <select value={filterDraft.rating} onChange={event => updateFilterDraft('rating', event.target.value)} aria-label="Minimum service rating">
                              <option value="all">Any rating</option>
                              <option value="4">4+ stars</option>
                              <option value="4.5">4.5+ stars</option>
                            </select>
                          </label>
                          <label className="connectfy-fiverr-filter-field">
                            <span>Seller level</span>
                            <select value={filterDraft.sellerLevel} onChange={event => updateFilterDraft('sellerLevel', event.target.value)} aria-label="Seller level">
                              <option value="all">All seller levels</option>
                              <option value="New Seller">New Seller</option>
                              <option value="Rising Seller">Rising Seller</option>
                              <option value="Top Rated">Top Rated</option>
                              <option value="Expert Seller">Expert Seller</option>
                            </select>
                          </label>
                          <label className="connectfy-fiverr-filter-field">
                            <span>Availability</span>
                            <select value={filterDraft.availability} onChange={event => updateFilterDraft('availability', event.target.value)} aria-label="Seller availability">
                              <option value="all">Any availability</option>
                              <option value="available">Available</option>
                              <option value="limited">Limited</option>
                              <option value="unavailable">Unavailable</option>
                            </select>
                          </label>
                          <label className="connectfy-fiverr-filter-field">
                            <span>Country</span>
                            <input value={filterDraft.country} onChange={event => updateFilterDraft('country', event.target.value)} placeholder="Any country" aria-label="Freelancer country" />
                          </label>
                          <label className="connectfy-fiverr-filter-field">
                            <span>Time zone</span>
                            <input value={filterDraft.timezone} onChange={event => updateFilterDraft('timezone', event.target.value)} placeholder="Any time zone" aria-label="Freelancer time zone" />
                          </label>
                          <label className="connectfy-fiverr-filter-field">
                            <span>Sort by</span>
                            <select
                              value={filterDraft.sortOrder}
                              onChange={event => updateFilterDraft('sortOrder', event.target.value)}
                              aria-label="Sort services"
                            >
                              <option value="newest">Newest</option>
                              <option value="relevance">Recommended</option>
                              <option value="price-low" disabled={filterDraft.currency === 'all'}>Price: low to high</option>
                              <option value="price-high" disabled={filterDraft.currency === 'all'}>Price: high to low</option>
                              <option value="delivery">Fastest delivery</option>
                              <option value="rating">Highest rated</option>
                            </select>
                          </label>
                        </div>
                      </div>
                    </div>
                    <footer className="marketplace-filter-dialog-actions">
                      <button type="button" onClick={() => setIsFilterOpen(false)}>Cancel</button>
                      <button type="button" onClick={saveMarketplaceFilters}>Save filters</button>
                    </footer>
                  </section>
                </div>,
                document.body
              )}
              <div className="connectfy-fiverr-listing-toolbar">
                <button
                  type="button"
                  className="marketplace-filter-trigger"
                  onClick={event => openFilterDialog(event.currentTarget)}
                  aria-haspopup="dialog"
                  aria-expanded={isFilterOpen}
                  aria-label="Open category filter"
                >
                  <span>Category</span>
                </button>
                <button
                  type="button"
                  className="marketplace-filter-trigger"
                  onClick={event => openFilterDialog(event.currentTarget)}
                  aria-haspopup="dialog"
                  aria-expanded={isFilterOpen}
                  aria-label="Open service filters and sorting"
                >
                  <SlidersHorizontal aria-hidden="true" />
                  <span>Filters</span>
                  {activeFilterCount > 0 && <span className="marketplace-filter-count">{activeFilterCount}</span>}
                </button>
              </div>
            </section>
          )}

          {view === 'browse' && !isHome && (
            <>
              <MarketplaceDiscoveryRail
                title="Trending services"
                services={discovery.trending}
                onSelectService={openServiceDetails}
              />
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
                <p role="alert" className="text-sm text-rose-700">Marketplace discovery: {discovery.error}</p>
              )}
            </>
          )}

          <div className={isHome ? 'connectfy-fiverr-discovery-body' : ''}>
            <div className={isHome ? 'connectfy-fiverr-discovery-results' : ''}>
              {isLoading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><LoaderCircle className="h-5 w-5 animate-spin" />Loading marketplace…</div>
              ) : isHome && view === 'browse' && visibleServices.length === 0 && !search.trim()
                && categoryFilter === 'all' && sellerFilter === 'all' && currencyFilter === 'all'
                && budgetFilter === 'all' && deliveryFilter === 'all' && ratingFilter === 'all'
                && sellerLevelFilter === 'all' && availabilityFilter === 'all' ? (
                <section className="connectfy-fiverr-category-fallback">
                  <div>
                    <h2>{categoryFilter === 'all' ? 'New services are on the way' : `No ${categoryFilter} services yet`}</h2>
                    <p>Explore a category while Trainluna freelancers publish their service listings.</p>
                  </div>
                  <div className="connectfy-fiverr-category-grid">
                    {homeCategoryCards.map(item => (
                      <button key={item.category} type="button" onClick={() => setCategoryFilter(item.category)} className="connectfy-fiverr-category-card">
                        <img src={item.image} alt="" loading="lazy" />
                        <span>{item.title}</span>
                        <small>Explore category <ArrowUpRight aria-hidden="true" /></small>
                      </button>
                    ))}
                  </div>
                </section>
              ) : visibleServices.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                  <ShoppingBag className="mx-auto h-8 w-8 text-slate-400" />
                  <h2 className="mt-3 text-lg font-bold text-slate-800">{view === 'my-services' ? 'No service listings yet' : view === 'saved' ? 'No saved services yet' : 'No services match your search'}</h2>
                  <p className="mt-1 text-sm text-slate-500">{view === 'my-services' ? 'Create a listing to start showing buyers what you offer.' : isHome ? 'Try adjusting your filters or check back as new services are published.' : 'Try a different search or category.'}</p>
                  {isSeller && view === 'my-services' && <button type="button" onClick={openNewServiceForm} className="mt-4 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white">Create a service</button>}
                </div>
              ) : (
                <div className={isHome ? 'connectfy-fiverr-gig-grid' : 'grid gap-5 sm:grid-cols-2 xl:grid-cols-4'}>
              {visibleServices.map(service => {
                const isOwnService = sellerServices.some(item => item.id === service.id);
                const isSaved = favoriteIds.has(service.id);
                return (
                  <article
                    key={service.id}
                    className={`connectfy-marketplace-service-card ${isHome ? 'connectfy-fiverr-gig-card' : 'overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md'} ${view === 'my-services' ? '' : 'cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600'}`}
                    onClick={view === 'my-services' ? undefined : () => {
                      openServiceDetails(service);
                    }}
                    onKeyDown={event => {
                      if (view === 'my-services' || event.target !== event.currentTarget) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openServiceDetails(service);
                      }
                    }}
                    role={view === 'my-services' ? undefined : 'button'}
                    tabIndex={view === 'my-services' ? undefined : 0}
                    aria-label={view === 'my-services' ? undefined : `View service: ${service.title}`}
                  >
                    <ServiceMediaCarousel
                      media={getServiceMedia(service)}
                      alt={service.title}
                      className={isHome ? 'connectfy-fiverr-gig-image' : 'relative aspect-[16/10] bg-slate-100'}
                    >
                      {view !== 'my-services' && !isOwnService && (
                        <button type="button" onClick={event => {
                          event.stopPropagation();
                          void toggleFavorite(service);
                        }} disabled={savingServiceId === service.id}
                          className="absolute right-3 top-3 z-10 rounded-full bg-white/95 p-2 text-slate-600 shadow hover:text-rose-600 disabled:opacity-50"
                          aria-label={isSaved ? 'Remove from saved services' : 'Save service'}>
                          <Heart className={`h-5 w-5 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`} />
                        </button>
                      )}
                    </ServiceMediaCarousel>
                    <div className={isHome ? 'connectfy-fiverr-gig-content' : 'space-y-3 p-4'}>
                      <div className={isHome ? 'connectfy-fiverr-gig-seller' : 'flex items-center gap-2'}>
                        {service.seller_avatar
                          ? <img src={service.seller_avatar} alt="" className={isHome ? 'connectfy-fiverr-gig-avatar' : 'h-8 w-8 rounded-full object-cover'} />
                          : <span className={isHome ? 'connectfy-fiverr-gig-avatar connectfy-fiverr-gig-avatar-fallback' : 'flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-900'}>{(service.seller_name || 'F').slice(0, 1).toUpperCase()}</span>}
                        <div className={isHome ? 'connectfy-fiverr-gig-seller-info' : 'min-w-0 flex-1'}>
                          <div className="flex min-w-0 items-center gap-1.5">
                            <p className={isHome ? 'connectfy-fiverr-gig-seller-name' : 'min-w-0 break-words text-xs font-semibold leading-tight text-slate-600'}>{service.seller_name || 'Freelancer'}</p>
                            {!isHome && <FreelancerTierBadge tier={service.seller_tier} />}
                          </div>
                          {!isHome && <p className="text-[11px] text-slate-400">{service.category}</p>}
                        </div>
                        {isHome && <FreelancerTierBadge tier={service.seller_tier} />}
                        {view === 'my-services' && <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${service.moderation_status === 'pending' ? 'bg-amber-100 text-amber-900' : service.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                          {service.moderation_status === 'pending' ? 'Pending approval' : service.moderation_status === 'rejected' ? 'Changes requested' : service.status}
                        </span>}
                      </div>
                      {isHome
                        ? <button type="button" onClick={event => {
                          event.stopPropagation();
                          openServiceDetails(service);
                        }} className="connectfy-fiverr-gig-title">{service.title}</button>
                        : <h2 className="line-clamp-2 min-h-12 text-base font-bold leading-6 text-slate-900">{service.title}</h2>}
                      {view !== 'my-services' && (isHome ? (
                        Number(service.service_review_count || 0) > 0 ? (
                          <p className="connectfy-fiverr-gig-rating" aria-label={`${Number(service.service_rating).toFixed(1)} stars from ${Number(service.service_review_count)} service reviews`}>
                            <Star aria-hidden="true" />
                            <strong>{Number(service.service_rating).toFixed(1)}</strong>
                            <span>({Number(service.service_review_count)})</span>
                          </p>
                        ) : (
                          <FreelancerExperienceRating
                            rating={service.seller_experience_rating}
                            reviewCount={service.seller_experience_review_count}
                          />
                        )
                      ) : (
                        <>
                          {Number(service.service_review_count || 0) > 0 && (
                            <p className="inline-flex items-center gap-1 text-xs text-amber-700" aria-label={`${Number(service.service_rating).toFixed(1)} stars from ${Number(service.service_review_count)} service reviews`}>
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                              {Number(service.service_rating).toFixed(1)} <span className="text-slate-400">({Number(service.service_review_count)} service reviews)</span>
                            </p>
                          )}
                          <FreelancerExperienceRating
                            rating={service.seller_experience_rating}
                            reviewCount={service.seller_experience_review_count}
                          />
                        </>
                      ))}
                      {!isHome && <p className="line-clamp-2 min-h-10 text-xs leading-relaxed text-slate-600">{service.description}</p>}
                      {view === 'my-services' && service.moderation_status === 'rejected' && service.moderation_reason && <p className="rounded-lg bg-rose-50 p-3 text-xs leading-relaxed text-rose-800">
                        <strong>Admin feedback:</strong> {service.moderation_reason}
                      </p>}
                      {isHome ? (
                        <>
                          <div className="connectfy-fiverr-gig-meta">
                            <span className="connectfy-fiverr-gig-price">From {formatMarketplacePrice(service.price_amount, service.currency)}</span>
                          </div>
                          <span className="connectfy-fiverr-gig-delivery"><Clock3 aria-hidden="true" />{service.delivery_days} day delivery</span>
                        </>
                      ) : (
                        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500"><Clock3 className="h-3.5 w-3.5" />{service.delivery_days} day delivery</span>
                          <span className="connectfy-marketplace-service-price">From {formatMarketplacePrice(service.price_amount, service.currency)}</span>
                        </div>
                      )}
                      {isHome ? null : view === 'my-services' ? (
                        <div className="flex gap-2">
                          <button type="button" onClick={() => openEditServiceForm(service)} className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">Edit listing</button>
                          <button type="button" onClick={() => void removeService(service)} disabled={savingServiceId === service.id} className="rounded-lg border border-rose-200 px-3 py-2 text-rose-700 hover:bg-rose-50" aria-label="Delete listing"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <button type="button" onClick={event => {
                            event.stopPropagation();
                            openServiceDetails(service);
                          }} className="rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">View details</button>
                          <button type="button" onClick={event => {
                            event.stopPropagation();
                            beginOrderRequest(service);
                          }} disabled={isOwnService}
                            className="flex items-center justify-center gap-1 rounded-lg bg-emerald-700 px-2 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300">
                            {isOwnService ? 'Your service' : 'Request'} <ArrowUpRight className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
              {(view === 'browse' || view === 'saved') && totalServices > 24 && (
                <nav aria-label="Marketplace result pages" className="mt-8 flex items-center justify-center gap-4">
                  <button
                    type="button"
                    disabled={page <= 1 || isLoading}
                    onClick={() => setPage(current => Math.max(1, current - 1))}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-slate-600">Page {page} of {Math.ceil(totalServices / 24)}</span>
                  <button
                    type="button"
                    disabled={page >= Math.ceil(totalServices / 24) || isLoading}
                    onClick={() => setPage(current => current + 1)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                  </button>
                </nav>
              )}
            </div>
          </div>
        </>
      )}

      {view === 'orders' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm leading-relaxed text-sky-950">
            <strong>KES marketplace checkout is available.</strong> Pay an awaiting-payment KES order below to book the freelancer. Other currencies remain request-only until a compatible payment provider is configured.
          </div>
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><LoaderCircle className="h-5 w-5 animate-spin" />Loading requests…</div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">No orders or requests yet.</div>
          ) : (
            <div className="space-y-3">
              {orders.map(order => (
                <article key={order.id} className="rounded-xl border border-slate-200 bg-white p-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
                  <div>
                    <h2 className="font-bold text-slate-900">{order.service_title}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {order.package_tier.charAt(0).toUpperCase() + order.package_tier.slice(1)} package
                      {order.package_delivery_days ? ` · ${order.package_delivery_days} day delivery` : ''}
                      {' · '}{order.viewer_role === 'buyer' ? 'Your order request' : 'Request from buyer'} · {formatDate(order.created_at)}
                    </p>
                    <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm text-slate-700">{order.requirements}</p>
                  </div>
                  <div className="mt-3 shrink-0 text-left sm:mt-0 sm:text-right">
                    <p className="font-extrabold text-slate-900">{formatMarketplacePrice(order.price_amount * order.quantity, order.currency)}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{order.quantity} × {formatMarketplacePrice(order.price_amount, order.currency)}</p>
                    <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${order.status === 'awaiting_payment' ? 'bg-amber-100 text-amber-900' : order.status === 'completed' ? 'bg-emerald-100 text-emerald-900' : order.status === 'cancelled' || order.status === 'refunded' ? 'bg-rose-100 text-rose-900' : 'bg-sky-100 text-sky-900'}`}>
                      <Clock3 className="h-3 w-3" />{order.status.replaceAll('_', ' ')}
                    </span>
                    {order.viewer_role === 'buyer' && order.status === 'awaiting_payment' && (
                      <button
                        type="button"
                        disabled={payingOrderId === order.id}
                        onClick={() => void payForOrder(order)}
                        className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {payingOrderId === order.id && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                        {payingOrderId === order.id ? 'Waiting for payment…' : 'Pay now'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!order.service_id || isStartingConversation}
                      onClick={() => {
                        if (order.service_id) {
                          void startConversation(order.service_id, order.viewer_role === 'seller' ? order.buyer_id : undefined);
                        }
                      }}
                      className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isStartingConversation && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                      Message {order.viewer_role === 'seller' ? 'buyer' : 'seller'}
                    </button>
                    {['paid', 'accepted', 'in_progress', 'delivered', 'revision_requested', 'completed'].includes(order.status) && (
                      <button
                        type="button"
                        onClick={() => setWorkspaceOrderId(current => current === order.id ? null : order.id)}
                        className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        {workspaceOrderId === order.id ? 'Close workspace' : 'Open workspace'}
                      </button>
                    )}
                  </div>
                  {workspaceOrderId === order.id && (
                    <div className="basis-full">
                      <MarketplaceOrderWorkspace order={order} onOrderChanged={refresh} />
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {form && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4" role="presentation" onMouseDown={event => { if (!isUploadingMedia && event.target === event.currentTarget) setForm(null); }}>
          <form onSubmit={event => void submitService(event)} className="my-auto max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div><h2 className="text-xl font-black text-slate-900">{editingService ? 'Edit service listing' : 'Create a service listing'}</h2><p className="mt-1 text-xs text-slate-500">Choose the currency your customers should see for this offer.</p></div>
              <button type="button" onClick={() => setForm(null)} disabled={isUploadingMedia} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50" aria-label="Close form"><X className="h-5 w-5" /></button>
            </div>
            <label className="block text-xs font-bold text-slate-700">Service title
              <input required minLength={10} maxLength={120} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500" placeholder="I will test your website and provide a clear QA report" />
            </label>
            <label className="block text-xs font-bold text-slate-700">Description
              <textarea required minLength={30} maxLength={5000} rows={5} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500" placeholder="Explain what is included and what the buyer will receive." />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-700">Category
                <select required value={form.category} onChange={event => setForm({ ...form, category: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal">
                  {!categories.includes(form.category) && <option value={form.category}>{form.category} (inactive)</option>}
                  {categories.map(category => <option key={category}>{category}</option>)}
                </select>
              </label>
              <label className="block text-xs font-bold text-slate-700">Price currency
                <select
                  required
                  value={form.currency}
                  onChange={event => {
                    if (isMarketplaceCurrency(event.target.value)) {
                      setForm({
                        ...form,
                        currency: event.target.value,
                        weeklySubscriptionEnabled: event.target.value === 'KES' && form.weeklySubscriptionEnabled,
                        monthlySubscriptionEnabled: event.target.value === 'KES' && form.monthlySubscriptionEnabled
                      });
                    }
                  }}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"
                >
                  {MARKETPLACE_CURRENCIES.map(currency => <option key={currency.code} value={currency.code}>{currency.code} · {currency.name}</option>)}
                </select>
              </label>
              <label className="block text-xs font-bold text-slate-700">Basic package price ({form.currency})
                <input
                  required
                  type="number"
                  min={1 / (10 ** getMarketplaceCurrencyPrecision(form.currency))}
                  max="1000000"
                  step={1 / (10 ** getMarketplaceCurrencyPrecision(form.currency))}
                  value={form.priceAmount}
                  onChange={event => setForm({ ...form, priceAmount: event.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">Basic package delivery days
                <input required type="number" min="1" max="365" step="1" value={form.deliveryDays} onChange={event => setForm({ ...form, deliveryDays: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal" />
              </label>
              <label className="block text-xs font-bold text-slate-700">Listing visibility
                <select value={form.status} onChange={event => setForm({ ...form, status: event.target.value as ServiceForm['status'] })} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal">
                  <option value="published">Published</option><option value="paused">Paused</option><option value="draft">Draft</option>
                </select>
                <span className="mt-1 block text-[11px] font-normal leading-relaxed text-slate-500">New listings and edits to approved services stay hidden until a Super Admin approves them.</span>
              </label>
            </div>
            <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Optional package tiers</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">Add Standard and Premium offers. Each tier must include its own price, delivery time, and description.</p>
              </div>
              {([
                { tier: 'Standard', priceKey: 'standardPriceAmount', daysKey: 'standardDeliveryDays', descriptionKey: 'standardDescription' },
                { tier: 'Premium', priceKey: 'premiumPriceAmount', daysKey: 'premiumDeliveryDays', descriptionKey: 'premiumDescription' }
              ] as const).map(({ tier, priceKey, daysKey, descriptionKey }) => (
                <fieldset key={tier} className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
                  <legend className="px-1 text-xs font-bold text-slate-800">{tier} package</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-bold text-slate-700">{tier} price ({form.currency})
                      <input
                        type="number"
                        min={1 / (10 ** getMarketplaceCurrencyPrecision(form.currency))}
                        max="1000000"
                        step={1 / (10 ** getMarketplaceCurrencyPrecision(form.currency))}
                        value={form[priceKey]}
                        onChange={event => setForm({ ...form, [priceKey]: event.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal"
                      />
                    </label>
                    <label className="block text-xs font-bold text-slate-700">{tier} delivery days
                      <input
                        type="number"
                        min="1"
                        max="365"
                        step="1"
                        value={form[daysKey]}
                        onChange={event => setForm({ ...form, [daysKey]: event.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal"
                      />
                    </label>
                  </div>
                  <label className="block text-xs font-bold text-slate-700">{tier} package includes
                    <textarea
                      rows={3}
                      minLength={10}
                      maxLength={500}
                      value={form[descriptionKey]}
                      onChange={event => setForm({ ...form, [descriptionKey]: event.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500"
                      placeholder="Describe what this package includes."
                    />
                  </label>
                </fieldset>
              ))}
            </section>
            <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Manual subscription plans</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">Subscribers pay each period themselves through M-Pesa. Their selected package price is locked for renewals. Subscription checkout currently requires whole-shilling KES prices.</p>
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={form.weeklySubscriptionEnabled}
                  onChange={event => setForm({ ...form, weeklySubscriptionEnabled: event.target.checked })}
                  disabled={form.currency !== 'KES'}
                  className="mt-0.5"
                />
                <span>Offer weekly subscriptions <span className="text-slate-500">(package delivery must be 7 days or less)</span></span>
              </label>
              <label className="flex items-start gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={form.monthlySubscriptionEnabled}
                  onChange={event => setForm({ ...form, monthlySubscriptionEnabled: event.target.checked })}
                  disabled={form.currency !== 'KES'}
                  className="mt-0.5"
                />
                <span>Offer monthly subscriptions <span className="text-slate-500">(package delivery must be 28 days or less)</span></span>
              </label>
              {form.currency !== 'KES' && <p className="text-xs text-amber-800">Choose KES to enable subscription plans.</p>}
            </section>
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <p className="text-xs font-bold text-slate-700">Listing media <span className="font-normal text-slate-500">(optional)</span></p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">Add up to 3 JPG, PNG, GIF, or WEBP images (10 MB each) and one MP4 or WEBM video (50 MB). The first image is the card cover.</p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
                {isUploadingMedia ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                {isUploadingMedia ? 'Uploading media…' : 'Add images or video'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm"
                  multiple
                  disabled={isUploadingMedia}
                  onChange={event => {
                    void handleServiceMediaUpload(Array.from(event.currentTarget.files || []));
                    event.currentTarget.value = '';
                  }}
                  className="sr-only"
                />
              </label>
              <p className="text-[11px] text-slate-500" aria-live="polite">
                {form.media.filter(item => item.resource_type === 'image').length}/{MAX_SERVICE_IMAGES} images · {form.media.filter(item => item.resource_type === 'video').length}/1 video
              </p>
              {form.media.length > 0 && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {form.media.map((item, index) => (
                    <div key={`${item.url}-${index}`} className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {item.resource_type === 'image'
                        ? <img src={item.url} alt={`Listing image ${index + 1} preview`} className="aspect-video w-full object-cover" />
                        : <video src={item.url} controls muted playsInline preload="metadata" className="aspect-video w-full object-cover" aria-label="Listing video preview" />}
                      <span className="block truncate px-2 py-1 text-[10px] font-semibold text-slate-600">{item.resource_type === 'image' ? `Image ${index + 1}` : 'Video preview'}</span>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, media: form.media.filter((_, mediaIndex) => mediaIndex !== index) })}
                        disabled={isUploadingMedia}
                        className="absolute right-1 top-1 rounded-full bg-white/95 p-1.5 text-slate-600 shadow hover:text-rose-600 disabled:opacity-50"
                        aria-label={`Remove listing ${item.resource_type}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {mediaUploadError && <p role="alert" className="text-xs font-medium text-rose-700">{mediaUploadError}</p>}
            </div>
            <div className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">Buyers create orders first, then pay KES orders in the Orders tab. Subscription renewals are manual; no automatic charges are made.</div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} disabled={isUploadingMedia} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={isSubmitting || isUploadingMedia} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                {isSubmitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{isSubmitting ? 'Saving…' : 'Save listing'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {orderingService && selectedOrderPackage && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 sm:p-6"
          role="presentation"
          onMouseDown={event => { if (event.target === event.currentTarget) setOrderingService(null); }}
        >
          <form
            onSubmit={event => void submitOrderRequest(event)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="marketplace-order-heading"
            className="my-auto max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  {subscriptionPeriod
                    ? `${subscriptionPeriod === 'week' ? 'Weekly' : 'Monthly'} subscription setup`
                    : orderRequestStep === 'options' ? 'Step 1 of 2 · Order options' : 'Step 2 of 2 · Order details'}
                </p>
                <h2 id="marketplace-order-heading" className="mt-1 text-xl font-black text-slate-900">
                  {subscriptionPeriod
                    ? `Start a ${subscriptionPeriod === 'week' ? 'weekly' : 'monthly'} subscription`
                    : orderRequestStep === 'options' ? 'Choose your service package' : 'Review your order request'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">{orderingService.title}</p>
              </div>
              <button type="button" onClick={() => setOrderingService(null)} className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close order flow">
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}

            {orderRequestStep === 'options' ? (
              <div className="space-y-5">
                <div role="group" aria-label="Choose a service package" className="grid gap-2 sm:grid-cols-3">
                  {getServicePackages(orderingService).map(servicePackage => (
                    <button
                      key={servicePackage.tier}
                      type="button"
                      aria-pressed={orderPackageTier === servicePackage.tier}
                      onClick={() => {
                        setOrderPackageTier(servicePackage.tier);
                        const packageMaxQuantity = Math.max(1, Math.min(10, Math.floor(1000000 / servicePackage.price_amount)));
                        setOrderQuantity(quantity => Math.min(quantity, packageMaxQuantity));
                      }}
                      className={`rounded-lg border px-3 py-3 text-left transition ${
                        orderPackageTier === servicePackage.tier
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <span className="block text-xs font-bold">{servicePackage.title}</span>
                      <span className="mt-1 block text-sm font-semibold">{formatMarketplacePrice(servicePackage.price_amount, servicePackage.currency)}</span>
                    </button>
                  ))}
                </div>
                <section aria-label={`${selectedOrderPackage.title} service package`} className="overflow-hidden rounded-xl border border-slate-300">
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
                    <h3 className="font-bold text-slate-900">{selectedOrderPackage.title} package</h3>
                    <span className="text-base font-bold text-slate-900">{formatMarketplacePrice(selectedOrderPackage.price_amount, selectedOrderPackage.currency)}</span>
                  </div>
                  <div className="space-y-3 p-4">
                    <p className="text-sm font-semibold text-slate-800">{orderingService.title}</p>
                    <p className="text-sm leading-6 text-slate-600">{selectedOrderPackage.description}</p>
                    <p className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                      <Clock3 className="h-4 w-4" /> {selectedOrderPackage.delivery_days} days delivery
                    </p>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="text-sm font-medium text-slate-700">Package quantity</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setOrderQuantity(quantity => Math.max(1, quantity - 1))}
                          disabled={orderQuantity <= 1}
                          className="grid h-9 w-9 place-items-center rounded-full border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label="Decrease package quantity"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <output aria-live="polite" className="min-w-5 text-center text-sm font-bold text-slate-900">{orderQuantity}</output>
                        <button
                          type="button"
                          onClick={() => setOrderQuantity(quantity => Math.min(maxOrderQuantity, quantity + 1))}
                          disabled={orderQuantity >= maxOrderQuantity}
                          className="grid h-9 w-9 place-items-center rounded-full border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label="Increase package quantity"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
                  <h3 className="text-sm font-bold text-slate-800">Order extras</h3>
                  <p className="mt-1 text-sm text-slate-600">This listing doesn’t have optional extras configured yet.</p>
                </section>

                <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center">
                  <p className="text-sm text-slate-600">Current request total <strong className="ml-1 text-slate-900">{formatMarketplacePrice(selectedOrderPackage.price_amount * orderQuantity, selectedOrderPackage.currency)}</strong></p>
                  <button
                    type="button"
                    onClick={() => { setError(''); setOrderRequestStep('details'); }}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-700"
                  >
                    Continue to order details <ArrowUpRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_250px]">
                <div className="space-y-5">
                  <section className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{orderingService.title}</h3>
                        <p className="mt-1 text-xs text-slate-600">{selectedOrderPackage.title} package · {selectedOrderPackage.delivery_days} days delivery</p>
                        <p className="mt-1 text-xs text-slate-600">Quantity: {orderQuantity}</p>
                      </div>
                      <span className="shrink-0 text-sm font-bold text-slate-900">{formatMarketplacePrice(selectedOrderPackage.price_amount * orderQuantity, selectedOrderPackage.currency)}</span>
                    </div>
                  </section>

                  <label className="block text-sm font-bold text-slate-800">Describe what you need
                    <textarea
                      required
                      minLength={10}
                      maxLength={3000}
                      rows={5}
                      value={requirements}
                      onChange={event => setRequirements(event.target.value)}
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-500"
                      placeholder="Share your goals, requirements, and any relevant links."
                    />
                  </label>

                  <section className="rounded-xl border border-slate-200 p-4">
                    <h3 className="text-sm font-bold text-slate-900">Payment methods</h3>
                    <p className="mt-1 text-sm font-semibold text-emerald-700">KES M-Pesa checkout is available from the Orders view after you create this order.</p>
                    <p className="mt-1 text-sm text-slate-600">Creating this {subscriptionPeriod ? 'subscription' : 'request'} does not charge you. Pay the order from the Orders view.</p>
                  </section>

                  <div className={`rounded-lg border p-3 text-xs leading-relaxed ${subscriptionPeriod ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : 'border-amber-200 bg-amber-50 text-amber-950'}`}>
                    {subscriptionPeriod
                      ? <><strong>No automatic charges.</strong> Pay each period manually. Your package price is locked; cancel at the end of a paid period. Create a renewal order within 7 days after a missed period.</>
                      : <><strong>No payment will be taken yet.</strong> This is an unpaid request for the seller to review. It does not reserve the seller or authorize work.</>}
                  </div>
                </div>

                <aside className="h-fit rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-bold text-slate-900">Price summary</h3>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between gap-3 text-slate-600">
                      <dt>{selectedOrderPackage.title} package</dt><dd>{formatMarketplacePrice(selectedOrderPackage.price_amount, selectedOrderPackage.currency)}</dd>
                    </div>
                    <div className="flex justify-between gap-3 text-slate-600">
                      <dt>{subscriptionPeriod ? 'Billing period' : 'Quantity'}</dt><dd>{subscriptionPeriod ? (subscriptionPeriod === 'week' ? 'Weekly' : 'Monthly') : `× ${orderQuantity}`}</dd>
                    </div>
                    <div className="flex justify-between gap-3 border-t border-slate-200 pt-3 font-bold text-slate-900">
                      <dt>{subscriptionPeriod ? 'First period' : 'Total (unpaid)'}</dt><dd>{formatMarketplacePrice(selectedOrderPackage.price_amount * orderQuantity, selectedOrderPackage.currency)}</dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-xs leading-5 text-slate-500">{subscriptionPeriod ? 'This first order becomes active only after payment confirmation.' : 'The final scope and price can be confirmed with the seller before any work begins.'}</p>
                </aside>

                <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-200 pt-4 sm:col-span-2 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      if (subscriptionPeriod) setOrderingService(null);
                      else setOrderRequestStep('options');
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ChevronLeft className="h-4 w-4" /> {subscriptionPeriod ? 'Cancel' : 'Back to options'}
                  </button>
                  <button type="submit" disabled={isSubmitting} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60">
                    {isSubmitting && <LoaderCircle className="h-4 w-4 animate-spin" />}{isSubmitting ? 'Creating…' : subscriptionPeriod ? 'Create subscription' : 'Send unpaid request'}
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>,
        document.body
      )}
      {paymentDialogOrder && createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4"
          role="presentation"
          onMouseDown={event => {
            if (!payingOrderId && event.target === event.currentTarget) setPaymentDialogOrder(null);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="marketplace-payment-title"
            noValidate
            onSubmit={event => void confirmOrderPayment(event)}
            onMouseDown={event => event.stopPropagation()}
            className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-6">
              <div className="flex items-start gap-3">
                <span className="rounded-xl bg-emerald-50 p-3 text-emerald-800"><Smartphone className="h-5 w-5" /></span>
                <div>
                  <h2 id="marketplace-payment-title" className="text-lg font-extrabold text-slate-900">Pay with M-Pesa</h2>
                  <p className="mt-1 text-sm text-slate-600">We’ll send a secure payment prompt to your phone.</p>
                </div>
              </div>
              <button type="button" disabled={Boolean(payingOrderId)} onClick={() => setPaymentDialogOrder(null)} aria-label="Close payment dialog" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-40"><X className="h-5 w-5" /></button>
            </header>

            <div className="space-y-5 px-5 py-5 sm:px-6">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-500">Order</p>
                <p className="mt-1 font-bold text-slate-900">{paymentDialogOrder.service_title}</p>
                <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 text-sm">
                  <span className="text-slate-600">Amount to pay</span>
                  <strong className="text-slate-900">{formatMarketplacePrice(paymentDialogOrder.price_amount * paymentDialogOrder.quantity, paymentDialogOrder.currency)}</strong>
                </div>
                {paymentDialogOrder.currency !== 'KES' && (
                  <div className="mt-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Charged in M-Pesa (KES)</span>
                      <strong className="text-slate-900">{paymentQuote ? formatMarketplacePrice(paymentQuote.kesAmount, 'KES') : 'Calculating…'}</strong>
                    </div>
                    {paymentQuote?.exchangeRate && <p className="mt-1 text-xs text-slate-500">Converted at 1 {paymentQuote.currency} = {paymentQuote.exchangeRate.toFixed(2)} KES. M-Pesa only accepts shillings, so the amount is rounded up to the next whole shilling.</p>}
                  </div>
                )}
              </div>

              <label htmlFor="marketplace-payment-phone" className="block text-sm font-bold text-slate-800">M-Pesa phone number
                <input
                  id="marketplace-payment-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  autoFocus
                  maxLength={16}
                  required
                  value={paymentPhone}
                  onChange={event => { setPaymentPhone(event.target.value); setPaymentDialogError(''); }}
                  disabled={Boolean(payingOrderId)}
                  placeholder="0712 345 678"
                  className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-base font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100 disabled:bg-slate-100"
                />
              </label>
              <p className="-mt-3 text-xs leading-relaxed text-slate-500">Use a Kenyan Safaricom number such as 0712345678 or +254712345678. Keep this dialog open while Trainluna confirms the payment.</p>

              {paymentDialogError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">{paymentDialogError}</p>}
              {payingOrderId === paymentDialogOrder.id && <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900"><LoaderCircle className="h-4 w-4 shrink-0 animate-spin" />Waiting for M-Pesa confirmation… Approve the prompt on your phone.</p>}
            </div>

            <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button type="button" disabled={Boolean(payingOrderId)} onClick={() => setPaymentDialogOrder(null)} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={Boolean(payingOrderId) || (paymentDialogOrder.currency !== 'KES' && !paymentQuote)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60">
                {payingOrderId === paymentDialogOrder.id && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {payingOrderId === paymentDialogOrder.id ? 'Waiting for payment…' : 'Send M-Pesa prompt'}
              </button>
            </footer>
          </form>
        </div>,
        document.body
      )}
      {messageConversationId && (
        <FreelancerMessagePopup
          conversationId={messageConversationId}
          onClose={() => setMessageConversationId(null)}
          onOpenOrders={() => {
            setMessageConversationId(null);
            selectView('orders');
          }}
        />
      )}
    </section>
  );
};
