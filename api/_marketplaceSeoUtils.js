const SEARCH_PUBLIC_SERVICE_ARGUMENTS = (serviceId) => ({
  p_search: null,
  p_category: null,
  p_currency: null,
  p_seller_name: null,
  p_country: null,
  p_max_price: null,
  p_max_delivery_days: null,
  p_min_rating: null,
  p_seller_level: null,
  p_availability: null,
  p_timezone: null,
  p_page: 1,
  p_page_size: 1,
  p_service_id: serviceId,
  p_saved_only: false,
  p_sort: 'newest',
  p_categories: null,
  p_search_category_aliases: null
});

export function getMarketplaceSeoOrigin(env = process.env) {
  return new URL(env.APP_URL || env.VITE_APP_URL || 'https://connectfy.tech').origin;
}

function getSupabaseCredentials(env = process.env) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const key = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('Public marketplace SEO requires SUPABASE_URL and SUPABASE_ANON_KEY.');
  }
  return { url, key };
}

async function postSupabaseRpc(name, body, fetchImpl = fetch, env = process.env) {
  const { url, key } = getSupabaseCredentials(env);
  const response = await fetchImpl(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) {
    throw new Error(`Supabase RPC ${name} returned HTTP ${response.status}.`);
  }
  return response.json();
}

export async function fetchMarketplaceSeoService(serviceId, fetchImpl = fetch, env = process.env) {
  const rows = await postSupabaseRpc(
    'search_public_freelancer_services',
    SEARCH_PUBLIC_SERVICE_ARGUMENTS(serviceId),
    fetchImpl,
    env
  );
  return Array.isArray(rows) ? rows[0] || null : null;
}

export async function fetchMarketplaceSitemapServices(fetchImpl = fetch, env = process.env) {
  const rows = await postSupabaseRpc('list_marketplace_service_sitemap', {}, fetchImpl, env);
  return Array.isArray(rows) ? rows : [];
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

export function escapeXml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;'
  })[character]);
}

function normalizeText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function getPublicImage(service, origin) {
  const candidate = service.image_url
    || service.media?.find(item => item.resource_type === 'image')?.url;
  if (!candidate) return new URL('/connectfy-logo.svg', origin).toString();
  try {
    const url = new URL(candidate, origin);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.toString()
      : new URL('/connectfy-logo.svg', origin).toString();
  } catch {
    return new URL('/connectfy-logo.svg', origin).toString();
  }
}

export function renderMarketplaceServicePage(service, origin) {
  const title = normalizeText(service.title) || 'Freelance service';
  const description = normalizeText(service.description).slice(0, 320);
  const canonicalUrl = new URL(`/services/${encodeURIComponent(service.id)}/${slugify(title)}`, origin).toString();
  const imageUrl = getPublicImage(service, origin);
  const sellerName = normalizeText(service.seller_name) || 'Trainluna freelancer';
  const serviceUrl = new URL(
    `/?marketplace=1&publicBrowse=1&marketplaceService=${encodeURIComponent(service.id)}&marketplaceAction=view`,
    origin
  ).toString();
  const currency = normalizeText(service.currency);
  const price = Number(service.price_amount);
  const priceText = Number.isFinite(price) && price >= 0 ? `${currency} ${price.toLocaleString('en-US')}` : '';
  const structuredData = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: title,
    description,
    url: canonicalUrl,
    image: imageUrl,
    provider: { '@type': 'Person', name: sellerName },
    offers: Number.isFinite(price) && currency
      ? { '@type': 'Offer', price, priceCurrency: currency, availability: 'https://schema.org/InStock' }
      : undefined
  }).replace(/</g, '\\u003c');
  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  const safeSellerName = escapeHtml(sellerName);
  const safeCanonicalUrl = escapeHtml(canonicalUrl);
  const safeImageUrl = escapeHtml(imageUrl);
  const safeServiceUrl = escapeHtml(serviceUrl);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle} | Trainluna</title>
    <meta name="description" content="${safeDescription}">
    <meta name="robots" content="index,follow">
    <link rel="canonical" href="${safeCanonicalUrl}">
    <meta property="og:type" content="website">
    <meta property="og:title" content="${safeTitle} | Trainluna">
    <meta property="og:description" content="${safeDescription}">
    <meta property="og:url" content="${safeCanonicalUrl}">
    <meta property="og:image" content="${safeImageUrl}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${safeTitle} | Trainluna">
    <meta name="twitter:description" content="${safeDescription}">
    <meta name="twitter:image" content="${safeImageUrl}">
    <script type="application/ld+json">${structuredData}</script>
    <style>
      body{margin:0;background:#f8fafc;color:#0f172a;font:16px/1.65 system-ui,-apple-system,Segoe UI,sans-serif}
      main{box-sizing:border-box;margin:48px auto;max-width:820px;padding:32px;background:#fff;border:1px solid #e2e8f0;border-radius:20px}
      img{display:block;width:100%;max-height:420px;object-fit:cover;border-radius:14px;background:#f1f5f9}
      h1{font-size:clamp(1.7rem,5vw,2.4rem);line-height:1.2}
      .muted{color:#475569}.cta{display:inline-block;margin-top:18px;padding:12px 18px;border-radius:9px;background:#059669;color:#fff;font-weight:700;text-decoration:none}
      .brand{color:#047857;font-weight:800;text-decoration:none}
    </style>
  </head>
  <body>
    <main>
      <a class="brand" href="/">Trainluna</a>
      <article>
        <img src="${safeImageUrl}" alt="${safeTitle}">
        <p class="muted">${escapeHtml(normalizeText(service.category))} · Offered by ${safeSellerName}</p>
        <h1>${safeTitle}</h1>
        <p>${safeDescription}</p>
        <p class="muted">${priceText ? `Starting at ${escapeHtml(priceText)} · ` : ''}${Number(service.delivery_days) > 0 ? `${escapeHtml(service.delivery_days)} day delivery` : ''}</p>
        <a class="cta" href="${safeServiceUrl}">View service on Trainluna</a>
      </article>
    </main>
  </body>
</html>`;
}

function slugify(title) {
  return normalizeText(title)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/g, '') || 'service';
}
