import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.ts';
import { getDb } from '../db/database.ts';
import { requireRole } from '../middleware/auth.ts';
import { generateSecureToken, hashToken } from '../utils/crypto.ts';
import { sendEmail } from '../services/emailService.ts';
import { logAuditEvent } from '../services/auditService.ts';
import { CATEGORY_META, type IssueCategory } from '../../shared/types.ts';

export const adminRouter = Router();

// Strict backend enforcement: every route here requires ADMIN role
adminRouter.use(requireRole('ADMIN'));

adminRouter.get('/overview', (_req, res) => {
  const db = getDb();

  const issueMetrics = db
    .prepare(
      `SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'VERIFIED' THEN 1 ELSE 0 END) as verified,
        SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) as rejected,
        SUM(CASE WHEN status = 'REOPENED' THEN 1 ELSE 0 END) as reopened,
        SUM(CASE WHEN status IN ('SUBMITTED','UNDER_REVIEW','ACCEPTED','ASSIGNED','IN_PROGRESS','VERIFICATION_PENDING') THEN 1 ELSE 0 END) as active,
        SUM(CASE WHEN recurrence_count > 1 THEN 1 ELSE 0 END) as recurring,
        ROUND(AVG(priority_score), 1) as avgPriority
       FROM issues`
    )
    .get() as Record<string, number>;

  const userMetrics = db
    .prepare(
      `SELECT
        COUNT(*) as totalUsers,
        SUM(CASE WHEN role = 'CITIZEN' THEN 1 ELSE 0 END) as citizens,
        SUM(CASE WHEN role = 'AUTHORITY' THEN 1 ELSE 0 END) as authorities,
        SUM(CASE WHEN role = 'ADMIN' THEN 1 ELSE 0 END) as admins
       FROM users`
    )
    .get() as Record<string, number>;

  const statusDistribution = db
    .prepare('SELECT status, COUNT(*) as count FROM issues GROUP BY status ORDER BY count DESC')
    .all();

  const categoryDistribution = (
    db
      .prepare('SELECT category, COUNT(*) as count FROM issues GROUP BY category ORDER BY count DESC')
      .all() as Array<{ category: IssueCategory; count: number }>
  ).map((r) => ({
    ...r,
    label: CATEGORY_META[r.category]?.shortLabel || r.category,
  }));

  const departmentPerformance = db
    .prepare(
      `SELECT
        COALESCE(assigned_department, 'Unassigned') as department,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'VERIFIED' THEN 1 ELSE 0 END) as verified,
        SUM(CASE WHEN recurrence_count > 1 THEN 1 ELSE 0 END) as recurring,
        ROUND(AVG(priority_score), 1) as avgPriority
       FROM issues
       GROUP BY COALESCE(assigned_department, 'Unassigned')
       ORDER BY total DESC`
    )
    .all();

  res.json({
    issueMetrics,
    userMetrics,
    statusDistribution,
    categoryDistribution,
    departmentPerformance,
  });
});

adminRouter.get('/users', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, full_name, email, role, department, is_verified, is_active, created_at
       FROM users ORDER BY id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    users: rows.map((u) => ({
      id: Number(u.id),
      fullName: String(u.full_name),
      email: String(u.email),
      role: String(u.role),
      department: u.department ? String(u.department) : null,
      isVerified: Boolean(u.is_verified),
      isActive: Boolean(u.is_active),
      createdAt: String(u.created_at),
    })),
  });
});

