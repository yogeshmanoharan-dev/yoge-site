import { z } from 'zod';
import { auditStatement } from './audit';
import { invalidatePublicContent } from './cache';
import {
  type ContentRow,
  type ContentSection,
  type RecordSection,
  heroHeadlines,
  parseRecord,
  recordId,
  sectionTables,
  settingsSchema,
} from './content-fields';

export { contentSections, type ContentRow, type ContentSection } from './content-fields';
export type MutationResult =
  { ok: true; id: string } | { ok: false; status: number; errors: Record<string, string> };

function failure(message: string, status = 400, field = '_form'): MutationResult {
  return { ok: false, status, errors: { [field]: message } };
}
function invalid(error: z.ZodError): MutationResult {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0] ?? '_form')] ??= issue.message;
  return { ok: false, status: 422, errors };
}
function editable(row: ContentRow) {
  for (const [key, delimiter] of [
    ['stack', ', '],
    ['what_inside', '\n'],
  ] as const) {
    if (typeof row[key] === 'string')
      row[key] = z.array(z.string()).parse(JSON.parse(row[key])).join(delimiter);
  }
  return row;
}
export async function listRecords(
  db: D1Database,
  section: ContentSection,
  parentId?: string,
): Promise<ContentRow[]> {
  if (section === 'settings' || !Object.hasOwn(sectionTables, section)) return [];
  const table = sectionTables[section];
  if (section === 'project-updates' && !recordId.safeParse(parentId).success) return [];
  const where = section === 'project-updates' ? ' WHERE project_id=?' : '';
  const sort =
    section === 'now'
      ? 'month DESC, id'
      : section === 'project-updates'
        ? 'created_at DESC, id'
        : 'sort_order, id';
  let statement = db.prepare('SELECT * FROM ' + table + where + ' ORDER BY ' + sort);
  if (where) statement = statement.bind(parentId!);
  return (await statement.all<ContentRow>()).results.map(editable);
}
export async function getRecord(
  db: D1Database,
  section: ContentSection,
  id: string,
  parentId?: string,
): Promise<ContentRow | null> {
  if (
    section === 'settings' ||
    !Object.hasOwn(sectionTables, section) ||
    !recordId.safeParse(id).success
  )
    return null;
  if (section === 'project-updates' && !recordId.safeParse(parentId).success) return null;
  const nested = section === 'project-updates';
  const statement = db.prepare(
    'SELECT * FROM ' + sectionTables[section] + ' WHERE id=?' + (nested ? ' AND project_id=?' : ''),
  );
  const row = await statement.bind(...(nested ? [id, parentId!] : [id])).first<ContentRow>();
  return row ? editable(row) : null;
}
const settingKeys = Object.keys(settingsSchema.shape)
  .filter((key) => !key.startsWith('seo_'))
  .concat('seo_defaults');
export async function getSettings(db: D1Database): Promise<ContentRow> {
  const { results } = await db
    .prepare(
      'SELECT key,value FROM site_settings WHERE key IN (' +
        settingKeys.map(() => '?').join(',') +
        ')',
    )
    .bind(...settingKeys)
    .all<{ key: string; value: string }>();
  const values: ContentRow = {};
  for (const { key, value } of results) {
    const v: unknown = JSON.parse(value);
    if (key === 'seo_defaults') {
      const seo = z.object({ title: z.string(), description: z.string() }).safeParse(v);
      if (seo.success) {
        values.seo_title = seo.data.title;
        values.seo_description = seo.data.description;
      }
    } else if (typeof v === 'boolean') values[key] = Number(v);
    else if (typeof v === 'string') values[key] = v;
    else if (key === 'about_short' && Array.isArray(v))
      values[key] = v.filter((s) => typeof s === 'string').join('\n\n');
  }
  return values;
}

interface Mutation {
  db: D1Database;
  actor: string;
  origin: string;
  section: ContentSection;
  form: FormData;
}
const command = z.object({
  intent: z.enum(['save', 'delete', 'move', 'reorder']),
  id: z.union([recordId, z.literal('')]).optional(),
  project_id: z.union([recordId, z.literal('')]).optional(),
});

// SQLite aborts the entire D1 batch on a failed constraint. json() deliberately
// raises an error in the false branch so a stale write cannot create an audit row.
const assertMatch = (db: D1Database) =>
  db.prepare("SELECT CASE WHEN changes()=1 THEN 1 ELSE json('stale') END");
