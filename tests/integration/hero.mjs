import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { startPublicFixture } from './public-fixture.mjs';

const exporting = process.argv.includes('--export-poster');
const site = await startPublicFixture();
let browser;
try {
  const channel =
    process.platform === 'win32' && !existsSync(chromium.executablePath()) ? 'chrome' : undefined;
  browser = await chromium.launch({
    channel,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'no-preference',
  });
  // Instrument the test browser, including software WebGL on machines without a GPU.
  await ctx.addInitScript(
    ({ exporting }) => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 });
      Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 });
      window.heroDraws = 0;
      const draw = WebGL2RenderingContext.prototype.drawArrays;
      WebGL2RenderingContext.prototype.drawArrays = function (...args) {
        window.heroDraws++;
        return draw.apply(this, args);
      };
      if (exporting) {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, attrs) {
          return get.call(
            this,
            type,
            type === 'webgl2' ? { ...attrs, preserveDrawingBuffer: true } : attrs,
          );
        };
      }
    },
    { exporting },
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  const requests = new Set();
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.origin === site.origin && u.pathname.endsWith('.js')) requests.add(u.pathname);
  });
  await page.goto(site.origin);
  const host = page.locator('hero-paper');
  const live = page.locator('hero-paper[data-live] canvas');
  await host.scrollIntoViewIfNeeded();
  await live.waitFor({ timeout: 30000 });
  await page.waitForFunction(() => window.heroDraws > 2);
  if (exporting) {
    await host.evaluate((el) => (el.style.width = '640px'));
    await page.waitForFunction(() => document.querySelector('hero-paper canvas').width === 640);
    const url = await live.evaluate((canvas) => canvas.toDataURL('image/webp', 0.96));
    assert.match(url, /^data:image\/webp;base64,/);
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    assert.ok(bytes.length > 3000, 'Poster must contain the sculpture');
    await writeFile('public/images/hero-fold.webp', bytes);
    console.log(
      'Exported 640 × 640 transparent WebP from the running scene: ' + bytes.length + ' bytes.',
    );
  } else {
    await mkdir('test-results/hero', { recursive: true });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({ path: 'test-results/hero/desktop.png' });
    const lazy = [...requests].filter((p) => p.split('/').at(-1).startsWith('scene.'));
    assert.ok(lazy.length, 'Separate scene chunk');
    const all = [...requests];
    async function compressedBytes(paths) {
      let bytes = 0;
      for (const path of paths)
        bytes += gzipSync(await readFile(join('dist/client', decodeURIComponent(path)))).length;
      return bytes;
    }
    const fallback = await ctx.newPage();
    const initial = new Set();
    fallback.on('request', (r) => {
      const u = new URL(r.url());
      if (u.origin === site.origin && u.pathname.endsWith('.js')) initial.add(u.pathname);
    });
    await fallback.emulateMedia({ reducedMotion: 'reduce' });
    await fallback.goto(site.origin);
    await fallback.locator('hero-paper img').waitFor();
    const motionButton = fallback.getByRole('button', { name: 'Website motion', exact: true });
    await motionButton.waitFor();
    assert.equal((await motionButton.innerText()).trim().toLowerCase(), 'website motion');
    assert.equal(await fallback.locator('hero-paper canvas').count(), 0);
    assert.ok(
      await fallback
        .locator('hero-paper img')
        .evaluate((img) => img.complete && img.naturalWidth === 640),
    );
    assert.ok(lazy.every((p) => !initial.has(p)));
    const inline = await fallback
      .locator('script:not([src]):not([type="application/ld+json"])')
      .allTextContents();
    const baseBytes =
      (await compressedBytes([...initial])) +
      (inline.length ? gzipSync(inline.join('\n')).length : 0);
    const extraBytes = await compressedBytes(all.filter((p) => !initial.has(p)));
    assert.ok(baseBytes <= 60000, 'Initial JS: ' + baseBytes);
    assert.ok(extraBytes <= 300000, 'Lazy JS: ' + extraBytes);
    console.log(
      'PASS measured ' +
        baseBytes +
        ' bytes initial JS and ' +
        extraBytes +
        ' bytes lazy 3D JS (gzip).',
    );
    await fallback.close();
    await page.bringToFront();
    const gpu = await live.evaluateHandle((canvas) => canvas.getContext('webgl2'));
    await page.getByRole('button', { name: 'Website motion' }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const paused = await page.evaluate(() => window.heroDraws);
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.heroDraws), paused, 'Offscreen rendering pauses');
    await page.getByRole('button', { name: 'Website motion' }).click();
    await page.waitForFunction((gl) => gl.isContextLost(), gpu);
    await gpu.dispose();
    await page.reload();
    await host.scrollIntoViewIfNeeded();
    assert.equal(
      await page.getByRole('button', { name: 'Website motion' }).getAttribute('aria-pressed'),
      'false',
    );
    await page.getByRole('button', { name: 'Website motion' }).click();
    await host.scrollIntoViewIfNeeded();
    await live.waitFor();
    await live.evaluate((c) =>
      c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(),
    );
    await live.waitFor({ state: 'detached' });
    assert.equal(await page.locator('hero-paper img').evaluate((img) => img.naturalWidth), 640);
    for (let i = 0; i < 10; i++) {
      await page.goto(site.origin + '/about');
      assert.equal(await page.locator('hero-paper').count(), 0);
      await page.goto(site.origin);
      await host.scrollIntoViewIfNeeded();
      await live.waitFor();
      assert.equal(await page.locator('canvas').count(), 1);
    }
    const saved = await ctx.newPage();
    await saved.setExtraHTTPHeaders({ 'Save-Data': 'on' });
    const res = await saved.goto(site.origin);
    assert.equal(await saved.locator('hero-paper').getAttribute('data-save'), 'on');
    assert.match(res.headers()['cache-control'], /no-store/);
    await saved.close();
    const noGl = await ctx.newPage();
    await noGl.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === 'webgl2') {
          window.checkedWebGL = true;
          return null;
        }
        return get.call(this, type, ...args);
      };
    });
    await noGl.goto(site.origin);
    await noGl.locator('hero-paper').scrollIntoViewIfNeeded();
    await noGl.waitForFunction(() => window.checkedWebGL);
    assert.equal(await noGl.locator('hero-paper canvas').count(), 0);
    assert.equal(await noGl.locator('hero-paper img').evaluate((img) => img.naturalWidth), 640);
    await noGl.close();
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const plain = await noJs.newPage();
    await plain.goto(site.origin);
    assert.ok((await plain.locator('.hero-actions a').count()) === 2);
    assert.equal(await plain.locator('hero-paper img').evaluate((img) => img.naturalWidth), 640);
    await noJs.close();
    await page.setViewportSize({ width: 412, height: 823 });
    await page.goto(site.origin + '/about');
    await page.goto(site.origin);
    await host.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const initialFraction = await host.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return (innerHeight - rect.top) / rect.height;
    });
    assert.ok(
      initialFraction > 0 && initialFraction < 0.8,
      'Phone initially shows part of the fold',
    );
    assert.equal(await host.locator('canvas').count(), 0);
    const workerStarted = page.waitForEvent('worker');
    await host.scrollIntoViewIfNeeded();
    const worker = await workerStarted;
    await live.waitFor();
    const workerUrl = new URL(worker.url());
    assert.equal(workerUrl.origin, site.origin);
    assert.ok(workerUrl.pathname.includes('paper.worker'));
    const mobileBytes = await compressedBytes([workerUrl.pathname]);
    assert.ok(mobileBytes <= 300000, 'Phone worker JS: ' + mobileBytes);
    console.log('PASS measured ' + mobileBytes + ' bytes of mobile worker JS (gzip).');
    await page.screenshot({ path: 'test-results/hero/mobile.png' });
    const workerStopped = worker.waitForEvent('close');
    await page.getByRole('button', { name: 'Website motion' }).click();
    await workerStopped;
    assert.equal(await host.locator('canvas').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'PASS live software-WebGL rendering, offscreen pause, saved motion setting, reduced motion, data saving, context loss, ten return visits, and mobile rendering.',
    );
  }
} finally {
  await browser?.close();
  await site.close();
}
