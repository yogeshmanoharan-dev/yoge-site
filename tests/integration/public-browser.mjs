import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { pagePaths, startPublicFixture } from './public-fixture.mjs';
const resultDir = 'test-results/public-pages';
const site = await startPublicFixture();
let browser;
try {
  await mkdir(resultDir, { recursive: true });
  const channel =
    process.platform === 'win32' && !existsSync(chromium.executablePath()) ? 'chrome' : undefined;
  browser = await chromium.launch({ channel, args: ['--disable-webgl'] });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 850 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const findings = [];
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    for (const path of pagePaths) {
      await page.goto(site.origin + path);
      await page.evaluate(() => document.fonts.ready);
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze();
      for (const violation of result.violations)
        findings.push({
          path,
          width,
          rule: violation.id,
          nodes: violation.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
        });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Overflow ' + path + ' ' + width,
      );
      if (
        ['/', '/content', '/links', '/contact', '/articles/how-to-read-the-ai-lab'].includes(path)
      ) {
        const name = path === '/' ? 'home' : path.split('/').pop();
        await page.screenshot({
          path: join(resultDir, name + '-' + width + '.png'),
          fullPage: true,
        });
      }
    }
  }
  await writeFile(
    join(resultDir, 'axe.json'),
    JSON.stringify({ pages: pagePaths.length, widths: [375, 1280], findings }, null, 2),
  );
  assert.deepEqual(
    findings.map((f) => [f.path, f.width, f.rule, f.nodes.map((n) => n.target)]),
    [],
    'See ' + join(resultDir, 'axe.json'),
  );
  console.log(
    'PASS axe found zero violations on ' + pagePaths.length + ' routes at 375 and 1280 px.',
  );
  const paths = ['/', '/about', '/content', '/links'];
  for (const width of [320, 768, 1920]) {
    await page.setViewportSize({ width, height: 850 });
    for (const path of paths) {
      await page.goto(site.origin + path);
      await page.evaluate(() => document.fonts.ready);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Overflow ' + path + ' ' + width,
      );
      if (width !== 320)
        await page.screenshot({
          path: join(resultDir, (path === '/' ? 'home' : path.slice(1)) + '-' + width + '.png'),
          fullPage: true,
        });
    }
  }
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(site.origin);
  const toggle = page.locator('.mobile-nav summary');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('html.nav-open');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator(':focus').getAttribute('href'), '/links');
  await page.keyboard.press('Tab');
  assert.ok(await toggle.evaluate((el) => el === document.activeElement));
  await page.keyboard.press('Escape');
  await page.waitForSelector('.mobile-nav:not([open])');
  assert.ok(await toggle.evaluate((el) => el === document.activeElement));
  const noJs = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 375, height: 800 },
  });
  const plain = await noJs.newPage();
  plain.setDefaultTimeout(8000);
  for (const path of pagePaths) {
    await plain.goto(site.origin + path);
    assert.ok(await plain.getByRole('heading', { level: 1 }).isVisible(), path);
  }
  await plain.goto(site.origin);
  await plain.locator('.mobile-nav summary').click();
  await plain
    .getByRole('navigation', { name: 'Mobile navigation' })
    .getByRole('link', { name: 'Content', exact: true })
    .click();
  await plain.getByLabel('Type', { exact: true }).selectOption('video');
  await plain.getByRole('button', { name: 'Apply filters' }).click();
  await plain.getByRole('heading', { name: 'Local video fixture' }).waitFor();
  await plain.goto(site.origin + '/contact');
  assert.ok(
    (await plain.locator('noscript a').count()) ||
      (await plain.getByText(/Cloudflare needs JavaScript/).isVisible()),
  );
  await plain.goto(site.origin + '/about');
  await plain.getByLabel('Email address', { exact: true }).fill('reader@example.org');
  await plain.getByRole('button', { name: /Continue/ }).click();
  assert.equal(
    await plain.getByRole('main').getByLabel('Email address').inputValue(),
    'reader@example.org',
  );
  // Exercise the form UI with an isolated provider response and Cloudflare's documented test key.
  await page.route(
    'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
    (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: `window.turnstile={render(host,options){
      if(location.hostname!=='localhost'||options.sitekey!=='1x00000000000000000000AA')throw Error('Expected local test settings.');
      const input=document.createElement('input');input.type='hidden';input.name='cf-turnstile-response';input.value='local-widget-response';host.appendChild(input);options.callback();return 'local-widget';}};`,
      }),
  );
  await page.goto(site.origin + '/contact');
  const contactForm = page.getByRole('main');
  await contactForm.getByLabel('Name', { exact: true }).fill('Local reader');
  await contactForm.getByLabel('Email address', { exact: true }).fill('browser@example.org');
  await contactForm.getByLabel('Subject', { exact: true }).fill('Public form test');
  await contactForm.getByLabel(/^Message/).fill('Local browser submission for the public form.');
  await page.getByText('Verification complete.', { exact: true }).waitFor();
  await contactForm.getByRole('button', { name: /Send message/ }).click();
  await page.getByRole('heading', { name: 'Message received.' }).waitFor();
  await page.reload();
  assert.equal(await site.db.prepare('SELECT count(*) AS n FROM messages').first('n'), 1);
  console.log(
    'PASS the browser submits a verified local contact form and refreshing the receipt does not repeat the message.',
  );
  assert.deepEqual(errors, []);
  console.log(
    'PASS keyboard menu trap, Escape, 320–1920 px layouts, JavaScript-off reading, filters, newsletter handoff and contact alternative; zero browser page errors.',
  );
} finally {
  await browser?.close();
  await site.close();
}
