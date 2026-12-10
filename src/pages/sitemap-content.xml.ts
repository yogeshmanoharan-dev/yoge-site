import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { escapeXml } from '../lib/publication';
export const GET: APIRoute = async ({ site }) => {
  const rows = await env.DB.prepare(
    "SELECT '/lab/'||slug AS path,updated_at AS updated FROM projects WHERE is_published=1 UNION ALL SELECT '/resources/'||slug,updated_at FROM resources WHERE is_published=1 ORDER BY path",
  ).all<{ path: string; updated: string }>();
  const urls = rows.results.map(
    (r) =>
      '<url><loc>' +
      escapeXml(new URL(r.path, site).href) +
      '</loc><lastmod>' +
      escapeXml(r.updated.slice(0, 10)) +
      '</lastmod></url>',
  );
  return new Response(
    '<?xml version="1.0" encoding="utf-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      urls.join('') +
      '</urlset>',
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
