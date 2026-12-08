import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202612030005_marketplace_admin_operations.sql', 'utf8');
const service = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const operations = fs.readFileSync('src/components/MarketplaceAdminOperations.tsx', 'utf8');
const serviceDetail = fs.readFileSync('src/components/ServiceGigDetailPage.tsx', 'utf8');
const marketplace = fs.readFileSync('src/components/FreelancerMarketplace.tsx', 'utf8');
const settings = fs.readFileSync('src/components/MarketplaceFeeSettings.tsx', 'utf8');
const setup = fs.readFileSync('BACKEND_SETUP.md', 'utf8');
const roadmap = fs.readFileSync('MARKETPLACE_ROADMAP.md', 'utf8');

assert.match(migration, /create table if not exists public\.marketplace_service_reports/);
assert.match(migration, /on conflict \(service_id, reporter_id\) do update/);
assert.match(migration, /admin_moderate_marketplace_service_report/);
assert.match(migration, /create table if not exists public\.marketplace_categories/);
for (const category of ['Software QA', 'Web Development', 'AI Evaluation', 'Voice & Data Collection', 'UX Research', 'Graphics & Design', 'Digital Marketing', 'Writing & Translation', 'Video & Animation', 'Business']) {
  assert.ok(migration.includes(`('${category}')`), `${category} is a project marketplace category`);
  assert.ok(marketplace.includes(`'${category}'`), `${category} is available in the marketplace fallback list`);
}
assert.match(migration, /admin_upsert_marketplace_category/);
assert.match(migration, /seller_level_override/);
assert.match(migration, /where profile\.role = 'tester'/);
assert.match(migration, /admin_update_marketplace_seller/);
assert.match(migration, /marketplace_seller_is_active\(seller_id\)/);
assert.match(migration, /guard_marketplace_order_seller_active/);
assert.match(migration, /list_marketplace_admin_orders/);
assert.match(migration, /admin_resolve_marketplace_dispute/);
assert.match(migration, /Refund exceeds the remaining refundable order amount/);
assert.match(migration, /moderation_status <> 'hidden'/);
assert.match(migration, /admin_hide_marketplace_delivery_file/);
assert.match(migration, /get_marketplace_admin_analytics/);
assert.match(migration, /admin_set_marketplace_fee_percent/);
assert.match(migration, /revoke update on public\.marketplace_settings from authenticated/);
assert.match(migration, /marketplace_fee_updated/);

for (const rpc of [
  'reportMarketplaceService',
  'fetchMarketplaceServiceReports',
  'moderateMarketplaceServiceReport',
  'fetchPublicMarketplaceCategories',
  'fetchMarketplaceAdminSellers',
  'updateMarketplaceAdminSeller',
  'fetchMarketplaceAdminOrders',
  'fetchMarketplaceAdminDisputes',
  'resolveMarketplaceAdminDispute',
  'fetchMarketplaceAdminDeliveryFiles',
  'hideMarketplaceAdminDeliveryFile',
  'fetchMarketplaceAdminAnalytics'
]) {
  assert.match(service, new RegExp(`function ${rpc}\\b`));
}
assert.match(service, /admin_set_marketplace_fee_percent/);
assert.match(operations, /Load more reports/);
assert.match(operations, /Load more sellers/);
assert.match(operations, /disabled:bg-slate-200 disabled:text-slate-700 disabled:opacity-100/);
assert.match(operations, /administrator reason of at least 10 characters to enable saving/i);
assert.match(operations, /Load more orders/);
assert.match(operations, /Load more disputes/);
assert.match(operations, /Load more files/);
assert.match(operations, /resolveMarketplaceAdminDispute/);
assert.match(operations, /Review file/);
assert.match(serviceDetail, /reportMarketplaceService/);
assert.match(serviceDetail, /Submit report/);
assert.match(marketplace, /fetchPublicMarketplaceCategories/);
assert.match(settings, /MarketplaceAdminOperations/);
assert.match(setup, /202612030005_marketplace_admin_operations\.sql/);
assert.match(roadmap, /not production-complete until the migration is applied/i);

console.log('Marketplace admin operations regression checks passed.');
