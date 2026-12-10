import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { createWorker, migrateTestDatabase, origin } from './worker-runtime.mjs';

// All outbound traffic uses this GitHub test double; the Worker, HTTP routes,
// cookies, migrations, and database are the same components used by the site.
const bindings = {
  ADMIN_GITHUB_USER_IDS: '42',
  SESSION_SECRET: 'synthetic-integration-secret-for-local-auth',
  GITHUB_CLIENT_ID: 'local-test-client',
  GITHUB_CLIENT_SECRET: 'local-test-secret',
};
let authorizingId = 42;
let proofChallenge = '';
const githubRequests = [];
const runtime = await createWorker(bindings, async (request) => {
  githubRequests.push(new URL(request.url).pathname);
  if (request.url === 'https://github.com/login/oauth/access_token') {
    assert.equal(request.method, 'POST');
    const body = await request.formData();
    assert.equal(body.get('client_id'), bindings.GITHUB_CLIENT_ID);
    assert.equal(body.get('client_secret'), bindings.GITHUB_CLIENT_SECRET);
    assert.equal(body.get('redirect_uri'), origin + '/admin/callback');
    assert.equal(body.get('code'), 'local-auth-code');
    assert.equal(
      createHash('sha256').update(body.get('code_verifier')).digest('base64url'),
      proofChallenge,
    );
    return Response.json({ access_token: 'local-use-only', token_type: 'bearer' });
  }
  assert.equal(request.url, 'https://api.github.com/user');
  assert.equal(request.headers.get('Authorization'), 'Bearer local-use-only');
  return Response.json({ id: authorizingId });
});
const get = (path, cookie = '') =>
  runtime.dispatchFetch(origin + path, {
    redirect: 'manual',
    headers: cookie ? { Cookie: cookie } : {},
  });
const post = (path, data, cookie = '', requestOrigin = origin) =>
  runtime.dispatchFetch(origin + path, {
    redirect: 'manual',
    method: 'POST',
    headers: { Origin: requestOrigin, ...(cookie ? { Cookie: cookie } : {}) },
    body: new URLSearchParams(data),
  });