adminRouter.patch('/users/:id', (req, res) => {
  const schema = z.object({
    role: z.enum(['CITIZEN', 'AUTHORITY', 'ADMIN']).optional(),
    department: z.string().trim().max(120).optional().nullable(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user update payload.' });
    return;
  }

  const targetId = Number(req.params.id);
  if (targetId === req.user!.id && parsed.data.isActive === false) {
    res.status(400).json({ error: 'Administrators cannot deactivate their own account.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, email, role, department, is_active FROM users WHERE id = ?').get(
    targetId
  ) as
    | { id: number; email: string; role: string; department: string | null; is_active: number }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const nextRole = parsed.data.role ?? existing.role;
  const nextDept = parsed.data.department !== undefined ? parsed.data.department : existing.department;
  const nextActive = parsed.data.isActive !== undefined ? (parsed.data.isActive ? 1 : 0) : existing.is_active;

  db.prepare(
    `UPDATE users SET role = ?, department = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(nextRole, nextDept, nextActive, targetId);

  if (nextActive === 0) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
  }

  logAuditEvent({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ADMIN_USER_UPDATED',
    targetType: 'user',
    targetId: targetId,
    details: {
      targetEmail: existing.email,
      fromRole: existing.role,
      toRole: nextRole,
      department: nextDept,
      isActive: Boolean(nextActive),
    },
    ipAddress: req.ip || null,
  });

  res.json({ ok: true });
});

adminRouter.get('/invitations', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ri.id, ri.email, ri.role, ri.department, ri.expires_at, ri.accepted_at, ri.created_at,
              u.full_name as invited_by_name
       FROM role_invitations ri
       JOIN users u ON u.id = ri.invited_by
       ORDER BY ri.id DESC LIMIT 30`
    )
    .all();
  res.json({ invitations: rows });
});

adminRouter.post('/invitations', async (req, res) => {
  const schema = z.object({
    email: z.string().trim().email(),
    role: z.enum(['AUTHORITY', 'ADMIN']),
    department: z.string().trim().max(120).optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and role (AUTHORITY or ADMIN) are required.' });
    return;
  }

  const db = getDb();
  const rawToken = generateSecureToken(24);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
  const email = parsed.data.email.toLowerCase();

  const r = db
    .prepare(
      `INSERT INTO role_invitations (email, role, department, token_hash, invited_by, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(email, parsed.data.role, parsed.data.department || null, tokenHash, req.user!.id, expiresAt);

  const inviteUrl = `${config.appUrl}/accept-invite?token=${rawToken}&email=${encodeURIComponent(email)}`;

  await sendEmail({
    to: email,
    subject: `FIXTRACE Official ${parsed.data.role} Invitation`,
    text: `You have been invited by ${req.user!.fullName} to join FIXTRACE with ${parsed.data.role} privileges.\n\nActivate your account: ${inviteUrl}`,
    html: `<p>You have been invited to join <strong>FIXTRACE</strong> as <strong>${parsed.data.role}</strong>.</p><p><a href="${inviteUrl}">Accept Invitation</a></p>`,
    purpose: 'INVITATION',
  }).catch(() => {});

  logAuditEvent({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ADMIN_ROLE_INVITATION_CREATED',
    targetType: 'invitation',
    targetId: Number(r.lastInsertRowid),
    details: { email, role: parsed.data.role, department: parsed.data.department },
    ipAddress: req.ip || null,
  });

  res.status(201).json({
    id: Number(r.lastInsertRowid),
    email,
    role: parsed.data.role,
    department: parsed.data.department || null,
    inviteUrl,
    expiresAt,
  });
});

adminRouter.get('/settings', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT key, value, updated_at FROM platform_settings ORDER BY key ASC').all();
  res.json({ settings: rows });
});

adminRouter.patch('/settings', (req, res) => {
  const schema = z.record(z.string(), z.string().max(100));
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings map.' });
    return;
  }

  const db = getDb();
  const stmt = db.prepare(
    `INSERT INTO platform_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );
  for (const [k, v] of Object.entries(parsed.data)) {
    stmt.run(k, v);
  }

  logAuditEvent({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ADMIN_SETTINGS_UPDATED',
    details: parsed.data,
    ipAddress: req.ip || null,
  });

  res.json({ ok: true });
});

adminRouter.get('/audit-logs', (_req, res) => {
  const db = getDb();
  const logs = db
    .prepare(
      `SELECT id, actor_id, actor_email, actor_role, action, target_type, target_id, details_json, ip_address, created_at
       FROM audit_logs ORDER BY id DESC LIMIT 100`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    logs: logs.map((l) => ({
      id: Number(l.id),
      actorId: l.actor_id != null ? Number(l.actor_id) : null,
      actorEmail: l.actor_email ? String(l.actor_email) : null,
      actorRole: l.actor_role ? String(l.actor_role) : null,
      action: String(l.action),
      targetType: l.target_type ? String(l.target_type) : null,
      targetId: l.target_id ? String(l.target_id) : null,
      details: l.details_json ? JSON.parse(String(l.details_json)) : null,
      ipAddress: l.ip_address ? String(l.ip_address) : null,
      createdAt: String(l.created_at),
    })),
  });
});
