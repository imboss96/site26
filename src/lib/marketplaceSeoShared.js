export function slugifyMarketplaceServiceTitle(title) {
  const slug = String(title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/g, '');
  return slug || 'service';
}

export function buildMarketplaceServicePath(service) {
  return `/services/${encodeURIComponent(service.id)}/${slugifyMarketplaceServiceTitle(service.title)}`;
}

export function buildMarketplaceServiceUrl(service, origin) {
  const baseOrigin = origin || (typeof window !== 'undefined' ? window.location.origin : 'https://connectfy.tech');
  return new URL(buildMarketplaceServicePath(service), baseOrigin).toString();
}
