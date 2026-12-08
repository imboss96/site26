import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202612070009_hourly_rates.sql', 'utf8');
const marketplaceService = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const profileSettings = fs.readFileSync('src/components/ProfileSettings.tsx', 'utf8');
const sellerProfilePage = fs.readFileSync('src/components/MarketplaceSellerProfilePage.tsx', 'utf8');
const jobBoardService = fs.readFileSync('src/lib/jobBoardService.ts', 'utf8');
const jobsBoard = fs.readFileSync('src/components/JobsBoard.tsx', 'utf8');
const publicJobsPage = fs.readFileSync('src/components/PublicJobsPage.tsx', 'utf8');

assert.match(migration, /add column if not exists hourly_rate_kes integer/);
assert.match(migration, /set_marketplace_seller_hourly_rate/);
assert.match(migration, /where id = v_seller_id and role = 'tester'/);
assert.match(migration, /get_public_marketplace_seller_hourly_rate/);
assert.match(migration, /service\.status = 'published'/);
assert.match(migration, /add column if not exists salary_period text not null default 'unspecified'/);
assert.match(migration, /salary_period in \('hourly', 'monthly', 'yearly', 'fixed', 'unspecified'\)/);
assert.match(marketplaceService, /rpc\('set_marketplace_seller_hourly_rate'/);
assert.match(marketplaceService, /rpc\('get_public_marketplace_seller_hourly_rate'/);
assert.match(profileSettings, /Rate \(KES per hour\)/);
assert.match(profileSettings, /setMarketplaceSellerHourlyRate\(rate\)/);
assert.match(sellerProfilePage, /KES \{Number\(profile\.hourly_rate_kes\)\.toLocaleString\(\)\}\/hr/);
assert.match(jobBoardService, /salary_period: JobSalaryPeriod/);
assert.match(jobsBoard, /<option value="hourly">Per hour<\/option>/);
assert.match(publicJobsPage, /hourly: 'per hour'/);

console.info('Hourly rate regression checks passed.');
