import assert from 'node:assert/strict';
import fs from 'node:fs';
import marketplaceServiceSeo from '../api/marketplace-service-seo.js';
import marketplaceSitemap from '../api/marketplace-sitemap.js';
import {
  escapeHtml,
  escapeXml,
  fetchMarketplaceSeoService,
  getMarketplaceSeoOrigin,
  renderMarketplaceServicePage
} from '../api/_marketplaceSeoUtils.js';
import { buildMarketplaceServicePath } from '../src/lib/marketplaceSeoShared.js';

const serviceId = 'c61e1f70-6f96-4f90-83d9-711effcf7f46';
const analyticsMigration = fs.readFileSync(
  'supabase/migrations/202612020003_marketplace_discovery_analytics.sql',
  'utf8'
);
const serviceLayer = fs.readFileSync('src/lib/freelancerMarketplaceService.ts', 'utf8');
const marketplaceUi = fs.readFileSync('src/components/FreelancerMarketplace.tsx', 'utf8');
const landingUi = fs.readFileSync('src/components/LandingPage.tsx', 'utf8');
const backend = fs.readFileSync('server.js', 'utf8');
const indexHtml = fs.readFileSync('index.html', 'utf8');
const appMetadata = fs.readFileSync('metadata.json', 'utf8');
const brandLogo = fs.readFileSync('public/trainluna-logo.svg', 'utf8');
const llms = fs.readFileSync('public/llms.txt', 'utf8');
const robots = fs.readFileSync('robots.txt', 'utf8');