const liveProjectCheck = "EXISTS(SELECT 1 FROM projects WHERE is_published=1 AND status='live')";
function assertHeadline(db: D1Database) {
  return db
    .prepare(
      "SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM site_settings WHERE key='hero_headline' AND value=?) OR " +
        liveProjectCheck +
        " THEN 1 ELSE json('no live project') END",
    )
    .bind(JSON.stringify(heroHeadlines[2]));
}

async function saveSettings(ctx: Mutation, input: Record<string, string>): Promise<MutationResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const {
    about_short,
    seo_title,
    seo_description,
    kind_words_enabled,
    newsletter_emails_enabled,
    ...plain
  } = parsed.data;
  const settings = {
    ...plain,
    about_short: about_short.split(/\r?\n\s*\r?\n/).filter(Boolean),
    seo_defaults: { title: seo_title, description: seo_description },
    kind_words_enabled: !!kind_words_enabled,
    newsletter_emails_enabled: !!newsletter_emails_enabled,
  };
  if (
    settings.hero_headline === heroHeadlines[2] &&
    !(await ctx.db
      .prepare("SELECT id FROM projects WHERE is_published=1 AND status='live' LIMIT 1")
      .first())
  ) {
    return failure('Publish a live project before selecting this headline.', 422, 'hero_headline');
  }
  const time = new Date().toISOString();
  const prepared = ctx.db.prepare(
    'INSERT INTO site_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',
  );
  const statements = Object.entries(settings).map(([key, value]) =>
    prepared.bind(key, JSON.stringify(value), time),
  );
  await ctx.db.batch([
    ...statements,
    assertHeadline(ctx.db),
    auditStatement(ctx.db, ctx.actor, 'update', 'site_settings', 'site', {
      fields: Object.keys(settings),
    }),
  ]);
  return { ok: true, id: 'site' };
}

async function reorderSocial(
  ctx: Mutation,
  input: Record<string, string>,
  intent: 'move' | 'reorder',
): Promise<MutationResult> {
  const { results } = await ctx.db
    .prepare('SELECT id FROM social_links ORDER BY sort_order, id')
    .all<{ id: string }>();
  const previous = results.map((row) => row.id);
  let ids = [...previous];
  if (intent === 'move') {
    const direction = z.enum(['up', 'down']).safeParse(input.direction);
    const index = ids.indexOf(input.id ?? '');
    if (!direction.success || index < 0) return failure('Select a profile and a direction.');
    const other = direction.data === 'up' ? index - 1 : index + 1;
    if (other < 0 || other >= ids.length) return { ok: true, id: input.id! };
    [ids[index], ids[other]] = [ids[other]!, ids[index]!];
  } else {
    let submitted: unknown;
    try {
      submitted = JSON.parse(input.order ?? '');
    } catch {
      return failure('Invalid profile order.');
    }
    const order = z.array(recordId).max(32).safeParse(submitted);
    if (
      !order.success ||
      order.data.length !== ids.length ||
      new Set(order.data).size !== ids.length ||
      order.data.some((id) => !ids.includes(id))
    ) {
      return failure('The profile list has changed. Reload it and reorder again.', 409);
    }
    ids = order.data;
  }
  if (!ids.length) return { ok: true, id: 'social-links' };
  const guard = ctx.db
    .prepare(
      "SELECT CASE WHEN (SELECT json_group_array(id) FROM (SELECT id FROM social_links ORDER BY sort_order,id))=? THEN 1 ELSE json('stale') END",
    )
    .bind(JSON.stringify(previous));
  const update = ctx.db.prepare('UPDATE social_links SET sort_order=?,updated_at=? WHERE id=?');
  const time = new Date().toISOString();
  await ctx.db.batch([
    guard,
    ...ids.map((id, i) => update.bind(i, time, id)),
    auditStatement(ctx.db, ctx.actor, 'reorder', 'social_links', 'all', { order: ids }),
  ]);
  return { ok: true, id: input.id || 'social-links' };
}

