import { Router } from 'express';
import { getDb } from '../db/database.ts';
import { requireAuth } from '../middleware/auth.ts';

export const notificationRouter = Router();

notificationRouter.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, user_id, issue_id, fixtrace_id, type, title, message, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY datetime(created_at) DESC, id DESC
       LIMIT 60`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const notifications = rows.map((r) => ({
    id: Number(r.id),
    userId: Number(r.user_id),
    issueId: r.issue_id != null ? Number(r.issue_id) : null,
    fixtraceId: r.fixtrace_id ? String(r.fixtrace_id) : null,
    type: String(r.type),
    title: String(r.title),
    message: String(r.message),
    isRead: Boolean(r.is_read),
    createdAt: String(r.created_at),
  }));

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  res.json({ notifications, unreadCount });
});

notificationRouter.post('/:id/read', requireAuth, (req, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    Number(req.params.id),
    req.user!.id
  );
  res.json({ ok: true });
});

notificationRouter.post('/read-all', requireAuth, (req, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});
