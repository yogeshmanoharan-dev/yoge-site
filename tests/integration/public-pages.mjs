import assert from 'node:assert/strict';
import { startPublicFixture, pagePaths } from './public-fixture.mjs';
const site = await startPublicFixture();
const get = (path, init) => fetch(new URL(path, site.origin), { redirect: 'manual', ...init });
try {
  for (const path of pagePaths) {
    const res = await get(path);
    assert.equal(res.status, Number(path.slice(1)) || 200, path);
    const html = await res.text();
    assert.equal((html.match(/<h1\b/g) || []).length, 1, path + ' has one heading');
    assert.match(html, /<link rel="canonical"/, path);
    assert.match(html, /property="og:image"/, path);
    assert.match(html, /application\/ld\+json/, path);
    assert.doesNotMatch(html, /Unpublished test title|TODO\(yoge\)/, path);
  }
  console.log(
    'PASS all ' + pagePaths.length + ' HTML routes, headings, canonical URLs and share metadata.',
  );
  const html = async (path) => (await get(path)).text();
  assert.match(await html('/about'), /About copy from the local database/);
  assert.match(await html('/contact'), /href="\/r\/social\/github">GitHub<\/a>/);
  assert.match(await html('/resources/test-guide'), /14 B/);
  assert.match(await html('/'), /Local project fixture/);
  assert.match(await html('/links'), /Local video fixture/);
  assert.match(await html('/lab/test-project'), /First test update/);
  assert.match(await html('/now'), /<strong>note<\/strong>/);
  assert.match(await html('/content?type=video&platform=YouTube'), /Local video fixture/);
  assert.doesNotMatch(await html('/content?type=article'), /Local video fixture/);
  assert.match(await html('/content?type=article'), /How to read the AI Lab/);
  assert.match(await html('/lab?status=live'), /No projects with this status/);
  for (const path of [
    '/lab/draft-project',
    '/resources/not-published',
    '/missing-page',
    '/fragments/content',
  ])
    assert.equal((await get(path)).status, 404, path);
  assert.equal((await get('/content?type=unknown')).status, 400);
  const file = await get('/r/resource/test-guide', { method: 'HEAD' });
  assert.equal(file.status, 302);
  assert.equal(await html(file.headers.get('location')), 'Test resource.');
  const sitemap = await html('/sitemap-content.xml');
  assert.match(sitemap, /test-project/);
  assert.match(sitemap, /test-guide/);
  assert.doesNotMatch(sitemap, /draft-project/);
  assert.match(await html('/rss.xml'), /<item><title>How to read the AI Lab/);
  const staticMap = await html('/sitemap-0.xml');
  assert.doesNotMatch(staticMap, /\/admin|\/styleguide|\/forms\/|\/fragments\//);
  const locations = Array.from(staticMap.matchAll(/<loc>(.*?)<\/loc>/g), (m) =>
    new URL(m[1]).pathname.replace(/\/$/, ''),
  );
  assert.equal(new Set(locations).size, locations.length, 'Unique canonical sitemap paths');
  assert.match(await html('/sitemap-index.xml'), /sitemap-content.xml/);
  assert.equal(
    (await get('/og/articles/how-to-read-the-ai-lab.png')).headers.get('content-type'),
    'image/png',
  );
  console.log(
    'PASS published D1 screens, server-side filters, draft exclusion, download, RSS, sitemap, and social card.',
  );
  const post = (path, fields) =>
    get(path, {
      method: 'POST',
      headers: { Origin: site.origin },
      body: new URLSearchParams(fields),
    });
  const incomplete = await post('/forms/contact', {
    name: 'Fixture',
    email: 'reader@example.org',
    subject: 'Contact',
    body: 'Example body for local test.',
  });
  assert.equal(incomplete.status, 400);
  assert.match(await incomplete.text(), /Complete the verification/);
  const contact = await post('/forms/contact', {
    name: 'Fixture',
    email: 'reader@example.org',
    subject: 'Contact',
    body: 'Example body for local test.',
    'cf-turnstile-response': 'local-widget-response',
  });
  assert.equal(contact.status, 303);
  assert.match(await html(contact.headers.get('location')), /Your message has been received/);
  assert.equal(await site.db.prepare('SELECT count(*) AS n FROM messages').first('n'), 1);
  const first = await post('/forms/newsletter', {
    step: 'details',
    source: '/',
    email: 'reader@example.org',
  });
  assert.equal(first.status, 200);
  assert.match(await first.text(), /reader@example.org/);
  const sub = await post('/forms/newsletter', {
    email: 'reader@example.org',
    source: '/',
    consent: 'on',
    'cf-turnstile-response': 'local-widget-response',
  });
  assert.equal(sub.status, 303);
  assert.match(await html(sub.headers.get('location')), /newsletter launches/);
  assert.equal(await site.db.prepare('SELECT status FROM subscribers').first('status'), 'pending');
  console.log(
    'PASS accessible form errors, contact storage, newsletter consent and pending signup against local D1.',
  );
} finally {
  await site.close();
}
