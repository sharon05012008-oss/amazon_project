import { getDb } from '../db/database.ts';

export function logAuditEvent(params: {
  actorId?: number | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | number | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.actorId ?? null,
    params.actorEmail ?? null,
    params.actorRole ?? null,
    params.action,
    params.targetType ?? null,
    params.targetId != null ? String(params.targetId) : null,
    params.details ? JSON.stringify(params.details) : null,
    params.ipAddress ?? null
  );
}
