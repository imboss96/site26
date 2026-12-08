import React from 'react';
import { BadgeCheck, Star } from 'lucide-react';

type FreelancerExperienceRatingProps = {
  rating?: number | string | null;
  reviewCount?: number | string | null;
};

type FreelancerTierBadgeProps = {
  tier?: string | null;
};

export const FreelancerExperienceRating: React.FC<FreelancerExperienceRatingProps> = ({
  rating,
  reviewCount
}) => {
  const numericRating = Number(rating);
  const numericReviewCount = Number(reviewCount);
  const hasExperienceRating = Number.isFinite(numericRating)
    && numericRating >= 1
    && numericRating <= 5
    && Number.isInteger(numericReviewCount)
    && numericReviewCount > 0;

  if (!hasExperienceRating) {
    return <div className="connectfy-experience-rating connectfy-experience-rating-new">New</div>;
  }

  const accessibleRating = `Freelancer experience rating ${numericRating.toFixed(1)} out of 5 based on ${numericReviewCount} approved project reviews. This is not a review of this service.`;

  return (
    <div className="connectfy-experience-rating" title={accessibleRating} aria-label={accessibleRating}>
      <Star aria-hidden="true" />
      <strong>{numericRating.toFixed(1)}</strong>
      <span>({numericReviewCount.toLocaleString()})</span>
    </div>
  );
};

export const FreelancerTierBadge: React.FC<FreelancerTierBadgeProps> = ({ tier }) => {
  if (tier !== 'Top Rated') return null;

  return (
    <span
      className="connectfy-freelancer-tier-badge"
      title="Top Rated based on Trainluna's freelancer experience ranking"
    >
      <BadgeCheck aria-hidden="true" />
      Top Rated
    </span>
  );
};
