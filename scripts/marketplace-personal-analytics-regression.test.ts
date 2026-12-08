import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202612030007_marketplace_personal_analytics.sql', 'utf8');
const service = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const analytics = fs.readFileSync('src/components/MarketplacePersonalAnalytics.tsx', 'utf8');
const dashboard = fs.readFileSync('src/components/MarketplaceDashboard.tsx', 'utf8');
const backendSetup = fs.readFileSync('BACKEND_SETUP.md', 'utf8');
const roadmap = fs.readFileSync('MARKETPLACE_ROADMAP.md', 'utf8');

assert.match(migration, /get_marketplace_my_analytics/);
assert.match(migration, /p_viewer_role = 'seller' and service\.seller_id = v_user_id/);
assert.match(migration, /p_viewer_role = 'buyer' and event\.user_id = v_user_id/);
assert.match(migration, /p_viewer_role = 'buyer' and marketplace_order\.buyer_id = v_user_id/);
assert.match(migration, /Choose a 7, 30, or 90 day analytics window/);
assert.match(migration, /revoke all on function public\.get_marketplace_my_analytics/);
assert.match(migration, /grant execute on function public\.get_marketplace_my_analytics\(integer, text\) to authenticated/);
assert.match(service, /fetchMarketplacePersonalAnalytics/);
assert.match(analytics, /Service performance/);
assert.match(analytics, /Your marketplace activity/);
assert.match(analytics, /View-to-order rate/);
assert.match(dashboard, /<MarketplacePersonalAnalytics isSeller=\{isSeller\} \/>/);
assert.match(backendSetup, /202612030007_marketplace_personal_analytics\.sql/);
assert.match(roadmap, /seller and buyer analytics/i);

console.log('Marketplace personal analytics regression checks passed.');
