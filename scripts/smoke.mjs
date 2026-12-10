import assert from 'node:assert/strict';

const url = new URL(process.argv[2] ?? 'http://127.0.0.1:4321');
assert.ok(
  url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname),
  'Remote smoke tests require HTTPS.',
);
const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
assert.equal(response.status, 200, 'Home page must return 200.');
assert.match(response.headers.get('content-type') ?? '', /text\/html/);
assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
// Cloudflare version URLs normalize this header to `noindex`.
assert.match(response.headers.get('x-robots-tag') ?? '', /\bnoindex\b/i);
assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
assert.equal(response.headers.get('set-cookie'), null, 'The hello page must not set cookies.');
const html = await response.text();
assert.match(html, /Yogesh Manoharan/);
assert.match(html, /<meta\s+name="robots"\s+content="noindex, nofollow"/);
const heading = html
  .match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]
  .replace(/<[^>]*>/g, '')
  .replace(/\s+/g, ' ')
  .trim();
assert.ok(heading?.length, 'Home displays the configured headline.');
assert.equal((html.match(/<h1\b/g) ?? []).length, 1, 'Exactly one main heading.');
assert.doesNotMatch(html, /TODO\(yoge\)|DEMO —/);
const css = html.match(/<link[^>]*href="([^"]+\.css)"/);
// Astro can inline a small stylesheet after shared review styles are split out.
if (css) {
  const asset = await fetch(new URL(css[1], url), { signal: AbortSignal.timeout(30_000) });
  assert.equal(asset.status, 200, 'Stylesheet must load.');
  assert.match(asset.headers.get('content-type') ?? '', /text\/css/);
} else {
  const inline = html.match(/<style(?:\s[^>]*)?>[\s\S]+?<\/style>/);
  assert.ok(inline, 'Page must contain linked or inline CSS.');
  assert.match(inline[0], /\.hello/, 'Inline CSS must include the hello layout.');
}
if (url.protocol === 'https:') {
  assert.doesNotMatch(html, /<script[\s>]/i, 'The deployed hello page needs no client JavaScript.');
}
const health = await fetch(new URL('/api/health', url));
assert.equal(health.status, 200);
assert.equal((await health.json()).db, 'ok');
const admin = await fetch(new URL('/admin', url), { redirect: 'manual' });
assert.equal(admin.status, 302);
assert.equal(new URL(admin.headers.get('location'), url).pathname, '/admin/login');
assert.match(admin.headers.get('cache-control') ?? '', /no-store/);
console.log(
  `PASS ${url.origin}: home, stylesheet, privacy headers, D1 health, and private admin redirect.`,
);
