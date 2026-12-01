import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync('supabase/migrations/202611300001_marketplace_orders.sql', 'utf8');
const server = readFileSync('server.js', 'utf8');
const client = readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const marketplace = readFileSync('src/components/FreelancerMarketplace.tsx', 'utf8');

assert.match(migration, /create table if not exists public\.marketplace_payments/i);
assert.match(migration, /create table if not exists public\.marketplace_ledger_entries/i);
assert.match(migration, /create or replace function public\.begin_marketplace_payment/i);
assert.match(migration, /create or replace function public\.claim_marketplace_payment_stk_request/i);
assert.match(migration, /create or replace function public\.record_marketplace_payment_result/i);
assert.match(migration, /unique \(payment_id, entry_type\)/i);
assert.match(migration, /only a verified payment callback can mark an order as paid/i);
assert.match(server, /\/api\/marketplace-payments/);
assert.match(server, /\/api\/tinypesa\/stk\/marketplace/);
assert.match(server, /\/express\/get_status\//);
assert.match(server, /record_marketplace_payment_result/);
assert.match(client, /beginMarketplacePayment/);
assert.match(client, /waitForMarketplacePayment/);
assert.match(marketplace, /Pay now/);

console.info('Marketplace payment regression checks passed');
