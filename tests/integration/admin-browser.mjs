import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createSession, getAdminConfig, sessionCookie } from '../../src/lib/admin/auth.ts';
import { seedSql } from '../../src/db/seed.ts';
import { createWorker, migrateTestDatabase } from './worker-runtime.mjs';

const directory = 'test-results/admin-browser';
const bindings = {
  ADMIN_GITHUB_USER_IDS: '42',
  SESSION_SECRET: 'browser-test-fixture-only-32-bytes-long',
  GITHUB_CLIENT_ID: 'browser-test-client',
  GITHUB_CLIENT_SECRET: 'browser-test-fixture',
};
const runtime = await createWorker(
  bindings,
  () => new Response('Local test has no upstream services.', { status: 503 }),
);
let browser;
try {
  const origin = new URL(await runtime.ready);
  origin.hostname = 'localhost';
  const db = await runtime.getD1Database('DB');
  await migrateTestDatabase(db);
  await db.batch(
    seedSql('preview')
      .trimEnd()
      .split(/;\n(?=INSERT)/)
      .map((s) => db.prepare(s)),
  );
  await mkdir(directory, { recursive: true });
  // A fresh, headless browser profile never inherits account cookies from the workstation.
  const channel =
    process.platform === 'win32' && !existsSync(chromium.executablePath()) ? 'chrome' : undefined;
  browser = await chromium.launch({ channel });
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 1280, height: 840 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  await page.goto(new URL('/admin', origin).href);
  assert.equal(new URL(page.url()).pathname, '/admin/login');
  assert.ok(await page.getByRole('link', { name: 'Sign in with GitHub' }).isVisible());
  await page.screenshot({ path: join(directory, 'login-1280.png') });
  console.log('PASS anonymous browser reaches the GitHub sign-in screen.');

  // Only this disposable D1 instance contains the fixture session. Use the real
  // session creator and cookie rules; the integration suite also tests the callback.
  const config = getAdminConfig({
    ...bindings,
    APP_ENV: 'local',
    PUBLIC_SITE_URL: origin.origin,
    DB: db,
  });
  assert.ok(config);
  const session = await createSession(config, '42', 'Browser QA');
  assert.ok(session);
  await context.addCookies([
    {
      name: sessionCookie,
      value: session.token,
      domain: 'localhost',
      path: '/',
      secure: true,
      httpOnly: true,
      sameSite: 'Lax',
      expires: Math.floor(session.expires.getTime() / 1000),
    },
  ]);
  await page.goto(new URL('/admin', origin).href);
  assert.ok(await page.getByRole('heading', { name: 'Overview', level: 1 }).isVisible());
  for (const width of [375, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 840 });
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'Dashboard overflow at ' + width,
    );
    await page.screenshot({ path: join(directory, 'overview-' + width + '.png'), fullPage: true });
  }
  await page.setViewportSize({ width: 375, height: 840 });
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('href'), '#main-content');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'main-content');
  console.log(
    'PASS dashboard renders at 375, 768, 1280 and 1920 px and keyboard skip navigation works.',
  );
  await page.getByRole('link', { name: 'Edit social links', exact: true }).click();
  await page.getByRole('link', { name: 'Add social link', exact: true }).click();
  await page.getByRole('combobox', { name: /^Platform\b/ }).selectOption('instagram');
  await page.getByLabel('Display name').fill('Test profile');
  await page.getByLabel('Profile URL').fill('https://www.instagram.com/test-fixture/');
  const [created] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'POST'),
    page.getByRole('button', { name: 'Create social link' }).click(),
  ]);
  if (created.status() !== 303) {
    const feedback = await page.locator('body').innerText();
    assert.fail(
      'Create social link returned HTTP ' + created.status() + ': ' + feedback.slice(0, 1800),
    );
  }
  await page.getByRole('heading', { level: 1, name: 'Edit social link' }).waitFor();
  const stored = await db
    .prepare("SELECT id,is_published FROM social_links WHERE platform='instagram'")
    .first();
  assert.equal(stored?.is_published, 0);
  await page.getByLabel('Display name').fill('Updated draft');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('status').filter({ hasText: 'Changes saved' }).waitFor();
  assert.equal(
    await db.prepare('SELECT label FROM social_links WHERE id=?').bind(stored.id).first('label'),
    'Updated draft',
  );
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'Editor overflow at ' + width,
    );
    await page.screenshot({
      path: join(directory, 'edit-social-' + width + '.png'),
      fullPage: true,
    });
  }
  await page.getByRole('link', { name: 'Delete social link', exact: true }).click();
  await page.getByRole('button', { name: 'Delete social link', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Social links' }).waitFor();
  assert.equal(
    await db.prepare('SELECT id FROM social_links WHERE id=?').bind(stored.id).first(),
    null,
  );
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.goto(new URL('/admin/social-links', origin).href);
  assert.equal(new URL(page.url()).pathname, '/admin/login');
  assert.equal(await db.prepare('SELECT count(*) AS n FROM admin_sessions').first('n'), 0);
  console.log(
    'PASS native social create, edit, confirmed deletion and sign-out with JavaScript disabled.',
  );
  console.log('Screenshots: ' + directory);
} finally {
  await browser?.close();
  await runtime.dispose();
}
