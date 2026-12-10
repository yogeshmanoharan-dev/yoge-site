import type { APIRoute } from 'astro';
export const prerender = true;
export const GET: APIRoute = ({ site }) =>
  new Response(
    (__YOGE_ENV__ === 'production'
      ? 'User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /r/\nDisallow: /forms/\nDisallow: /fragments/\n'
      : 'User-agent: *\nDisallow: /\n') +
      'Sitemap: ' +
      new URL('/sitemap-index.xml', site).href +
      '\n',
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
