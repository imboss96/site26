import assert from 'node:assert/strict';
import fs from 'node:fs';

const component = fs.readFileSync('src/components/MarketplaceDashboard.tsx', 'utf8');
const marketplace = fs.readFileSync('src/components/FreelancerMarketplace.tsx', 'utf8');

assert.match(component, /Active orders/);
assert.match(component, /Awaiting payment/);
assert.match(component, /Marketplace spend/);
assert.match(component, /Net order value/);
assert.match(component, /Recent marketplace orders/);
assert.match(marketplace, /MarketplaceDashboard/);
assert.match(marketplace, /id: 'dashboard'/);
assert.match(marketplace, /bg-slate-900 text-\[#fff\]/);

console.log('Marketplace dashboard regression checks passed.');
