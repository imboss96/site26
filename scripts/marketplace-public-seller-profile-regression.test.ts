import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202612070004_public_marketplace_seller_profile.sql', 'utf8');
const experienceMigration = fs.readFileSync('supabase/migrations/202612070005_marketplace_seller_experience_recommendations.sql', 'utf8');
const service = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const serviceMediaCarousel = fs.readFileSync('src/components/ServiceMediaCarousel.tsx', 'utf8');
const page = fs.readFileSync('src/components/MarketplaceSellerProfilePage.tsx', 'utf8');
const topTalent = fs.readFileSync('src/components/LandingTopTalent.tsx', 'utf8');
const discoveryRail = fs.readFileSync('src/components/MarketplaceDiscoveryRail.tsx', 'utf8');
const marketplaceUi = fs.readFileSync('src/components/FreelancerMarketplace.tsx', 'utf8');
const settings = fs.readFileSync('src/components/ProfileSettings.tsx', 'utf8');
const landing = fs.readFileSync('src/components/LandingPage.tsx', 'utf8');
const styles = fs.readFileSync('src/index.css', 'utf8');

for (const name of [
  'get_public_marketplace_seller_profile',
  'list_public_marketplace_seller_services',
  'get_public_marketplace_seller_rating',
  'list_public_marketplace_seller_reviews'
]) {
  assert.ok(migration.includes(`create or replace function public.${name}(`), `${name} is defined`);
  assert.match(migration, new RegExp(String.raw`grant execute on function public\.${name}\([^)]*\) to anon, authenticated`), `${name} is public`);
  assert.ok(service.includes(`rpc('${name}'`), `${name} is called by the client`);
}

// Public pages must never expose suspended sellers, hidden reviews, or full buyer names.
assert.match(migration, /moderation_status <> 'suspended'/);
assert.match(migration, /review\.status = 'published'/);
assert.match(migration, /upper\(left\(name_parts\.parts\[cardinality\(name_parts\.parts\)\], 1\)\) \|\| '\.'/);

// Work history and recommendations are stored, moderated, and exposed through the UI.
assert.match(experienceMigration, /work_experience jsonb not null default '\[\]'/);
assert.match(experienceMigration, /create or replace function public\.upsert_marketplace_seller_work_experience/);
assert.match(experienceMigration, /create or replace function public\.submit_marketplace_seller_recommendation/);
assert.match(experienceMigration, /create or replace function public\.review_marketplace_seller_recommendation/);
assert.match(experienceMigration, /recommendation\.status = 'published'/);
assert.match(experienceMigration, /status = 'pending'/);
assert.match(service, /rpc\('upsert_marketplace_seller_work_experience'/);
assert.match(service, /rpc\('list_public_marketplace_seller_recommendations'/);
assert.match(service, /rpc\('list_my_received_marketplace_seller_recommendations'/);
assert.match(service, /rpc\('review_marketplace_seller_recommendation'/);
assert.match(settings, /Approve & publish/);
assert.match(settings, /upsertMarketplaceSellerWorkExperience/);
assert.match(page, /submitMarketplaceSellerRecommendation/);
assert.match(landing, /onLogin=\{onLogin\}/);

// The page exposes all profile sections and never links unsafe portfolio URLs.
assert.match(page, /About Me/);
assert.match(page, /Work Experience/);
assert.match(page, /Recommendations/);
assert.match(page, /Show More Reviews/);
assert.match(page, /<FreelancerExperienceRating/);
assert.match(page, /<FreelancerTierBadge/);
assert.match(page, /const displayName = profile\.seller_name\.trim\(\) \|\| 'Freelancer'/);
assert.match(topTalent, /<strong title=\{name\}>\{name\}<\/strong>/);
assert.match(topTalent, /Build your product/);
assert.match(topTalent, /Create your visuals/);
assert.match(topTalent, /Grow your business/);
assert.match(landing, /onExploreCategory=\{handleCategorySelect\}/);
for (const category of ['Software QA', 'Web Development', 'AI Evaluation', 'Voice & Data Collection', 'UX Research', 'Graphics & Design', 'Digital Marketing', 'Writing & Translation', 'Video & Animation', 'Business']) {
  assert.ok(topTalent.includes(category), `${category} is visible in the project category feature`);
}
assert.match(topTalent, /categories: \[selectedCategory\]/);
assert.match(topTalent, /setSelectedCategory\(category\)/);
assert.match(topTalent, /<ServiceMediaCarousel/);
assert.match(topTalent, /media=\{getServiceMedia\(service\)\}/);
assert.match(serviceMediaCarousel, /setIsHovered\(true\)/);
assert.match(serviceMediaCarousel, /void element\.play\(\)/);
assert.match(discoveryRail, /whitespace-normal break-words[^"]*text-slate-600/);
assert.match(marketplaceUi, /min-w-0 break-words text-xs font-semibold leading-tight text-slate-600/);
const topTalentNameStyle = styles.match(/\.landing-top-talent-tile-copy strong \{([^}]*)\}/)?.[1] || '';
assert.match(topTalentNameStyle, /overflow-wrap: anywhere/);
assert.doesNotMatch(topTalentNameStyle, /-webkit-line-clamp/);
assert.match(page, /No work experience has been shared yet/);
assert.match(page, /No recommendations have been shared yet/);
assert.ok(page.includes('noopener noreferrer nofollow'));
assert.ok(page.includes('https?:'));

// Landing wiring: profile tiles open the profile; /freelancers/:slug is routable and survives back/forward.
assert.match(topTalent, /onSelectSeller\(service\.seller_id\)/);
assert.ok(landing.includes('readSellerTargetFromPath'));
assert.ok(landing.includes('/freelancers/'));
assert.match(landing, /<MarketplaceSellerProfilePage/);
assert.match(landing, /onContact=\{onMessageService\}/);

console.info('Marketplace public seller profile regression checks passed.');
