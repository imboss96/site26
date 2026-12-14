import {
  escapeXml,
  fetchMarketplaceSitemapServices,
  getMarketplaceSeoOrigin
} from './_marketplaceSeoUtils.js';
import { slugifyMarketplaceServiceTitle } from '../src/lib/marketplaceSeoShared.js';

export default async function marketplaceSitemap(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).send('Method not allowed.');
  }

  try {
    const origin = getMarketplaceSeoOrigin();
    const services = await fetchMarketplaceSitemapServices();
    const staticEntries = ['/', '/terms', '/privacy'].map(path => {
      const location = new URL(path, origin).toString();
      return `<url><loc>${escapeXml(location)}</loc></url>`;
    });
    const serviceEntries = services.map(service => {
      const location = new URL(
        `/services/${encodeURIComponent(service.id)}/${slugifyMarketplaceServiceTitle(service.title)}`,
        origin
      ).toString();
      const lastModified = service.updated_at ? new Date(service.updated_at) : null;
      const lastmod = lastModified && !Number.isNaN(lastModified.valueOf())
        ? `<lastmod>${lastModified.toISOString()}</lastmod>`
        : '';
      return `<url><loc>${escapeXml(location)}</loc>${lastmod}</url>`;
    });
    const entries = [...staticEntries, ...serviceEntries];

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join('')}</urlset>`
    );
  } catch (error) {
    console.error('Unable to build public marketplace sitemap:', error);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(503).send('Sitemap is temporarily unavailable.');
  }
}
