import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync('supabase/migrations/202612030001_marketplace_earnings_ledger.sql', 'utf8');
const service = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const dashboard = fs.readFileSync('src/components/MarketplaceDashboard.tsx', 'utf8');
const statements = fs.readFileSync('src/components/MarketplaceEarningsStatements.tsx', 'utf8');
const wallet = fs.readFileSync('src/components/WalletModal.tsx', 'utf8');
const styles = fs.readFileSync('src/index.css', 'utf8');
const statementMigration = fs.readFileSync('supabase/migrations/202612030002_marketplace_earnings_statements.sql', 'utf8');
const roadmap = fs.readFileSync('MARKETPLACE_ROADMAP.md', 'utf8');

assert.match(migration, /create table if not exists public\.marketplace_earnings_ledger/);
assert.match(migration, /event_key text not null unique/);
assert.match(migration, /'sale_pending'/);
assert.match(migration, /'sale_cleared'/);
assert.match(migration, /'dispute_hold'/);
assert.match(migration, /'cancellation_hold'/);
assert.match(migration, /'refund_deduction'/);
assert.match(migration, /where entry\.seller_id = auth\.uid\(\)/);
assert.match(service, /get_my_marketplace_earnings_summary/);
assert.match(service, /list_my_marketplace_earnings_ledger/);
assert.match(statementMigration, /get_my_marketplace_earnings_statement/);
assert.match(statementMigration, /get_my_marketplace_earnings_receipt/);
assert.match(statements, /Download CSV/);
assert.match(statements, /Print or save PDF/);
assert.match(wallet, /wallet-ledger-filter-button/);
assert.doesNotMatch(wallet, /bg-slate-900 text-white/);
assert.match(styles, /\.theme-shell main button\.wallet-ledger-filter-button\[aria-pressed="true"\][\s\S]*?color: #ffffff !important;/);
assert.match(dashboard, /Marketplace withdrawals are not enabled yet/);
assert.match(dashboard, /Each balance stays in the currency used for its order/);
assert.match(dashboard, /totalsByCurrency\.map/);
assert.match(roadmap, /international payout methods are not part of this delivery/);

console.log('Marketplace earnings regression checks passed.');
