import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202611300005_marketplace_custom_offers.sql', 'utf8');
const service = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const popup = fs.readFileSync('src/components/FreelancerMessagePopup.tsx', 'utf8');

assert.match(migration, /create table if not exists public\.marketplace_custom_offers/);
assert.match(migration, /create table if not exists public\.marketplace_custom_offer_events/);
assert.match(migration, /create_marketplace_custom_offer/);
assert.match(migration, /respond_to_marketplace_custom_offer/);
assert.match(migration, /converted_to_order/);
assert.match(service, /createMarketplaceCustomOffer/);
assert.match(service, /respondToMarketplaceCustomOffer/);
assert.match(service, /fetchMarketplaceCustomOffers/);
assert.match(popup, /Create custom offer/);
assert.match(popup, /Accept & pay/);

console.log('Marketplace custom offer regression checks passed.');