assert.match(analyticsMigration, /event_type in \('impression', 'view', 'save', 'message', 'order'\)/);
assert.match(analyticsMigration, /enable row level security/);
assert.match(analyticsMigration, /on conflict \(event_key\) do nothing/);
assert.match(analyticsMigration, /record_marketplace_favorite_event/);
assert.match(analyticsMigration, /record_marketplace_message_event/);
assert.match(analyticsMigration, /record_marketplace_paid_order_event/);
assert.match(analyticsMigration, /list_trending_marketplace_services/);
assert.match(analyticsMigration, /list_recommended_marketplace_services/);
assert.match(analyticsMigration, /list_recently_viewed_marketplace_services/);
assert.match(analyticsMigration, /list_marketplace_service_sitemap/);
assert.match(backend, /app\.get\('\/api\/marketplace-service-seo'/);
assert.match(backend, /app\.get\('\/api\/marketplace-sitemap'/);
assert.match(serviceLayer, /recordMarketplaceServiceEvents/);
assert.match(serviceLayer, /sessionStorage\.getItem/);
assert.match(serviceLayer, /fetchTrendingMarketplaceServices/);
assert.match(marketplaceUi, /buildMarketplaceServicePath/);
assert.match(marketplaceUi, /marketplaceAction/);
assert.match(landingUi, /MarketplaceDiscoveryRail/);
assert.match(landingUi, /marketplaceAction/);
assert.match(indexHtml, /<title>Trainluna - Freelance Marketplace/);
assert.match(indexHtml, /\/trainluna-logo\.svg/);
const siteSchemaMatch = indexHtml.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
assert.ok(siteSchemaMatch);
const siteSchema = JSON.parse(siteSchemaMatch[1]);
assert.deepEqual(siteSchema['@graph'].map((entry: { '@type': string }) => entry['@type']), ['Organization', 'WebSite']);
assert.doesNotMatch(indexHtml, /sign26/);
assert.match(appMetadata, /"name": "Trainluna"/);
assert.match(llms, /Trainluna is an online freelance marketplace/);
assert.match(llms, /https:\/\/trainluna\.com\/sitemap\.xml/);
assert.match(brandLogo, />Trainluna<\/text>/);
assert.match(robots, /https:\/\/trainluna\.com\/sitemap\.xml/);

const service = {
  id: serviceId,
  title: 'QA <script>alert("x")</script> & quality',
  description: 'Useful <b>QA</b> service & support.',
  category: 'Software QA',
  seller_name: 'A & B',
  price_amount: 250,
  currency: 'USD',
  delivery_days: 3,
  image_url: 'javascript:alert(1)',
  media: []
};

assert.equal(getMarketplaceSeoOrigin({ APP_URL: 'https://marketplace.example/path' }), 'https://marketplace.example');
assert.equal(escapeHtml(`<>&"'`), '&lt;&gt;&amp;&quot;&#39;');
assert.equal(escapeXml(`<>&"'`), '&lt;&gt;&amp;&quot;&apos;');
assert.equal(
  buildMarketplaceServicePath(service),
  `/services/${serviceId}/qa-script-alert-x-script-quality`
);

const rendered = renderMarketplaceServicePage(service, 'https://marketplace.example');
assert.match(rendered, /<title>QA[\s\S]*\| Trainluna<\/title>/);
assert.match(rendered, /QA &lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt; &amp; quality/);
assert.match(rendered, /<link rel="canonical" href="https:\/\/marketplace\.example\/services\//);
assert.match(rendered, /"@type":"Service"/);
assert.doesNotMatch(rendered, /<script>alert\(1\)<\/script>/);
assert.doesNotMatch(rendered, /src="javascript:/);

const captured = { url: '', init: undefined as RequestInit | undefined };
const fetchMock = async (url: string, init?: RequestInit) => {
  captured.url = url;
  captured.init = init;
  return {
    ok: true,
    status: 200,
    json: async () => [service]
  } as Response;
};
const fetched = await fetchMarketplaceSeoService(serviceId, fetchMock, {
  SUPABASE_URL: 'https://project.supabase.co/',
  SUPABASE_ANON_KEY: 'public-anon-key'
});
assert.equal(fetched?.id, serviceId);
assert.equal(captured.url, 'https://project.supabase.co/rest/v1/rpc/search_public_freelancer_services');
assert.equal(captured.init?.headers && new Headers(captured.init.headers).get('apikey'), 'public-anon-key');
assert.equal(JSON.parse(String(captured.init?.body)).p_service_id, serviceId);
await assert.rejects(() => fetchMarketplaceSeoService(serviceId, fetchMock, {}), /SUPABASE_URL and SUPABASE_ANON_KEY/);

const originalFetch = globalThis.fetch;
process.env.SUPABASE_URL = 'https://project.supabase.co';
process.env.SUPABASE_ANON_KEY = 'public-anon-key';
globalThis.fetch = async (input: RequestInfo | URL) => {
  const url = String(input);
  const rows = url.endsWith('/list_marketplace_service_sitemap')
    ? [{ id: serviceId, title: service.title, updated_at: '2026-12-01T10:00:00.000Z' }]
    : [service];
  return new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

const makeResponse = () => ({
  statusCode: 200,
  body: '',
  headers: {} as Record<string, string>,
  setHeader(name: string, value: string) { this.headers[name] = value; },
  status(code: number) { this.statusCode = code; return this; },
  send(body: string) { this.body = body; return this; },
  end() { return this; },
  type(_type: string) { return this; }
});

const redirectedResponse = makeResponse();
await marketplaceServiceSeo(
  { method: 'GET', query: { id: serviceId, slug: 'old-slug' } } as never,
  redirectedResponse as never
);
assert.equal(redirectedResponse.statusCode, 308);
assert.equal(redirectedResponse.headers.Location, `/services/${serviceId}/qa-script-alert-x-script-quality`);

const pageResponse = makeResponse();
await marketplaceServiceSeo(
  { method: 'GET', query: { id: serviceId, slug: 'qa-script-alert-x-script-quality' } } as never,
  pageResponse as never
);
assert.equal(pageResponse.statusCode, 200);
assert.match(pageResponse.headers['Content-Type'], /text\/html/);
assert.match(pageResponse.body, /&lt;script&gt;/);

const sitemapResponse = makeResponse();
await marketplaceSitemap({ method: 'GET' } as never, sitemapResponse as never);
assert.equal(sitemapResponse.statusCode, 200);
assert.match(sitemapResponse.headers['Content-Type'], /application\/xml/);
assert.match(sitemapResponse.body, /<loc>https:\/\/trainluna\.com\/<\/loc>/);
assert.match(sitemapResponse.body, /<loc>https:\/\/trainluna\.com\/terms<\/loc>/);
assert.match(sitemapResponse.body, /<loc>https:\/\/trainluna\.com\/privacy<\/loc>/);
assert.match(sitemapResponse.body, new RegExp(`<loc>https://trainluna\\.com/services/${serviceId}/qa-script-alert-x-script-quality</loc>`));

const methodResponse = makeResponse();
await marketplaceSitemap({ method: 'POST' } as never, methodResponse as never);
assert.equal(methodResponse.statusCode, 405);

globalThis.fetch = originalFetch;
console.log('Marketplace discovery, analytics, and SEO regression checks passed.');