async function expectStatus(response, expected, path) {
  if (response.status !== expected) {
    const body = (await response.text())
      .replace(/<style[^>]*>[\s\S]*?<\/style>/g, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    assert.fail(`${path}: expected ${expected}, received ${response.status}. ${body.slice(-1200)}`);
  }
  return response;
}
function cookiePair(response, name) {
  const line = response.headers.getSetCookie().find((entry) => entry.startsWith(name + '='));
  assert.ok(line, 'Expected ' + name + ' cookie');
  for (const attr of [/; Secure/i, /; HttpOnly/i, /; SameSite=Lax/i, /; Path=\//i])
    assert.match(line, attr);
  return line.split(';')[0];
}
async function login(id) {
  authorizingId = id;
  const start = await expectStatus(await get('/admin/start'), 302, '/admin/start');
  const location = new URL(start.headers.get('Location'));
  assert.equal(location.origin + location.pathname, 'https://github.com/login/oauth/authorize');
  assert.equal(location.searchParams.get('redirect_uri'), origin + '/admin/callback');
  assert.equal(location.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(location.searchParams.has('scope'), false);
  proofChallenge = location.searchParams.get('code_challenge');
  const cookie = cookiePair(start, '__Host-yoge_oauth');
  const query = new URLSearchParams({
    code: 'local-auth-code',
    state: location.searchParams.get('state'),
  });
  return get('/admin/callback?' + query, cookie);
}

try {
  await runtime.ready;
  const db = await runtime.getD1Database('DB');
  await migrateTestDatabase(db);
  const messageId = randomUUID();
  const subscriberId = randomUUID();
  const resourceId = randomUUID();
  await db.batch([
    db
      .prepare(
        "INSERT INTO messages(id,name,email,subject,body) VALUES(?,'Local contact','sender@example.invalid','Local inbox check','Private local fixture')",
      )
      .bind(messageId),
    db
      .prepare(
        "INSERT INTO subscribers(id,email,status,consent_text,source) VALUES(?,'pending@example.invalid','pending','Test consent','/newsletter')",
      )
      .bind(subscriberId),
    db
      .prepare(
        "INSERT INTO subscribers(id,email,status,consent_text,source) VALUES(?,'confirmed@example.invalid','subscribed','Test consent','/newsletter')",
      )
      .bind(randomUUID()),
    // An older resource row may remain after its asset is removed from a later deployment.
    db
      .prepare(
        "INSERT INTO resources(id,slug,title,description,format,version,file_path,file_size_bytes) VALUES(?,'local-check','Local resource','Fixture','PDF','1','/resources/local-check.pdf',17)",
      )
      .bind(resourceId),
  ]);
  assert.match(await (await get('/admin/login')).text(), /Sign in with GitHub/);
  await expectStatus(await get('/admin/callback'), 400, 'callback without transaction');
  const other = await login(421);
  assert.deepEqual(
    githubRequests,
    ['/login/oauth/access_token', '/user'],
    'expected GitHub code exchange and identity lookup',
  );
  await expectStatus(other, 403, 'non-owner callback');
  assert.equal(await db.prepare('SELECT count(*) FROM admin_sessions').first('count(*)'), 0);
  for (const name of ['content', 'audience'])
    await expectStatus(
      await post('/_actions/admin.' + name, {}),
      401,
      'anonymous ' + name + ' action',
    );
  const auth = await expectStatus(await login(42), 303, 'owner callback');
  assert.equal(new URL(auth.headers.get('Location'), origin).pathname, '/admin');
  const session = cookiePair(auth, '__Host-yoge_session');
  const save = async (path, values, expected = 303) =>
    expectStatus(await post(path, values, session), expected, path);
  const html = async (path) => (await expectStatus(await get(path, session), 200, path)).text();
  assert.equal(await db.prepare('SELECT count(*) FROM admin_sessions').first('count(*)'), 1);
  console.log(
    'PASS real admin callback checks state and PKCE, rejects a different numeric ID and grants the allowlisted account a secure session.',
  );

  async function create(section, values) {
    const result = await save('/admin/' + section + '/new', { intent: 'save', ...values });
    const path = new URL(result.headers.get('Location'), origin).pathname;
    assert.ok(path.startsWith('/admin/' + section + '/'));
    const id = path.split('/').at(-1);
    assert.match(id, /^[\da-f]{8}-[\da-f-]{27}$/i);
    return id;
  }
  const social = {
    platform: 'website',
    label: 'Local site',
    url: 'https://example.org/local',
    is_published: 'on',
    show_on_links_page: 'on',
  };
  const socialId = await create('social-links', social);
  const otherSocial = await create('social-links', {
    platform: 'other',
    label: 'Another local site',
    url: 'https://example.org/second',
  });
  await save('/admin/social-links/' + socialId, {
    intent: 'save',
    ...social,
    label: 'Updated local site',
  });
  assert.equal(
    await db.prepare('SELECT label FROM social_links WHERE id=?').bind(socialId).first('label'),
    'Updated local site',
  );
  const outbound = await expectStatus(await get('/r/social/website'), 302, 'published redirect');
  assert.equal(outbound.headers.get('Location'), social.url);
  await save('/admin/social-links', { intent: 'move', id: otherSocial, direction: 'up' });
  const order = async () =>
    (await db.prepare('SELECT id FROM social_links ORDER BY sort_order,id').all()).results.map(
      (row) => row.id,
    );
  assert.deepEqual(await order(), [otherSocial, socialId]);
  await save('/admin/social-links', {
    intent: 'reorder',
    order: JSON.stringify([socialId, otherSocial]),
  });
  assert.deepEqual(await order(), [socialId, otherSocial]);
  const invalidProfile = await save(
    '/admin/social-links/new',
    {
      intent: 'save',
      platform: 'github',
      label: 'Wrong host',
      url: 'https://example.org/local',
      is_published: 'on',
    },
    422,
  );
  assert.match(await invalidProfile.text(), /aria-invalid="true"/);
  console.log(
    'PASS social profiles round-trip through native forms, honour platform URL rules, and support both ordering controls.',
  );

  const projectId = await create('projects', {
    title: 'Local project',
    tagline: 'Integration fixture',
    summary: 'Test-only description.',
    status: 'researching',
    stack: 'one, two',
    is_published: 'on',
  });
  const updates = 'projects/' + projectId + '/updates';
  const updateId = await create(updates, {
    title: 'Local update',
    body_md: '## Local heading\n\nMarkdown body.',
  });
  const itemId = await create('content', {
    title: 'Local item',
    platform: 'Website',
    type: 'post',
    url: 'https://example.org/post',
    is_featured: 'on',
  });
  const nowId = await create('now', { month: '2026-11', body_md: 'Local monthly note.' });
  const preview = await save(
    '/admin/now/' + nowId,
    { intent: 'preview', month: '2026-11', body_md: '## Preview heading\n\nOnly in the preview.' },
    200,
  );
  assert.match(await preview.text(), /Preview heading/);
  assert.equal(
    await db.prepare('SELECT body_md FROM now_entries WHERE id=?').bind(nowId).first('body_md'),
    'Local monthly note.',
  );
  const review = {
    quote: 'Local review fixture',
    author_name: 'Test author',
    source_platform: 'other',
    source_url: 'https://example.org/review',
  };
  await save('/admin/kind-words/new', { intent: 'save', ...review, is_published: 'on' }, 422);
  const testimonyId = await create('kind-words', {
    ...review,
    is_published: 'on',
    permission_confirmed: 'on',
  });
  await save(
    '/admin/resources/new',
    {
      intent: 'save',
      title: 'Missing file',
      description: 'Test',
      format: 'PDF',
      version: '1',
      file_path: '/resources/not-deployed-test-fixture.pdf',
    },
    422,
  );
  console.log(
    'PASS projects, updates, content, monthly entries and consented reviews save. Markdown previews leave the stored entry intact; missing resource files are rejected.',
  );

  const recordIds = {
    'social-links': socialId,
    projects: projectId,
    content: itemId,
    resources: resourceId,
    now: nowId,
    'kind-words': testimonyId,
    [updates]: updateId,
  };
  const paths = [];
  const files = (await readdir('src/pages/admin', { recursive: true }))
    .filter((f) => /\.(astro|ts)$/.test(f))
    .map((f) => f.replaceAll('\\', '/'));
  for (const file of files) {
    if (['start.ts', 'callback.ts', 'login.astro', 'logout.ts'].includes(file)) continue;
    if (file === '[...editor].astro') {
      paths.push('/admin/settings');
      for (const [section, id] of Object.entries(recordIds)) {
        const base = '/admin/' + section;
        paths.push(base, base + '/new', base + '/' + id, base + '/' + id + '/delete');
      }
    } else {
      const route =
        '/admin/' +
        file
          .replace(/\.(astro|ts)$/, '')
          .replace(/(?:^|\/)index$/, '')
          .replace('[id]', messageId);
      assert.doesNotMatch(route, /\[|\]/, 'Add fixtures for the new admin route ' + file);
      paths.push(route.replace(/\/$/, ''));
    }
  }
  assert.ok(paths.length >= 35);
  for (const path of paths) {
    const denied = await expectStatus(await get(path), 302, 'anonymous ' + path);
    assert.equal(new URL(denied.headers.get('Location'), origin).pathname, '/admin/login');
    const allowed = await expectStatus(await get(path, session), 200, 'owner ' + path);
    assert.equal(allowed.headers.get('Cache-Control'), 'no-store');
    if (path.endsWith('.csv')) assert.match(allowed.headers.get('Content-Type'), /text\/csv/);
    else assert.match(await allowed.text(), /<h1\b/);
  }
  await expectStatus(await post('/admin/logout', {}), 401, 'anonymous logout');
  console.log(
    'PASS all ' +
      paths.length +
      ' dashboard, list, edit, delete, and CSV views require a session and open for the owner.',
  );

  const settings = {
    intent: 'save',
    hero_headline: 'AI, tested and explained.',
    hero_eyebrow: 'YOGE',
    hero_subline: 'Homepage integration marker.',
    about_short: 'Local about note.',
    primary_cta: 'Explore my work',
    secondary_cta: 'Say hello',
    seo_title: 'Local test',
    seo_description: 'Local description.',
  };
  assert.doesNotMatch(await (await get('/about')).text(), /Local about note\./);
  await save('/admin/settings', settings);
  assert.match(await (await get('/about')).text(), /Local about note\./);
  assert.match(await (await get('/')).text(), /Homepage integration marker\./);
  assert.match(await html('/admin/settings'), /Homepage integration marker\./);
  const message = '/admin/messages/' + messageId;
  assert.match(await html(message), /Reply via email/);
  for (const status of ['read', 'archived']) {
    await save(message, { operation: status });
    assert.equal(
      await db.prepare('SELECT status FROM messages WHERE id=?').bind(messageId).first('status'),
      status,
    );
  }
  await save(message, { operation: 'delete', confirm: 'yes' });
  assert.equal(
    await db.prepare('SELECT id FROM messages WHERE id=?').bind(messageId).first(),
    null,
  );
  const filtered = await html('/admin/subscribers?status=pending');
  assert.match(filtered, /pending@example.invalid/);
  assert.doesNotMatch(filtered, /confirmed@example.invalid/);
  const csv = await html('/admin/subscribers/export.csv?status=subscribed');
  assert.match(csv, /confirmed@example.invalid/);
  assert.doesNotMatch(csv, /pending@example.invalid/);
  await save('/admin/subscribers', { id: subscriberId, confirm: 'yes' });
  assert.equal(
    await db.prepare('SELECT id FROM subscribers WHERE id=?').bind(subscriberId).first(),
    null,
  );
  const archive = await html('/admin/audit');
  assert.match(archive, /social_links/);
  console.log(
    'PASS saved settings refresh the public homepage and About page; inbox transitions, confirmed deletion, subscriber filtering, CSV export and audit history work.',
  );

  for (const [section, id] of Object.entries(recordIds).reverse())
    await save('/admin/' + section + '/' + id + '/delete', { intent: 'delete', confirm: 'yes' });
  const projectHistory = await db
    .prepare('SELECT actor,action FROM audit_log WHERE entity=? AND entity_id=? ORDER BY id')
    .bind('projects', projectId)
    .all();
  assert.deepEqual(projectHistory.results, [
    { actor: '42', action: 'create' },
    { actor: '42', action: 'delete' },
  ]);
  assert.equal(await db.prepare('SELECT count(*) FROM project_updates').first('count(*)'), 0);
  assert.equal(await db.prepare('SELECT count(*) FROM projects').first('count(*)'), 0);
  await expectStatus(
    await post('/admin/logout', {}, session, 'https://other.example'),
    403,
    'foreign-origin sign-out',
  );
  await save('/admin/logout', {});
  await expectStatus(await get('/admin', session), 302, 'revoked session');
  assert.equal(await db.prepare('SELECT count(*) FROM admin_sessions').first('count(*)'), 0);
  console.log('PASS content deletion writes audit history and sign-out revokes the session.');
} finally {
  await runtime.dispose();
}
