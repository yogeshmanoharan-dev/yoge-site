import { cp, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import assert from 'node:assert/strict';
import { createWorker, migrateTestDatabase } from './worker-runtime.mjs';
import { seedSql } from '../../src/db/seed.ts';

export const pagePaths = [
  '/',
  '/about',
  '/lab',
  '/lab/test-project',
  '/content',
  '/articles/how-to-read-the-ai-lab',
  '/resources',
  '/resources/test-guide',
  '/links',
  '/now',
  '/uses',
  '/contact',
  '/newsletter',
  '/privacy',
  '/404',
  '/500',
];
export async function startPublicFixture() {
  const parent = resolve('.cache/public-qa');
  await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(join(parent, 'assets-'));
  const runtime = await createWorker(
    {
      IP_HASH_SECRET: 'test-only-public-form-hash-key-32-bytes',
      TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
      TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
    },
    async (request) => {
      assert.equal(new URL(request.url).origin, 'https://challenges.cloudflare.com');
      const form = await request.formData();
      return Response.json(
        form.get('response') === 'local-widget-response'
          ? { success: true, hostname: 'example.com' }
          : { success: false },
      );
    },
    await prepareAssets(),
  );
  async function prepareAssets() {
    await cp('dist/client', directory, { recursive: true });
    await mkdir(join(directory, 'resources'), { recursive: true });
    await writeFile(join(directory, 'resources', 'test-note.txt'), 'Test resource.');
    return directory;
  }
  const base = new URL(await runtime.ready);
  base.hostname = 'localhost';
  const db = await runtime.getD1Database('DB');
  await migrateTestDatabase(db);
  await db.batch(
    seedSql('preview')
      .trim()
      .split(/;\n(?=INSERT)/)
      .map((s) => db.prepare(s)),
  );
  // Synthetic records are confined to this disposable database.
  const sql = [
    "INSERT INTO projects(id,slug,title,tagline,summary,status,stack,is_published,is_featured) VALUES('qa-p','test-project','Local project fixture','Local tagline','Local summary','prototype','[\"Test stack\"]',1,1)",
    "INSERT INTO projects(id,slug,title,tagline,summary,status) VALUES('qa-draft','draft-project','Unpublished test title','Draft','Draft','idea')",
    "INSERT INTO project_updates(id,project_id,title,body_md,is_published) VALUES('qa-u','qa-p','First test update','A **formatted** note.',1)",
    "INSERT INTO content_items(id,type,platform,title,description,url,is_published,is_featured) VALUES('test-video','video','YouTube','Local video fixture','Local description','https://www.youtube.com/',1,1)",
    "INSERT INTO resources(id,slug,title,description,format,file_path,file_size_bytes,version,is_published) VALUES('qa-r','test-guide','Local guide fixture','Resource description','TXT','/resources/test-note.txt',14,'1',1)",
    "INSERT INTO now_entries(id,month,body_md,is_published) VALUES('qa-n','2026-12','A monthly **note**.',1)",
    "UPDATE site_settings SET value='[\"About copy from the local database.\"]' WHERE key='about_short'",
  ];
  await db.batch(sql.map((s) => db.prepare(s)));
  return {
    origin: base.origin,
    db,
    runtime,
    async close() {
      await runtime.dispose();
      assert.equal(dirname(directory), parent);
      await rm(directory, { recursive: true, force: true });
    },
  };
}
