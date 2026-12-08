import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, BriefcaseBusiness, Volume2, VolumeX } from 'lucide-react';
import type { ServiceMediaItem } from '../lib/freelancerMarketplaceService';

type ServiceMediaCarouselProps = {
  media: ServiceMediaItem[];
  alt: string;
  className: string;
  onSelect?: () => void;
  ariaLabel?: string;
  tabIndex?: number;
  children?: React.ReactNode;
};

export const ServiceMediaCarousel: React.FC<ServiceMediaCarouselProps> = ({
  media,
  alt,
  className,
  onSelect,
  ariaLabel,
  tabIndex,
  children
}) => {
  const [imageIndex, setImageIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isVideoSuppressed, setIsVideoSuppressed] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [videoPlaybackFailed, setVideoPlaybackFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const images = media.filter(item => item.resource_type === 'image');
  const video = media.find(item => item.resource_type === 'video');
  const activeImage = images.length ? images[imageIndex % images.length] : undefined;

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;

    if (!isHovered || !video || isVideoSuppressed) {
      element.pause();
      if (element.readyState > 0) element.currentTime = 0;
      setVideoPlaybackFailed(false);
      setIsMuted(true);
      return;
    }

    setVideoPlaybackFailed(false);
    void element.play().catch(() => setVideoPlaybackFailed(true));
    return () => element.pause();
  }, [isHovered, isVideoSuppressed, video?.url]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onSelect || event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect();
    }
  };

  return (
    <div
      className={`service-media-carousel ${className}`}
      onMouseEnter={() => {
        setIsHovered(true);
        setIsVideoSuppressed(false);
      }}
      onMouseLeave={() => {
        setIsHovered(false);
        setIsVideoSuppressed(false);
      }}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
      role={onSelect ? 'button' : undefined}
      tabIndex={tabIndex ?? (onSelect ? 0 : undefined)}
      aria-label={onSelect ? ariaLabel ?? `View service media: ${alt}` : undefined}
    >
      {activeImage ? (
        <img className="service-media-carousel-image" src={activeImage.url} alt={alt} loading="lazy" draggable={false} />
      ) : (
        <div className="service-media-carousel-placeholder" aria-hidden="true">
          <BriefcaseBusiness />
        </div>
      )}
      {video && (
        <video
          ref={videoRef}
          className={`service-media-carousel-video${isHovered && !isVideoSuppressed && !videoPlaybackFailed ? ' is-visible' : ''}`}
          src={video.url}
          poster={activeImage?.url}
          muted={isMuted}
          playsInline
          loop
          preload="none"
          aria-label={`${alt} video preview`}
        />
      )}
      {video && !isVideoSuppressed && (
        <button
          type="button"
          className="service-media-carousel-mute"
          onClick={event => {
            event.stopPropagation();
            setIsMuted(muted => !muted);
          }}
          aria-label={isMuted ? 'Unmute video preview' : 'Mute video preview'}
          aria-pressed={!isMuted}
          title={isMuted ? 'Unmute video' : 'Mute video'}
        >
          {isMuted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        </button>
      )}
      {images.length > 1 && (
        <>
          <button
            type="button"
            className="service-media-carousel-arrow is-previous"
            onClick={event => {
              event.stopPropagation();
              if (video) setIsVideoSuppressed(true);
              setImageIndex(index => (index - 1 + images.length) % images.length);
            }}
            aria-label="Previous listing image"
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            className="service-media-carousel-arrow is-next"
            onClick={event => {
              event.stopPropagation();
              if (video) setIsVideoSuppressed(true);
              setImageIndex(index => (index + 1) % images.length);
            }}
            aria-label="Next listing image"
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </>
      )}
      {children}
    </div>
  );
};
