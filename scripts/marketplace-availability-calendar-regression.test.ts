import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202612030006_marketplace_seller_availability_calendar.sql', 'utf8');
const service = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const settings = fs.readFileSync('src/components/MarketplaceSellerAvailabilitySettings.tsx', 'utf8');
const profile = fs.readFileSync('src/components/ProfileSettings.tsx', 'utf8');
const serviceDetail = fs.readFileSync('src/components/ServiceGigDetailPage.tsx', 'utf8');
const backendSetup = fs.readFileSync('BACKEND_SETUP.md', 'utf8');
const roadmap = fs.readFileSync('MARKETPLACE_ROADMAP.md', 'utf8');

assert.match(migration, /marketplace_seller_weekly_availability/);
assert.match(migration, /marketplace_seller_time_off_dates/);
assert.match(migration, /enable row level security/);
assert.match(migration, /save_marketplace_seller_availability/);
assert.match(migration, /get_marketplace_seller_availability/);
assert.match(migration, /Only freelancers can update an availability calendar/);
assert.match(migration, /Use one valid, non-overlapping time window per weekday/);
assert.match(migration, /pg_catalog\.pg_timezone_names/);
assert.match(migration, /v_local_today/);
assert.match(service, /fetchMyMarketplaceSellerAvailability/);
assert.match(service, /fetchMarketplaceSellerAvailability/);
assert.match(service, /saveMarketplaceSellerAvailability/);
assert.match(settings, /Buyers can view this schedule but cannot reserve a time slot/);
assert.match(settings, /<input type="time"/);
assert.match(settings, /!window\.start_time \|\| !window\.end_time/);
assert.match(settings, /Dates are not converted/);
assert.match(settings, /Upcoming time off/);
assert.match(profile, /MarketplaceSellerAvailabilitySettings/);
assert.match(serviceDetail, /Weekly availability/);
assert.match(serviceDetail, /does not reserve appointments/);
assert.match(backendSetup, /202612030006_marketplace_seller_availability_calendar\.sql/);
assert.match(roadmap, /seller availability calendar/);

console.log('Marketplace availability calendar regression checks passed.');
