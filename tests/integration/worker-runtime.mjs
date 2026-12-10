import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
// Run the simulator that ships with the repository's pinned Wrangler.
const { Miniflare, convertV4MiniflareOptions } = createRequire(require.resolve('wrangler'))(
  'miniflare',
);
export const origin = 'http://localhost:4321';

export async function createWorker(bindings, outboundService, assetDirectory) {
  const serverRoot = resolve('dist/server');
  const config = JSON.parse(await readFile(join(serverRoot, 'wrangler.json'), 'utf8'));
  assert.equal(config.vars.APP_ENV, 'local', 'Run npm run build before local integration tests.');
  const paths = [
    config.main,
    ...(await readdir(serverRoot, { recursive: true })).filter(
      (file) => file.endsWith('.mjs') && file !== config.main,
    ),
  ];
  return new Miniflare(
    convertV4MiniflareOptions({
      modulesRoot: serverRoot,
      modules: paths.map((file) => ({ type: 'ESModule', path: join(serverRoot, file) })),
      compatibilityDate: config.compatibility_date,
      compatibilityFlags: config.compatibility_flags,
      cf: false,
      d1Databases: ['DB'],
      assets: {
        directory: assetDirectory ?? resolve(serverRoot, config.assets.directory),
        binding: 'ASSETS',
        run_worker_first: config.assets.run_worker_first,
        assetConfig: { html_handling: config.assets.html_handling },
        routerConfig: { has_user_worker: true },
      },
      bindings: { APP_ENV: 'local', PUBLIC_SITE_URL: origin, ...bindings },
      outboundService,
    }),
  );
}

export async function migrateTestDatabase(db) {
  const files = (await readdir('migrations')).filter((name) => name.endsWith('.sql')).sort();
  for (const name of files) {
    const sql = await readFile(join('migrations', name), 'utf8');
    await db.batch(
      sql
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => db.prepare(s)),
    );
  }
}
