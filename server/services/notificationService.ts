import { getDb } from '../db/database.ts';
import { sendEmail } from './emailService.ts';
import { config } from '../config.ts';

export interface CreateNotificationParams {
  userId: number;
  issueId?: number | null;
  fixtraceId?: string | null;
  type: string;
  title: string;
  message: string;
  sendEmailCopy?: boolean;
}

export async function createNotification(params: CreateNotificationParams): Promise<void> {
  const db = getDb();
  db.prepare(
    `INSERT INTO notifications (user_id, issue_id, fixtrace_id, type, title, message)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    params.userId,
    params.issueId ?? null,
    params.fixtraceId ?? null,
    params.type,
    params.title,
    params.message
  );

  // Optional Amazon SES / SMTP notification email copy
  if (params.sendEmailCopy && config.smtp.host && config.smtp.user) {
    const user = db
      .prepare('SELECT email, full_name FROM users WHERE id = ?')
      .get(params.userId) as { email: string; full_name: string } | undefined;
    if (user) {
      sendEmail({
        to: user.email,
        subject: `[FIXTRACE${params.fixtraceId ? ` ${params.fixtraceId}` : ''}] ${params.title}`,
        text: `Hello ${user.full_name},\n\n${params.message}\n\nTrack your request at ${config.appUrl}`,
        html: `<p>Hello ${user.full_name},</p><p>${params.message}</p><p><a href="${config.appUrl}">Open FIXTRACE</a></p>`,
        purpose: 'NOTIFICATION',
      }).catch(() => {
        // Non-blocking: in-app notification is already persisted
      });
    }
  }
}

export async function notifyIssueStakeholders(params: {
  issueId: number;
  fixtraceId: string;
  type: string;
  title: string;
  message: string;
  excludeUserId?: number;
  includeAuthorities?: boolean;
}): Promise<void> {
  const db = getDb();
  const recipientIds = new Set<number>();

  const issue = db.prepare('SELECT reporter_id, assigned_authority_id FROM issues WHERE id = ?').get(
    params.issueId
  ) as { reporter_id: number; assigned_authority_id: number | null } | undefined;

  if (issue) {
    recipientIds.add(issue.reporter_id);
    if (params.includeAuthorities && issue.assigned_authority_id) {
      recipientIds.add(issue.assigned_authority_id);
    }
  }

  const supporters = db
    .prepare('SELECT user_id FROM issue_supporters WHERE issue_id = ?')
    .all(params.issueId) as Array<{ user_id: number }>;
  for (const s of supporters) {
    recipientIds.add(s.user_id);
  }

  if (params.includeAuthorities) {
    const adminsAndAuth = db
      .prepare("SELECT id FROM users WHERE role IN ('AUTHORITY', 'ADMIN') AND is_active = 1")
      .all() as Array<{ id: number }>;
    for (const u of adminsAndAuth) {
      recipientIds.add(u.id);
    }
  }

  if (params.excludeUserId) {
    recipientIds.delete(params.excludeUserId);
  }

  for (const uid of recipientIds) {
    await createNotification({
      userId: uid,
      issueId: params.issueId,
      fixtraceId: params.fixtraceId,
      type: params.type,
      title: params.title,
      message: params.message,
      sendEmailCopy: true,
    });
  }
}
