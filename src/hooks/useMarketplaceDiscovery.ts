import { useEffect, useState } from 'react';
import {
  fetchRecentlyViewedMarketplaceServices,
  fetchRecommendedMarketplaceServices,
  fetchTrendingMarketplaceServices,
  FreelancerService
} from '../lib/freelancerMarketplaceService';

type MarketplaceDiscoveryState = {
  trending: FreelancerService[];
  recommended: FreelancerService[];
  recentlyViewed: FreelancerService[];
  error: string;
};

const emptyDiscovery: MarketplaceDiscoveryState = {
  trending: [],
  recommended: [],
  recentlyViewed: [],
  error: ''
};

export function useMarketplaceDiscovery(enabled = true) {
  const [discovery, setDiscovery] = useState(emptyDiscovery);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    Promise.all([
      fetchTrendingMarketplaceServices(6),
      fetchRecommendedMarketplaceServices(6),
      fetchRecentlyViewedMarketplaceServices(6)
    ]).then(([trending, recommended, recentlyViewed]) => {
      if (active) setDiscovery({ trending, recommended, recentlyViewed, error: '' });
    }).catch(error => {
      console.error('Unable to load marketplace discovery services:', error);
      if (active) {
        setDiscovery({
          ...emptyDiscovery,
          error: error instanceof Error ? error.message : 'Marketplace discovery services could not be loaded.'
        });
      }
    });

    return () => {
      active = false;
    };
  }, [enabled]);

  return discovery;
}
