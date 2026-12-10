import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import config from '../../.lighthouserc.json' with { type: 'json' };
import { startPublicFixture, pagePaths } from './public-fixture.mjs';
const cli = join(
  dirname(createRequire(import.meta.url).resolve('@lhci/cli/package.json')),
  'src/cli.js',
);
const site = await startPublicFixture();
const chrome = process.env.CHROME_PATH || chromium.executablePath();
function lhci(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], {
      stdio: 'inherit',
      env: { ...process.env, ...(existsSync(chrome) ? { CHROME_PATH: chrome } : {}) },
    });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(Error('Lighthouse CI exited ' + code)),
    );
  });
}
try {
  const urls = pagePaths.filter((path) => !['/404', '/500'].includes(path));
  await lhci(['collect', ...urls.map((path) => '--url=' + site.origin + path)]);
  const files = (await readdir('.lighthouseci')).filter((f) => /^lhr-.*\.json$/.test(f));
  const scores = [];
  for (const file of files) {
    const report = JSON.parse(await readFile(join('.lighthouseci', file), 'utf8'));
    if (new URL(report.requestedUrl).origin !== site.origin) continue;
    scores.push({
      path: new URL(report.requestedUrl).pathname,
      performance: Math.round(report.categories.performance.score * 100),
      accessibility: Math.round(report.categories.accessibility.score * 100),
      bestPractices: Math.round(report.categories['best-practices'].score * 100),
      seo: Math.round(report.categories.seo.score * 100),
      lcpMs: Math.round(report.audits['largest-contentful-paint'].numericValue),
      blockingMs: Math.round(report.audits['total-blocking-time'].numericValue),
      fcpMs: Math.round(report.audits['first-contentful-paint'].numericValue),
      cls: report.audits['cumulative-layout-shift'].numericValue,
    });
  }
  const summary = urls.map((path) => {
    const runs = scores
      .filter((s) => s.path === path)
      .sort((a, b) => a.performance - b.performance);
    if (runs.length !== config.ci.collect.numberOfRuns)
      throw Error(
        'Expected ' +
          config.ci.collect.numberOfRuns +
          ' Lighthouse runs for ' +
          path +
          ', got ' +
          runs.length,
      );
    const median = runs[Math.floor(runs.length / 2)];
    return {
      path,
      min: runs[0].performance,
      median: median.performance,
      max: runs.at(-1).performance,
      lcpMs: median.lcpMs,
      blockingMs: median.blockingMs,
    };
  });
  console.table(summary);
  await mkdir('test-results/public-pages', { recursive: true });
  await writeFile('test-results/public-pages/lighthouse.json', JSON.stringify(scores, null, 2));
  await lhci(['assert']);
} finally {
  await site.close();
}
