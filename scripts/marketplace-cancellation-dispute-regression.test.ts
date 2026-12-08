import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202611300006_marketplace_cancellations_disputes.sql', 'utf8');
const service = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const component = fs.readFileSync('src/components/MarketplaceOrderWorkspace.tsx', 'utf8');

assert.match(migration, /create table if not exists public\.marketplace_cancellation_requests/);
assert.match(migration, /create table if not exists public\.marketplace_disputes/);
assert.match(migration, /create table if not exists public\.marketplace_dispute_messages/);
assert.match(migration, /create table if not exists public\.marketplace_dispute_evidence/);
assert.match(migration, /create table if not exists public\.marketplace_refund_events/);
assert.match(migration, /request_marketplace_cancellation/);
assert.match(migration, /respond_marketplace_cancellation/);
assert.match(migration, /open_marketplace_dispute/);
assert.match(migration, /resolve_marketplace_dispute/);
assert.match(migration, /Only administrators can resolve disputes/);
assert.match(migration, /Refund cannot exceed the order subtotal/);
assert.match(migration, /has already been resolved/);
assert.match(service, /requestMarketplaceCancellation/);
assert.match(service, /respondToMarketplaceCancellation/);
assert.match(service, /openMarketplaceDispute/);
assert.match(component, /Request cancellation/);
assert.match(component, /Accept cancellation/);
assert.match(component, /Open dispute/);

console.log('Marketplace cancellation and dispute regression checks passed.');
