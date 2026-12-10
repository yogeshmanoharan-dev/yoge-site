import { z } from 'zod';

export const messageStatus = z.enum(['new', 'read', 'archived']);
export const subscriberStatus = z.enum(['pending', 'subscribed', 'unsubscribed']);
export const listPage = z.coerce.number().int().min(1).max(100000);
export const pageSize = 30;
export interface MessageRow {
  id: string;
  name: string;
  email: string;
  subject: string;
  body: string;
  status: string;
  created_at: string;
}
export interface SubscriberRow {
  id: string;
  email: string;
  status: string;
  source: string;
  consent_text: string;
  created_at: string;
  confirmed_at: string | null;
}
export const dateLabel = (raw: string) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(raw));

export const audienceInput = z
  .object({
    entity: z.enum(['messages', 'subscribers']),
    id: z.uuid(),
    operation: z.enum(['read', 'archived', 'delete']),
    confirm: z.literal('yes').optional(),
  })
  .superRefine((data, ctx) => {
    if (data.entity === 'subscribers' && data.operation !== 'delete')
      ctx.addIssue({ code: 'custom', path: ['operation'], message: 'Choose a subscriber action.' });
    if (data.operation === 'delete' && data.confirm !== 'yes')
      ctx.addIssue({ code: 'custom', path: ['confirm'], message: 'Confirm deletion to continue.' });
  });

export async function changeAudience(
  db: D1Database,
  actor: string,
  data: z.infer<typeof audienceInput>,
) {
  // Only the two table names in the validated enum can reach these prepared queries.
  const table = data.entity === 'messages' ? 'messages' : 'subscribers';
  const removing = data.operation === 'delete';
  const where = removing ? 'id=?' : 'id=? AND status<>?';
  const params = removing ? [data.id] : [data.id, data.operation];
  const log = db
    .prepare(
      'INSERT INTO audit_log(actor,action,entity,entity_id,diff_json) SELECT ?,?,?,id,? FROM ' +
        table +
        ' WHERE ' +
        where,
    )
    .bind(
      actor,
      removing ? 'delete' : 'update',
      table,
      JSON.stringify(removing ? {} : { status: data.operation }),
      ...params,
    );
  const write = removing
    ? db.prepare('DELETE FROM ' + table + ' WHERE id=?').bind(data.id)
    : db.prepare('UPDATE messages SET status=? WHERE ' + where).bind(data.operation, ...params);
  const [, result] = await db.batch([log, write]);
  return (result?.meta.changes ?? 0) > 0;
}

export function toCsvRow(values: (string | null)[]) {
  return (
    values
      .map((value) => {
        let safe = value ?? '';
        if (/^[\s]*[=+@-]|^[\t\r\n]/.test(safe)) safe = "'" + safe;
        return '"' + safe.replaceAll('"', '""') + '"';
      })
      .join(',') + '\r\n'
  );
}

export async function exportSubscribers(
  db: D1Database,
  status: z.infer<typeof subscriberStatus> | undefined,
) {
  const max = await db
    .prepare('SELECT coalesce(max(rowid),0) AS last FROM subscribers')
    .first<number>('last');
  const encoder = new TextEncoder();
  let cursor = 0;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          '\uFEFF' +
            toCsvRow(['Email', 'Status', 'Source', 'Consent', 'Created (UTC)', 'Confirmed (UTC)']),
        ),
      );
    },
    async pull(controller) {
      const filter = status ? ' AND status=?' : '';
      const rows = await db
        .prepare(
          'SELECT rowid AS cursor,email,status,source,consent_text,created_at,confirmed_at FROM subscribers WHERE rowid>? AND rowid<=?' +
            filter +
            ' ORDER BY rowid LIMIT 500',
        )
        .bind(cursor, max ?? 0, ...(status ? [status] : []))
        .all<SubscriberRow & { cursor: number }>();
      if (rows.results.length) {
        controller.enqueue(
          encoder.encode(
            rows.results
              .map((r) =>
                toCsvRow([
                  r.email,
                  r.status,
                  r.source,
                  r.consent_text,
                  r.created_at,
                  r.confirmed_at,
                ]),
              )
              .join(''),
          ),
        );
        cursor = rows.results[rows.results.length - 1]!.cursor;
      }
      if (rows.results.length < 500) controller.close();
    },
  });
}
