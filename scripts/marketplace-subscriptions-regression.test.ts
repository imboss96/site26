import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202612030008_marketplace_manual_subscriptions.sql', 'utf8');
const service = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const marketplace = fs.readFileSync('src/components/FreelancerMarketplace.tsx', 'utf8');
const serviceDetail = fs.readFileSync('src/components/ServiceGigDetailPage.tsx', 'utf8');
const subscriptions = fs.readFileSync('src/components/MarketplaceSubscriptions.tsx', 'utf8');
const dashboard = fs.readFileSync('src/components/MarketplaceDashboard.tsx', 'utf8');

assert.match(migration, /weekly_subscription_enabled boolean not null default false/);
assert.match(migration, /monthly_subscription_enabled boolean not null default false/);
assert.match(migration, /period_unit in \('week', 'month'\)/);
assert.match(migration, /currency text not null check \(currency = 'KES'\)/);
assert.match(migration, /grace_period_end = v_period_end \+ interval '7 days'/);
assert.match(migration, /v_subscription\.price_amount/);
assert.match(migration, /create_marketplace_subscription/);
assert.match(migration, /renew_marketplace_subscription/);
assert.match(migration, /cancel_marketplace_subscription/);
assert.match(migration, /get_my_marketplace_subscriptions/);
assert.match(migration, /record_marketplace_subscription_payment/);
assert.match(migration, /if new\.status = 'cancelled' and v_cycle\.cycle_number = 1 then/);
assert.match(migration, /transition_marketplace_order\(v_pending_order_id, 'cancelled'/);
assert.match(service, /createMarketplaceSubscription/);
assert.match(service, /renewMarketplaceSubscription/);
assert.match(service, /cancelMarketplaceSubscription/);
assert.match(marketplace, /weeklySubscriptionEnabled/);
assert.match(marketplace, /monthlySubscriptionEnabled/);
assert.match(marketplace, /createMarketplaceSubscription\(orderingService\.id/);
assert.match(serviceDetail, /Subscribe \{period === 'week' \? 'weekly' : 'monthly'\}/);
assert.match(subscriptions, /Renew manually/);
assert.match(subscriptions, /Cancel at period end/);
assert.match(subscriptions, /An order already created remains payable in Orders/);
assert.match(dashboard, /<MarketplaceSubscriptions onOpenOrders=\{onOpenOrders\} \/>/);

console.log('Marketplace subscriptions regression checks passed.');
