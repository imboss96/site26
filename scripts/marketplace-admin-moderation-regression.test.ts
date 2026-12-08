import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202612030003_marketplace_review_moderation_audit.sql', 'utf8');
const service = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const component = fs.readFileSync('src/components/MarketplaceReviewModeration.tsx', 'utf8');
const settings = fs.readFileSync('src/components/MarketplaceFeeSettings.tsx', 'utf8');
const roadmap = fs.readFileSync('MARKETPLACE_ROADMAP.md', 'utf8');

assert.match(migration, /create table if not exists public\.marketplace_admin_audit_log/);
assert.match(migration, /previous_value jsonb/);
assert.match(migration, /new_value jsonb/);
assert.match(migration, /admin_moderate_marketplace_review_report/);
assert.match(migration, /public\.is_marketplace_super_admin\(\)/);
assert.match(migration, /reviewed_by = auth\.uid\(\)/);
assert.match(migration, /record_marketplace_admin_audit/);
assert.match(migration, /offset greatest\(coalesce\(p_offset, 0\), 0\)/);
assert.match(service, /fetchMarketplaceReviewReports/);
assert.match(service, /moderateMarketplaceReviewReport/);
assert.match(service, /fetchMarketplaceAdminAuditLog/);
assert.match(service, /p_offset: Math\.max/);
assert.match(component, /Hide review and resolve report/);
assert.match(component, /Dismiss report/);
assert.match(component, /View before and after values/);
assert.match(component, /Load more reports/);
assert.match(settings, /MarketplaceReviewModeration/);
assert.match(roadmap, /audited review and service-report moderation/);

console.log('Marketplace admin moderation regression checks passed.');
