import React, { useRef } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Heart } from 'lucide-react';
import { FreelancerService, getServiceMedia } from '../lib/freelancerMarketplaceService';
import { formatMarketplacePrice } from '../lib/marketplaceCurrency';
import { ServiceMediaCarousel } from './ServiceMediaCarousel';

type MarketplaceDiscoveryRailProps = {
  title: string;
  services: FreelancerService[];
  onSelectService: (service: FreelancerService) => void;
  layout?: 'grid' | 'carousel';
  onKeepExploring?: () => void;
  savedServiceIds?: ReadonlySet<string>;
  onToggleSaved?: (service: FreelancerService) => void;
  savingServiceId?: string | null;
};

export const MarketplaceDiscoveryRail: React.FC<MarketplaceDiscoveryRailProps> = ({
  title,
  services,
  onSelectService,
  layout = 'grid',
  onKeepExploring,
  savedServiceIds,
  onToggleSaved,
  savingServiceId
}) => {
  const isCarousel = layout === 'carousel';
  const trackRef = useRef<HTMLDivElement>(null);
  if (!services.length && !onKeepExploring) return null;
  const scrollRail = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (track) track.scrollBy({ left: direction * track.clientWidth * 0.75, behavior: 'smooth' });
  };

  return (
    <section aria-label={title} className={isCarousel ? 'marketplace-home-recommendations' : 'my-7'}>
      <header className={isCarousel ? 'marketplace-discovery-rail-header' : undefined}>
        <h2 className={isCarousel ? '' : 'mb-3 text-lg font-bold text-slate-900'}>{title}</h2>
        {isCarousel && (
          <div className="marketplace-discovery-rail-controls">
            <button type="button" aria-label="Scroll recommendations left" onClick={() => scrollRail(-1)}>
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" aria-label="Scroll recommendations right" onClick={() => scrollRail(1)}>
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        )}
      </header>
      <div ref={trackRef} className={isCarousel ? 'marketplace-discovery-rail-track' : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'}>
        {isCarousel && onKeepExploring && (
          <button type="button" className="marketplace-discovery-keep-exploring" onClick={onKeepExploring}>
            <span className="marketplace-discovery-keep-exploring-icon"><ArrowUpRight aria-hidden="true" /></span>
            <span>Keep exploring</span>
            <small>Discover more Trainluna services</small>
          </button>
        )}
        {services.map(service => {
          const media = getServiceMedia(service);
          const image = media.find(item => item.resource_type === 'image')?.url;
          if (isCarousel) {
            const isSaved = savedServiceIds?.has(service.id) ?? false;
            return (
              <article key={service.id} className="marketplace-discovery-card">
                <ServiceMediaCarousel
                  media={media}
                  alt={service.title}
                  className="marketplace-discovery-card-media"
                  onSelect={() => onSelectService(service)}
                >
                  {onToggleSaved && (
                    <button
                      type="button"
                      className="marketplace-discovery-card-save"
                      aria-label={isSaved ? `Remove ${service.title} from saved services` : `Save ${service.title}`}
                      aria-pressed={isSaved}
                      disabled={savingServiceId === service.id}
                      onClick={event => {
                        event.stopPropagation();
                        onToggleSaved(service);
                      }}
                    >
                      <Heart aria-hidden="true" fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                  )}
                </ServiceMediaCarousel>
                <button type="button" className="marketplace-discovery-card-title" onClick={() => onSelectService(service)}>
                  {service.title}
                </button>
                <div className="marketplace-discovery-card-meta">
                  <span>{service.seller_name || 'Trainluna freelancer'}</span>
                  <strong>From {formatMarketplacePrice(service.price_amount, service.currency)}</strong>
                </div>
              </article>
            );
          }

          return (
            <button
              key={service.id}
              type="button"
              onClick={() => onSelectService(service)}
              className="group min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
            >
              {image ? (
                <img src={image} alt="" loading="lazy" className="aspect-[16/9] w-full bg-slate-100 object-cover" />
              ) : (
                <div className="aspect-[16/9] w-full bg-gradient-to-br from-emerald-50 to-slate-100" aria-hidden="true" />
              )}
              <span className="block p-3">
                <span className="block truncate text-[11px] font-semibold text-slate-500">{service.category}</span>
                <span className="mt-1 flex min-h-12 items-center gap-3">
                  <span className="min-w-0 flex-1 line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-emerald-800">{service.title}</span>
                  <span className="flex w-[76px] shrink-0 flex-col items-center gap-1 text-center" title={service.seller_name || 'Freelancer'}>
                    {service.seller_avatar ? (
                      <img src={service.seller_avatar} alt="" loading="lazy" className="h-9 w-9 rounded-full border border-slate-200 object-cover shadow-sm" />
                    ) : (
                      <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-800">
                        {(service.seller_name || 'F').trim().slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="w-full whitespace-normal break-words text-[10px] font-semibold leading-tight text-slate-600">{service.seller_name || 'Freelancer'}</span>
                  </span>
                </span>
                <span className="mt-2 block text-xs font-semibold text-slate-700">
                  From {formatMarketplacePrice(service.price_amount, service.currency)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
