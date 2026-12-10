import assert from 'node:assert/strict';

const url = new URL(process.argv[2] ?? 'http://127.0.0.1:4321');
const preview = !process.argv.includes('--production');
assert.ok(
  url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname),
  'Remote smoke tests require HTTPS.',
);
const get = (path, options = {}) =>
  fetch(new URL(path, url), { signal: AbortSignal.timeout(30000), ...options });
for (const path of [
  '/',
  '/about',
  '/lab',
  '/content',
  '/resources',
  '/links',
  '/now',
  '/uses',
  '/contact',
  '/newsletter',
  '/privacy',
]) {
  const res = await get(path);
  assert.equal(res.status, 200, path);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff', path);
  assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin', path);
  assert.equal(res.headers.get('set-cookie'), null, path + ' does not set a visitor cookie');
  const text = await res.text();
  assert.equal((text.match(/<h1\b/g) ?? []).length, 1, path);
  assert.doesNotMatch(text, /TODO\(yoge\)|DEMO —/);
  assert.match(text, /<link rel="canonical"/);
  assert.match(text, /property="og:image"/);
  if (preview) {
    assert.match(text, /<meta name="robots" content="noindex, nofollow"/, path);
    assert.match(res.headers.get('x-robots-tag') ?? '', /\bnoindex\b/i, path);
  }
  if (path === '/') {
    const css = text.match(/<link[^>]*href="([^"]+\.css)"/);
    if (css) assert.match((await get(css[1])).headers.get('content-type') ?? '', /text\/css/);
    else assert.match(text, /<style/);
  }
}
const rss = await get('/rss.xml');
assert.equal(rss.status, 200);
const feed = await rss.text();
const article = feed.match(/<item>[\s\S]*?<link>([^<]+)<\/link>/)?.[1];
if (article) {
  const path = new URL(article).pathname;
  const res = await get(path);
  assert.equal(res.status, 200, path);
  assert.match(await res.text(), /<article\b/);
  console.log('PASS published article ' + path);
}
for (const path of ['/sitemap-index.xml', '/sitemap-content.xml', '/robots.txt', '/og/default.png'])
  assert.equal((await get(path)).status, 200, path);
const health = await get('/api/health');
assert.equal(health.status, 200);
assert.equal((await health.json()).db, 'ok');
const admin = await get('/admin', { redirect: 'manual' });
assert.equal(admin.status, 302);
assert.equal(new URL(admin.headers.get('location'), url).pathname, '/admin/login');
assert.match(admin.headers.get('cache-control') ?? '', /no-store/);
assert.equal((await get('/missing-public-page')).status, 404);
console.log(
  'PASS ' +
    url.origin +
    ': 11 public pages, CSS, privacy headers, metadata, feed, sitemaps, robots, share image, 404, D1 health and private admin redirect.',
);
