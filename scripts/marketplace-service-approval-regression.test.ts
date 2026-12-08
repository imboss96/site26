import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202612030004_marketplace_service_approval.sql', 'utf8');
const service = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const queue = fs.readFileSync('src/components/MarketplaceServiceModeration.tsx', 'utf8');
const sellerUi = fs.readFileSync('src/components/FreelancerMarketplace.tsx', 'utf8');
const settings = fs.readFileSync('src/components/MarketplaceFeeSettings.tsx', 'utf8');
const roadmap = fs.readFileSync('MARKETPLACE_ROADMAP.md', 'utf8');

assert.match(migration, /moderation_status in \('draft', 'pending', 'approved', 'rejected'\)/);
assert.match(migration, /new\.status := 'draft';\s*new\.moderation_status := 'pending'/);
assert.match(migration, /list_marketplace_service_approval_queue/);
assert.match(migration, /admin_moderate_marketplace_service/);
assert.match(migration, /record_marketplace_admin_audit/);
assert.match(migration, /service\.moderation_status = 'pending'/);
assert.match(service, /fetchMarketplaceServiceModerationQueue/);
assert.match(service, /moderateMarketplaceService/);
assert.match(service, /select\('status,moderation_status'\)\.single\(\)/);
assert.match(queue, /Approve and publish/);
assert.match(queue, /Reject with feedback/);
assert.match(queue, /at least 10 characters/);
assert.match(sellerUi, /Pending approval/);
assert.match(sellerUi, /Admin feedback:/);
assert.match(settings, /MarketplaceServiceModeration/);
assert.match(roadmap, /service approval\/rejection/);

console.log('Marketplace service approval regression checks passed.');
