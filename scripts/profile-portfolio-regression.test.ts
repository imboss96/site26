import assert from 'node:assert/strict';
import fs from 'node:fs';

const profile = fs.readFileSync('src/components/ProfileSettings.tsx', 'utf8');

assert.match(profile, /Portfolio projects/);
assert.match(profile, /handlePortfolioDraftSubmit/);
assert.match(profile, /savePortfolio = async/);
assert.match(profile, /portfolio: portfolioItems/);
assert.match(profile, /updateTesterProfile\(\{ portfolio: portfolioItems \}\)/);
assert.match(profile, /Remove \$\{item\.title\} from portfolio/);

console.log('Profile portfolio regression checks passed.');
