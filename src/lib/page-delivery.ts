import astro from '@astrojs/cloudflare/entrypoints/server';
import { getHomeContent } from './home';
import { pageCacheKey } from './page-cache';

const publicPath =
  /^\/(?:$|about$|contact$|content$|links$|now$|lab(?:\/[a-z0-9-]+)?$|resources(?:\/[a-z0-9-]+)?$|sitemap-content\.xml$)/;
const policy = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300';
const escaped = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export async function servePage(request: Request, env: CloudflareBindings, ctx: ExecutionContext) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  if (path.startsWith('/fragments/'))
    return new Response('Page not found.', {
      status: 404,
      headers: { 'Cache-Control': 'no-store' },
    });
  if (!publicPath.test(path) || !['GET', 'HEAD'].includes(request.method))
    return astro.fetch(request, env, ctx);
  const cache = (caches as CacheStorage & { default: Cache }).default;
  const saveData = path === '/' && request.headers.get('Save-Data') === 'on';
  const cacheable = !url.search && !saveData && request.method === 'GET' && !import.meta.env.DEV;
  const cacheKey = pageCacheKey(path, url.origin);
  if (cacheable) {
    const prior = await cache.match(cacheKey);
    if (prior) return prior;
  }
  const mutableShell = ['/about', '/contact', '/content'].includes(path);
  let upstream = request;
  if (mutableShell) {
    const headers = new Headers(request.headers);
    for (const name of ['If-None-Match', 'If-Modified-Since', 'Range', 'If-Range'])
      headers.delete(name);
    upstream = new Request(request, { headers });
  }
  let response = await astro.fetch(upstream, env, ctx);
  if (response.status !== 200) return response;
  if (
    request.method === 'GET' &&
    mutableShell &&
    response.headers.get('content-type')?.includes('text/html')
  ) {
    const rewriter = new HTMLRewriter();
    if (path !== '/content') {
      const home = await getHomeContent(env.DB);
      if (path === '/contact')
        rewriter.on('[data-contact-profiles]', {
          element(el) {
            el.setInnerContent(
              home.profiles
                .map(
                  (p) =>
                    '<a rel="me" href="/r/social/' +
                    encodeURIComponent(p.platform) +
                    '">' +
                    escaped(p.label) +
                    '</a>',
                )
                .join(''),
              { html: true },
            );
          },
        });
      else
        rewriter.on('[data-about-copy]', {
          element(el) {
            el.setInnerContent(home.about.map((p) => '<p>' + escaped(p) + '</p>').join(''), {
              html: true,
            });
          },
        });
    } else {
      const frag = new URL('/fragments/content', url);
      frag.search = url.search;
      const contents = await astro.fetch(new Request(frag), env, ctx);
      if (contents.status >= 500) return astro.fetch(new Request(new URL('/500', url)), env, ctx);
      const html = await contents.text();
      rewriter.on('[data-content-index]', {
        element(el) {
          el.setInnerContent(html, { html: true });
        },
      });
      if (contents.status !== 200)
        response = new Response(response.body, {
          status: contents.status,
          headers: response.headers,
        });
    }
    response = rewriter.transform(response);
  }
  const result = new Response(response.body, response);
  if (mutableShell)
    for (const name of ['ETag', 'Last-Modified', 'Content-Length']) result.headers.delete(name);
  if (path === '/') result.headers.append('Vary', 'Save-Data');
  result.headers.set(
    'Cache-Control',
    response.status === 200 && !url.search && !saveData ? policy : 'no-store',
  );
  if (env.APP_ENV !== 'production') result.headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (cacheable && response.status === 200 && !result.headers.has('Set-Cookie')) {
    ctx.waitUntil(
      cache
        .put(cacheKey, result.clone())
        .catch(() => console.warn('Public page cache write unavailable.')),
    );
  }
  return result;
}
