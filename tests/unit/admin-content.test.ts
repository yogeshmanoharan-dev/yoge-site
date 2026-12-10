import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { resourceManifest } from '../../scripts/resource-manifest.mjs';
import { seedSql } from '../../src/db/seed';
import {
  getRecord,
  getSettings,
  listRecords,
  mutateContent,
  type ContentSection,
} from '../../src/lib/admin/content';
import { heroHeadlines, parseRecord, slugFromTitle } from '../../src/lib/admin/content-fields';
import { invalidatePublicContent } from '../../src/lib/admin/cache';

vi.mock('../../src/lib/admin/cache', () => ({ invalidatePublicContent: vi.fn() }));
vi.mock('../../src/lib/admin/resources', () => ({ resourceFiles: { '/resources/test.pdf': 457 } }));
let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({
    configPath: 'wrangler.jsonc',
    persist: false,
    remoteBindings: false,
    envFiles: [],
  });
  db = proxy.env.DB;
  dispose = proxy.dispose;
  const sql = await readFile(
    new URL('../../migrations/0000_backend_core.sql', import.meta.url),
    'utf8',
  );
  await db.batch(sql.split('--> statement-breakpoint').map((s) => db.prepare(s.trim())));
  await db.batch(
    seedSql('preview')
      .trimEnd()
      .split(/;\n(?=INSERT)/)
      .map((s) => db.prepare(s)),
  );
});
afterAll(async () => {
  await dispose?.();
});
function mutate(section: ContentSection, fields: Record<string, string>) {
  const form = new FormData();
  for (const [k, v] of Object.entries({ intent: 'save', ...fields })) form.set(k, v);
  return mutateContent({ db, actor: '42', origin: 'https://preview.example.org', section, form });
}
async function save(section: ContentSection, fields: Record<string, string>) {
  const result = await mutate(section, fields);
  expect(result).toMatchObject({ ok: true });
  if (!result.ok) throw new Error('Test save failed.');
  return result.id;
}

