import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const manifest = JSON.parse(readFileSync('.cache/resolved-routes.json', 'utf8'));
assert.equal(manifest.environment, 'production', 'Build production before checking exclusion.');
assert.ok(manifest.routes.length > 0, 'The route manifest must not be empty.');
assert.ok(manifest.routes.every((route) => !route.includes('styleguide')));
function checkDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) checkDirectory(path);
    else if (/\.(mjs|js|json|html|map)$/.test(entry.name)) {
      assert.doesNotMatch(readFileSync(path, 'utf8'), /\/styleguide|TODO\(yoge\)/, path);
    }
  }
}
checkDirectory('dist/server');
checkDirectory('dist/client');
const previewArticles = 'src/content/articles/preview';
if (existsSync(previewArticles)) {
  const sources = readdirSync(previewArticles, { recursive: true }).filter(
    (name) => typeof name === 'string' && name.endsWith('.mdx'),
  );
  for (const file of sources) {
    const slug = file.replaceAll('\\', '/').replace(/\.mdx$/, '');
    assert.equal(existsSync(join('dist/client/articles', slug, 'index.html')), false);
    assert.equal(existsSync(join('dist/client/og/articles', slug + '.png')), false);
    for (const feed of ['rss.xml', 'sitemap-0.xml'])
      assert.equal(
        readFileSync(join('dist/client', feed), 'utf8').includes('/articles/' + slug + '<'),
        false,
      );
  }
}
assert.match(readFileSync('dist/client/robots.txt', 'utf8'), /Disallow: \/admin/);
console.log(
  'PASS: production output excludes the preview-only Lab guide, its share card and feed entries.',
);
console.log('PASS: production routes and bundles exclude design review pages and draft markers.');
