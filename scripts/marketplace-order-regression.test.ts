import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync('supabase/migrations/202611300001_marketplace_orders.sql', 'utf8');
const service = readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');

assert.match(migration, /create table if not exists public\.marketplace_orders/i);
assert.match(migration, /status text not null default 'awaiting_payment'/i);
assert.match(migration, /'revision_requested'/i);
assert.match(migration, /create table if not exists public\.marketplace_order_events/i);
assert.match(migration, /create or replace function public\.create_marketplace_order/i);
assert.match(migration, /v_service public\.freelancer_services%rowtype/i);
assert.match(migration, /v_subtotal := round\(v_price \* p_quantity, 2\)/i);
assert.match(migration, /create or replace function public\.transition_marketplace_order/i);
assert.match(migration, /Only a verified payment callback can mark an order as paid/i);
assert.match(migration, /grant execute on function public\.create_marketplace_order/i);
assert.match(migration, /grant execute on function public\.transition_marketplace_order/i);
assert.match(service, /rpc\('create_marketplace_order'/i);
assert.match(service, /from\('marketplace_orders'\)/i);

console.info('Marketplace order regression checks passed');