it('rejects mismatched platforms, unsafe URLs, and placeholder publication while allowing local drafts', () => {
  const social = {
    label: 'YouTube',
    platform: 'youtube',
    url: 'https://www.youtube.com/@test',
    is_published: 'on',
  };
  expect(parseRecord('social-links', social).success).toBe(true);
  expect(
    parseRecord('social-links', { ...social, url: 'https://youtube.com.example.org/test' }).success,
  ).toBe(false);
  expect(parseRecord('social-links', { ...social, url: 'http://youtube.com/' }).success).toBe(
    false,
  );
  expect(parseRecord('social-links', { ...social, url: '', is_published: '0' }).success).toBe(true);
  expect(parseRecord('social-links', { ...social, label: 'TODO(yoge)' }).success).toBe(false);
  expect(
    parseRecord('social-links', { ...social, label: 'TODO(yoge)', is_published: '0' }).success,
  ).toBe(true);
  expect(slugFromTitle('Café and Paper!')).toBe('cafe-and-paper');
});
it('indexes only real resource files and uses deployment size regardless of client input', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'yoge-manifest-'));
  try {
    await mkdir(join(dir, 'Guides'));
    await writeFile(join(dir, 'Guides', 'A B.pdf'), 'sample');
    await writeFile(join(dir, '.gitkeep'), '');
    expect(resourceManifest(dir)).toEqual({ '/resources/Guides/A%20B.pdf': 6 });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  const resource = {
    title: 'Fixture',
    description: 'Fixture',
    format: 'PDF',
    version: '1',
    file_path: '/resources/test.pdf',
    file_size_bytes: '42',
    what_inside: 'First\nSecond',
  };
  expect(
    parseRecord('resources', { ...resource, file_path: '/resources/missing.pdf' }).success,
  ).toBe(false);
  const id = await save('resources', resource);
  expect(await getRecord(db, 'resources', id)).toMatchObject({
    slug: 'fixture',
    file_size_bytes: 457,
    what_inside: 'First\nSecond',
  });
  await save('resources', { ...resource, id, slug: 'fixture-renamed' });
  expect(invalidatePublicContent).toHaveBeenCalledWith(
    'resources',
    'https://preview.example.org',
    'fixture',
    'fixture-renamed',
  );
  await save('resources', { id, intent: 'delete' });
  expect(await getRecord(db, 'resources', id)).toBeNull();
});
it('tracks edits and both reorder controls without changing a profile position on edit', async () => {
  const row = { platform: 'instagram', label: 'Instagram', url: 'https://instagram.com/test' };
  const id = await save('social-links', row);
  const list = async () => (await listRecords(db, 'social-links')).map((r) => r.id);
  const starting = await list();
  expect(starting.at(-1)).toBe(id);
  await save('social-links', { ...row, id, label: 'Edited profile' });
  expect(await list()).toEqual(starting);
  await save('social-links', { intent: 'move', direction: 'up', id });
  expect((await list()).at(-2)).toBe(id);
  await save('social-links', { intent: 'reorder', order: JSON.stringify(starting.toReversed()) });
  expect(await list()).toEqual(starting.toReversed());
  expect(
    await mutate('social-links', { intent: 'reorder', order: JSON.stringify([id]) }),
  ).toMatchObject({ ok: false, status: 409 });
  expect(await mutate('social-links', row)).toMatchObject({
    ok: false,
    status: 409,
    errors: { platform: expect.any(String) },
  });
  expect(
    await db
      .prepare("SELECT count(*) AS n FROM audit_log WHERE entity='social_links' AND entity_id=?")
      .bind(id)
      .first('n'),
  ).toBe(2);
});
it('scopes project updates, enforces the live-product headline and cascades project deletion', async () => {
  const project = {
    title: 'Fixture project',
    tagline: 'Test',
    summary: 'Test summary',
    status: 'idea',
    stack: 'TypeScript, Astro',
  };
  const id = await save('projects', project);
  const second = await save('projects', { ...project, title: 'Second fixture' });
  expect(await getRecord(db, 'projects', id)).toMatchObject({
    stack: 'TypeScript, Astro',
    slug: 'fixture-project',
  });
  const update = { project_id: id, title: 'Test entry', body_md: 'Test log' };
  const updateId = await save('project-updates', update);
  expect(await getRecord(db, 'project-updates', updateId, second)).toBeNull();
  expect(
    await mutate('project-updates', { intent: 'delete', id: updateId, project_id: second }),
  ).toMatchObject({ ok: false, status: 404 });
  expect(await listRecords(db, 'project-updates', id)).toHaveLength(1);
  const settings = Object.fromEntries(
    Object.entries(await getSettings(db)).map(([k, v]) => [k, String(v ?? '')]),
  );
  expect(await mutate('settings', { ...settings, hero_headline: heroHeadlines[2] })).toMatchObject({
    ok: false,
    errors: { hero_headline: expect.any(String) },
  });
  await save('projects', { ...project, id, is_published: 'on', status: 'live' });
  await save('settings', { ...settings, hero_headline: heroHeadlines[2] });
  expect(await mutate('projects', { intent: 'delete', id })).toMatchObject({
    ok: false,
    status: 409,
  });
  await save('settings', {
    ...settings,
    about_short: 'Paragraph one\n\nParagraph two',
    kind_words_enabled: 'on',
  });
  expect(await getSettings(db)).toMatchObject({
    about_short: 'Paragraph one\n\nParagraph two',
    kind_words_enabled: 1,
  });
  await save('projects', { intent: 'delete', id });
  expect(await listRecords(db, 'project-updates', id)).toEqual([]);
  expect(await mutate('projects', { ...project, id })).toMatchObject({ ok: false, status: 404 });
});
it('persists content, monthly entries, and reviews; publishing requires source and permission', async () => {
  const quote = {
    quote: 'Test quote',
    author_name: 'Test author',
    source_platform: 'fiverr',
    source_url: 'https://www.fiverr.com/test',
    is_published: 'on',
  };
  expect(await mutate('kind-words', quote)).toMatchObject({
    ok: false,
    errors: { permission_confirmed: expect.any(String) },
  });
  expect(
    await mutate('kind-words', { ...quote, permission_confirmed: 'on', source_url: '' }),
  ).toMatchObject({ ok: false, errors: { source_url: expect.any(String) } });
  const id = await save('kind-words', { ...quote, permission_confirmed: 'on' });
  expect(await getRecord(db, 'kind-words', id)).toMatchObject({
    is_published: 1,
    permission_confirmed: 1,
  });
  const month = await save('now', { month: '2026-11', body_md: 'Test monthly entry' });
  expect(await getRecord(db, 'now', month)).toMatchObject({ is_published: 0 });
  const item = await save('content', {
    type: 'post',
    platform: 'Medium',
    title: 'Test post',
    url: 'https://medium.com/test',
    is_featured: 'on',
  });
  expect(await getRecord(db, 'content', item)).toMatchObject({ is_featured: 1 });
});
it('rolls content writes back when audit storage fails', async () => {
  const previous = await db.prepare('SELECT count(*) AS n FROM now_entries').first('n');
  await db
    .prepare(
      "CREATE TRIGGER fail_test_audit BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT,'test fault'); END",
    )
    .run();
  try {
    await expect(mutate('now', { month: '2026-01', body_md: 'Rollback test' })).rejects.toThrow();
    expect(await db.prepare('SELECT count(*) AS n FROM now_entries').first('n')).toBe(previous);
  } finally {
    await db.prepare('DROP TRIGGER fail_test_audit').run();
  }
});
