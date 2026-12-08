import {
  fetchMarketplaceSeoService,
  getMarketplaceSeoOrigin,
  renderMarketplaceServicePage
} from './_marketplaceSeoUtils.js';
import { slugifyMarketplaceServiceTitle } from '../src/lib/marketplaceSeoShared.js';

export default async function marketplaceServiceSeo(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).send('Method not allowed.');
  }

  const serviceId = typeof req.query.id === 'string' ? req.query.id : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(serviceId)) {
    return res.status(404).send('Service not found.');
  }

  try {
    const origin = getMarketplaceSeoOrigin();
    const service = await fetchMarketplaceSeoService(serviceId);
    if (!service) return res.status(404).send('Service not found.');

    const canonicalPath = `/services/${encodeURIComponent(service.id)}/${slugifyMarketplaceServiceTitle(service.title)}`;
    const requestedPath = `/services/${encodeURIComponent(serviceId)}/${typeof req.query.slug === 'string' ? req.query.slug : ''}`;
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    if (requestedPath !== canonicalPath) {
      res.setHeader('Location', canonicalPath);
      return res.status(308).end();
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'index, follow');
    return res.status(200).send(renderMarketplaceServicePage(service, origin));
  } catch (error) {
    console.error('Unable to render public marketplace service page:', error);
    return res.status(503).send('Service details are temporarily unavailable.');
  }
}
