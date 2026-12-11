import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { startPublicFixture } from './public-fixture.mjs';

const fixture = process.argv[2] ? undefined : await startPublicFixture();
const origin = fixture?.origin ?? new URL(process.argv[2]).origin;
const artifacts = 'test-results/portraits/' + (fixture ? 'local' : 'preview');
let browser;
try {
  await mkdir(artifacts, { recursive: true });
  const channel =
    process.platform === 'win32' && !existsSync(chromium.executablePath()) ? 'chrome' : undefined;
  browser = await chromium.launch({ channel });
  for (const width of [1280, 390]) {
    const context = await browser.newContext({
      reducedMotion: 'no-preference',
      viewport: { width, height: width === 390 ? 844 : 900 },
    });
    const page = await context.newPage();
    const assets = new Set();
    const errors = [];
    page.on('request', (request) => assets.add(request.url()));
    page.on('pageerror', (error) => errors.push(error.message));
    const response = await page.goto(origin);
    assert.equal(response.status(), 200);
    assert.equal(await page.locator('hero-paper, .hero-portrait canvas').count(), 0);
    const hero = page.locator('.hero-portrait img');
    await hero.evaluate((img) => img.decode());
    assert.match(await hero.evaluate((img) => img.currentSrc), /yoge-monochrome-/);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: artifacts + '/hero-' + width + '.png' });
    const about = page.locator('#about');
    const studio = about.locator('figure img');
    await studio.scrollIntoViewIfNeeded();
    await studio.evaluate((img) => img.decode());
    assert.match(
      await studio.evaluate((img) => img.currentSrc),
      /\/yoge-studio-(480|800|1120)\.webp$/,
    );
    assert.equal(await studio.evaluate((img) => img.naturalWidth === img.naturalHeight), true);
    const heading = await about.getByRole('heading').boundingBox();
    const photo = await studio.boundingBox();
    if (width === 390) assert.ok(heading.y + heading.height <= photo.y);
    else assert.ok(heading.x + heading.width <= photo.x);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await about.screenshot({ path: artifacts + '/about-' + width + '.png' });
    assert.ok(![...assets].some((url) => /hero-fold|paper\.worker|\/_astro\/scene\./.test(url)));
    assert.equal(page.workers().length, 0);
    const scripts = [...assets].filter(
      (url) => url.startsWith(origin + '/') && new URL(url).pathname.endsWith('.js'),
    );
    const inline = await page
      .locator('script:not([src]):not([type="application/ld+json"])')
      .allTextContents();
    let bytes = gzipSync(inline.join('\n')).length;
    for (const script of scripts)
      bytes += gzipSync(await (await context.request.get(script)).body()).length;
    assert.ok(bytes < 60000, 'Homepage scripts exceed 60 KB compressed');
    const motion = page.getByRole('button', { name: 'Website motion' });
    await motion.click();
    await page.reload();
    assert.equal(await motion.getAttribute('aria-pressed'), 'false');
    await motion.click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('html[data-motion-off]').waitFor({ state: 'attached' });
    assert.ok(await motion.isDisabled());
    assert.deepEqual(errors, []);
    console.log(
      'PASS ' +
        width +
        ' px: clean hero, working portrait, no 3D requests, saved motion choice, ' +
        bytes +
        ' bytes of compressed JS.',
    );
    await context.close();
  }
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const page = await plain.newPage();
  await page.goto(origin);
  const studio = page.locator('#about figure img');
  await studio.scrollIntoViewIfNeeded();
  await studio.evaluate((img) => img.decode());
  assert.match(await studio.evaluate((img) => img.currentSrc), /yoge-studio-/);
  assert.equal(await page.locator('.hero-actions a').count(), 2);
  assert.equal(await page.locator('hero-paper, .hero-portrait canvas').count(), 0);
  console.log(
    'PASS both hero links and the working portrait are available with JavaScript disabled.',
  );
} finally {
  await browser?.close();
  await fixture?.close();
}