async function writeRecord(
  ctx: Mutation,
  section: RecordSection,
  input: Record<string, string>,
  intent: 'save' | 'delete',
): Promise<MutationResult & { previousSlug?: string; nextSlug?: string }> {
  const table = sectionTables[section];
  const id = input.id || crypto.randomUUID();
  const parentId = input.project_id;
  const nested = section === 'project-updates';
  const parent = nested && parentId ? await getRecord(ctx.db, 'projects', parentId) : null;
  if (nested && !parent) return failure('The parent project could not be found.', 404);
  const before = input.id ? await getRecord(ctx.db, section, id, parentId) : null;
  if ((input.id || intent === 'delete') && !before)
    return failure('This record could not be found.', 404);
  const where = nested ? ' WHERE id=? AND project_id=?' : ' WHERE id=?';
  const ids = nested ? [id, parentId!] : [id];
  const auditAction = intent === 'delete' ? 'delete' : before ? 'update' : 'create';
  let row: ContentRow = {};
  let write: D1PreparedStatement;
  if (intent === 'delete') write = ctx.db.prepare('DELETE FROM ' + table + where).bind(...ids);
  else {
    const parsed = parseRecord(section, input);
    if (!parsed.success) return invalid(parsed.error);
    row = { ...parsed.data };
    // Profile ordering has its own transaction. Editing a label must preserve it.
    if (section === 'social-links') delete row.sort_order;
    if (section === 'social-links' || section === 'projects' || section === 'resources')
      row.updated_at = new Date().toISOString();
    // All identifiers below come from the fixed table map and parsed schema keys.
    const fields = Object.keys(row),
      values = Object.values(row);
    if (before)
      write = ctx.db
        .prepare('UPDATE ' + table + ' SET ' + fields.map((k) => k + '=?').join(',') + where)
        .bind(...values, ...ids);
    else {
      const parameters = fields.map(() => '?');
      if (section === 'social-links') {
        fields.push('sort_order');
        parameters.push('(SELECT coalesce(max(sort_order),-1)+1 FROM social_links)');
      }
      write = ctx.db
        .prepare(
          'INSERT INTO ' +
            table +
            ' (id,' +
            fields.join(',') +
            ') VALUES (?,' +
            parameters.join(',') +
            ')',
        )
        .bind(id, ...values);
    }
  }
  if (
    section === 'projects' &&
    before?.status === 'live' &&
    before.is_published === 1 &&
    !(row.status === 'live' && row.is_published === 1)
  ) {
    const inUse = await ctx.db
      .prepare(
        "SELECT 1 FROM site_settings WHERE key='hero_headline' AND value=? AND NOT EXISTS(SELECT 1 FROM projects WHERE id<>? AND is_published=1 AND status='live')",
      )
      .bind(JSON.stringify(heroHeadlines[2]), id)
      .first();
    if (inUse)
      return failure(
        'Choose another hero headline in Settings before removing your last published live project.',
        409,
      );
  }
  const audit = auditStatement(ctx.db, ctx.actor, auditAction, table, id, {
    fields: Object.keys(row).filter((f) => f !== 'updated_at'),
  });
  await ctx.db.batch([
    write,
    assertMatch(ctx.db),
    ...(section === 'projects' ? [assertHeadline(ctx.db)] : []),
    audit,
  ]);
  return {
    ok: true,
    id,
    previousSlug: String(parent?.slug ?? before?.slug ?? ''),
    nextSlug: String(parent?.slug ?? row.slug ?? ''),
  };
}

export async function mutateContent(ctx: Mutation): Promise<MutationResult> {
  if (ctx.section !== 'settings' && !Object.hasOwn(sectionTables, ctx.section))
    return failure('Unknown section.', 404);
  const input: Record<string, string> = Object.create(null);
  for (const [key, value] of ctx.form) {
    if (typeof value !== 'string' || Object.hasOwn(input, key))
      return failure('Submit one value for each field.');
    input[key] = value;
  }
  const parsed = command.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { intent } = parsed.data;
  let result: MutationResult & { previousSlug?: string; nextSlug?: string };
  try {
    if (ctx.section === 'settings') {
      if (intent !== 'save') return failure('Settings can only be saved.');
      result = await saveSettings(ctx, input);
    } else if (intent === 'reorder' || intent === 'move') {
      if (ctx.section !== 'social-links')
        return failure('Reordering is available for social profiles.');
      result = await reorderSocial(ctx, input, intent);
    } else result = await writeRecord(ctx, ctx.section, input, intent);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/UNIQUE constraint failed/i.test(message)) {
      const field = ctx.section === 'social-links' ? 'platform' : 'slug';
      return failure(
        field === 'platform'
          ? 'This platform already has a profile.'
          : 'This slug is already in use.',
        409,
        field,
      );
    }
    if (/malformed JSON|FOREIGN KEY constraint/i.test(message))
      return failure('The records changed. Reload the page and try again.', 409);
    throw error;
  }
  if (result.ok)
    await invalidatePublicContent(ctx.section, ctx.origin, result.previousSlug, result.nextSlug);
  return result;
}
