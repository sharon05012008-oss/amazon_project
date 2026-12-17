import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.ts';
import { getDb } from '../db/database.ts';
import { hashToken } from '../utils/crypto.ts';
import type { UserProfile, UserRole } from '../../shared/types.ts';

declare global {
  namespace Express {
    interface Request {
      user?: UserProfile;
      sessionTokenHash?: string;
    }
  }
}

export function attachSession(req: Request, _res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[config.cookieName] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  const rawToken = cookieToken || bearerToken;

  if (!rawToken) {
    next();
    return;
  }

  const tokenHash = hashToken(rawToken);
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.role, u.department, u.is_verified, u.is_active, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        id: number;
        full_name: string;
        email: string;
        role: UserRole;
        department: string | null;
        is_verified: number;
        is_active: number;
        created_at: string;
        expires_at: string;
      }
    | undefined;

  if (!row) {
    next();
    return;
  }

  if (new Date(row.expires_at).getTime() < Date.now() || !row.is_active || !row.is_verified) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    next();
    return;
  }

  req.user = {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    department: row.department,
    isVerified: Boolean(row.is_verified),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
  req.sessionTokenHash = tokenHash;
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please log in to continue.' });
    return;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Forbidden: requires ${allowedRoles.join(' or ')} privileges.`,
      });
      return;
    }
    next();
  };
}
