/** Callers supply field names or statuses. Private inbox and subscriber values stay out of history. */
export function auditStatement(
  db: D1Database,
  actor: string,
  action: string,
  entity: string,
  id: string,
  details: Record<string, unknown> = {},
) {
  return db
    .prepare('INSERT INTO audit_log(actor,action,entity,entity_id,diff_json) VALUES(?,?,?,?,?)')
    .bind(actor, action, entity, id, JSON.stringify(details));
}
