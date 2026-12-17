import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.ts';
import { getDb } from '../db/database.ts';
import { requireAuth } from '../middleware/auth.ts';
import {
  generateSecureToken,
  generateSixDigitOtp,
  hashOtp,
  hashPassword,
  hashToken,
  verifyOtpHash,
  verifyPassword,
} from '../utils/crypto.ts';
import { buildOtpEmailHtml, sendEmail } from '../services/emailService.ts';
import { logAuditEvent } from '../services/auditService.ts';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again shortly.' },
});

const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification requests. Please wait a few minutes.' },
});

const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
    email: z.string().trim().email('Please enter a valid email address').max(120),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
      .regex(/[a-z]/, 'Password must include at least one lowercase letter')
      .regex(/[0-9]/, 'Password must include at least one number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  rememberMe: z.boolean().optional().default(false),
});

const verifyOtpSchema = z.object({
  email: z.string().trim().email(),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit number'),
});

function createSessionAndSetCookie(
  res: Response,
  userId: number,
  rememberMe: boolean,
  ipAddress: string | null,
  userAgent: string | null
): void {
  const db = getDb();
  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const ttlMs = (rememberMe ? 7 : 1) * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  db.prepare(
    `INSERT INTO sessions (user_id, token_hash, remember_me, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, tokenHash, rememberMe ? 1 : 0, ipAddress, userAgent, expiresAt);

  res.cookie(config.cookieName, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    maxAge: ttlMs,
    path: '/',
  });
}

async function issueOtpForUser(params: {
  userId: number;
  email: string;
  fullName: string;
  purpose: 'SIGNUP' | 'PASSWORD_RESET';
}): Promise<{ deliveredVia: 'SMTP_SES' | 'DEV_MAILBOX'; expiresInSeconds: number }> {
  const db = getDb();
  const normalizedEmail = params.email.toLowerCase();

  // Invalidate any prior unused OTPs for this email & purpose
  db.prepare(
    `UPDATE otp_codes SET used_at = datetime('now')
     WHERE email = ? AND purpose = ? AND used_at IS NULL`
  ).run(normalizedEmail, params.purpose);

  const otp = generateSixDigitOtp();
  const salt = generateSecureToken(16);
  const codeHash = hashOtp(otp, salt);
  const expiresAt = new Date(Date.now() + config.otpExpiryMinutes * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO otp_codes (user_id, email, purpose, code_hash, salt, max_attempts, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(params.userId, normalizedEmail, params.purpose, codeHash, salt, config.otpMaxAttempts, expiresAt);

  const purposeLabel =
    params.purpose === 'SIGNUP' ? 'account email verification' : 'password recovery';

  const delivery = await sendEmail({
    to: normalizedEmail,
    subject: `FIXTRACE Verification Code — ${purposeLabel}`,
    text: `Hello ${params.fullName},\n\nYour FIXTRACE 6-digit verification code for ${purposeLabel} is: ${otp}\n\nThis code expires in ${config.otpExpiryMinutes} minutes and can only be used once.`,
    html: buildOtpEmailHtml({
      recipientName: params.fullName,
      otp,
      purposeLabel,
      expiryMinutes: config.otpExpiryMinutes,
    }),
    purpose: params.purpose === 'SIGNUP' ? 'SIGNUP_OTP' : 'PASSWORD_RESET_OTP',
  });

  return {
    deliveredVia: delivery.deliveredVia,
    expiresInSeconds: config.otpExpiryMinutes * 60,
  };
}

authRouter.get('/providers', (_req, res) => {
  res.json({
    authProvider: config.authProvider,
    cognitoConfigured: Boolean(config.cognito.userPoolId && config.cognito.clientId),
    googleOAuthEnabled: Boolean(config.googleOAuth.clientId),
    sesSmtpConfigured: Boolean(config.smtp.host && config.smtp.user),
    devMailboxEnabled: !config.isProd && !(config.smtp.host && config.smtp.user),
  });
});

authRouter.get('/me', (req, res) => {
  if (!req.user) {
    res.status(401).json({ authenticated: false, user: null });
    return;
  }
  res.json({ authenticated: true, user: req.user });
});

authRouter.post('/signup', authLimiter, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    return;
  }

  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  const existing = db.prepare('SELECT id, is_verified, full_name FROM users WHERE email = ?').get(email) as
    | { id: number; is_verified: number; full_name: string }
    | undefined;

  if (existing && existing.is_verified) {
    res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
    return;
  }

  const passwordHash = hashPassword(parsed.data.password);
  let userId: number;

  if (existing && !existing.is_verified) {
    // Allow re-registering an unverified account cleanly
    db.prepare(
      `UPDATE users SET full_name = ?, password_hash = ?, role = 'CITIZEN', updated_at = datetime('now')
       WHERE id = ?`
    ).run(parsed.data.fullName, passwordHash, existing.id);
    userId = existing.id;
  } else {
    // SECURITY: Public signup ALWAYS creates CITIZEN only — never accepts role from client
    const result = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, is_verified, is_active)
         VALUES (?, ?, ?, 'CITIZEN', 0, 1)`
      )
      .run(parsed.data.fullName, email, passwordHash);
    userId = Number(result.lastInsertRowid);
  }

  try {
    const delivery = await issueOtpForUser({
      userId,
      email,
      fullName: parsed.data.fullName,
      purpose: 'SIGNUP',
    });

    logAuditEvent({
      actorId: userId,
      actorEmail: email,
      actorRole: 'CITIZEN',
      action: 'AUTH_SIGNUP_OTP_ISSUED',
      targetType: 'user',
      targetId: userId,
      details: { deliveredVia: delivery.deliveredVia },
      ipAddress: req.ip || null,
    });

    res.status(201).json({
      message: 'Account created. Please enter the 6-digit verification code sent to your email.',
      email,
      deliveredVia: delivery.deliveredVia,
      expiresInSeconds: delivery.expiresInSeconds,
      resendCooldownSeconds: config.otpResendCooldownSeconds,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send verification email' });
  }
});

authRouter.post('/verify-otp', otpLimiter, (req, res) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid verification input' });
    return;
  }

  const db = getDb();
  const email = parsed.data.email.toLowerCase();

  const record = db
    .prepare(
      `SELECT * FROM otp_codes
       WHERE email = ? AND purpose = 'SIGNUP' AND used_at IS NULL
       ORDER BY id DESC LIMIT 1`
    )
    .get(email) as
    | {
        id: number;
        user_id: number;
        code_hash: string;
        salt: string;
        attempts: number;
        max_attempts: number;
        expires_at: string;
      }
    | undefined;

  if (!record) {
    res.status(400).json({ error: 'No active verification code found. Please request a new code.' });
    return;
  }

  if (new Date(record.expires_at).getTime() < Date.now()) {
    db.prepare("UPDATE otp_codes SET used_at = datetime('now') WHERE id = ?").run(record.id);
    res.status(400).json({ error: 'Verification code has expired (5-minute limit). Please resend a new code.' });
    return;
  }

  if (record.attempts >= record.max_attempts) {
    db.prepare("UPDATE otp_codes SET used_at = datetime('now') WHERE id = ?").run(record.id);
    res.status(429).json({
      error: 'Maximum verification attempts reached. Please request a new verification code.',
    });
    return;
  }

  const valid = verifyOtpHash(parsed.data.otp, record.salt, record.code_hash);
  if (!valid) {
    const nextAttempts = record.attempts + 1;
    db.prepare('UPDATE otp_codes SET attempts = ? WHERE id = ?').run(nextAttempts, record.id);
    const remaining = Math.max(0, record.max_attempts - nextAttempts);
    res.status(400).json({
      error:
        remaining > 0
          ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Maximum verification attempts exceeded. Please request a new OTP.',
    });
    return;
  }

  // Mark OTP as single-use consumed & activate user
  db.prepare("UPDATE otp_codes SET used_at = datetime('now') WHERE id = ?").run(record.id);
  db.prepare("UPDATE users SET is_verified = 1, updated_at = datetime('now') WHERE id = ?").run(
    record.user_id
  );

  const user = db
    .prepare(
      'SELECT id, full_name, email, role, department, is_verified, is_active, created_at FROM users WHERE id = ?'
    )
    .get(record.user_id) as {
    id: number;
    full_name: string;
    email: string;
    role: 'CITIZEN' | 'AUTHORITY' | 'ADMIN';
    department: string | null;
    is_verified: number;
    is_active: number;
    created_at: string;
  };

  createSessionAndSetCookie(res, user.id, false, req.ip || null, req.get('user-agent') || null);

  logAuditEvent({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'AUTH_EMAIL_VERIFIED',
    targetType: 'user',
    targetId: user.id,
    ipAddress: req.ip || null,
  });

  res.json({
    message: 'Email verified! Your FIXTRACE account is now active.',
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      department: user.department,
      isVerified: Boolean(user.is_verified),
      isActive: Boolean(user.is_active),
      createdAt: user.created_at,
    },
  });
});

authRouter.post('/resend-otp', otpLimiter, async (req, res) => {
  const schema = z.object({
    email: z.string().trim().email(),
    purpose: z.enum(['SIGNUP', 'PASSWORD_RESET']).optional().default('SIGNUP'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email is required' });
    return;
  }

  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  const user = db
    .prepare('SELECT id, full_name, is_verified FROM users WHERE email = ?')
    .get(email) as { id: number; full_name: string; is_verified: number } | undefined;

  if (!user) {
    res.status(404).json({ error: 'Account not found for this email.' });
    return;
  }

  if (parsed.data.purpose === 'SIGNUP' && user.is_verified) {
    res.status(400).json({ error: 'This account is already verified. Please log in.' });
    return;
  }

  const latestOtp = db
    .prepare(
      `SELECT created_at FROM otp_codes
       WHERE email = ? AND purpose = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(email, parsed.data.purpose) as { created_at: string } | undefined;

  if (latestOtp) {
    const elapsedSec = Math.floor((Date.now() - new Date(`${latestOtp.created_at}Z`).getTime()) / 1000);
    if (elapsedSec >= 0 && elapsedSec < config.otpResendCooldownSeconds) {
      const wait = config.otpResendCooldownSeconds - elapsedSec;
      res.status(429).json({
        error: `Please wait ${wait} seconds before requesting another OTP.`,
        retryAfterSeconds: wait,
      });
      return;
    }
  }

  const delivery = await issueOtpForUser({
    userId: user.id,
    email,
    fullName: user.full_name,
    purpose: parsed.data.purpose,
  });

  res.json({
    message: 'A fresh 6-digit verification code has been sent.',
    deliveredVia: delivery.deliveredVia,
    resendCooldownSeconds: config.otpResendCooldownSeconds,
  });
});

authRouter.post('/change-unverified-email', otpLimiter, async (req, res) => {
  const schema = z.object({
    currentEmail: z.string().trim().email(),
    newEmail: z.string().trim().email(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid current and new email addresses.' });
    return;
  }

  const db = getDb();
  const currentEmail = parsed.data.currentEmail.toLowerCase();
  const newEmail = parsed.data.newEmail.toLowerCase();

  if (currentEmail === newEmail) {
    res.status(400).json({ error: 'New email must be different from the current email.' });
    return;
  }

  const user = db
    .prepare('SELECT id, full_name, is_verified FROM users WHERE email = ?')
    .get(currentEmail) as { id: number; full_name: string; is_verified: number } | undefined;

  if (!user || user.is_verified) {
    res.status(400).json({ error: 'Pending unverified account not found.' });
    return;
  }

  const conflict = db.prepare('SELECT id FROM users WHERE email = ?').get(newEmail);
  if (conflict) {
    res.status(409).json({ error: 'That email address is already registered.' });
    return;
  }

  db.prepare("UPDATE otp_codes SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL").run(
    user.id
  );
  db.prepare("UPDATE users SET email = ?, updated_at = datetime('now') WHERE id = ?").run(
    newEmail,
    user.id
  );

  const delivery = await issueOtpForUser({
    userId: user.id,
    email: newEmail,
    fullName: user.full_name,
    purpose: 'SIGNUP',
  });

  res.json({
    message: 'Email updated. A new verification code has been sent to your updated address.',
    email: newEmail,
    deliveredVia: delivery.deliveredVia,
    resendCooldownSeconds: config.otpResendCooldownSeconds,
  });
});

authRouter.post('/login', authLimiter, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }

  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  const user = db
    .prepare(
      `SELECT id, full_name, email, password_hash, role, department, is_verified, is_active, created_at
       FROM users WHERE email = ?`
    )
    .get(email) as
    | {
        id: number;
        full_name: string;
        email: string;
        password_hash: string;
        role: 'CITIZEN' | 'AUTHORITY' | 'ADMIN';
        department: string | null;
        is_verified: number;
        is_active: number;
        created_at: string;
      }
    | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    logAuditEvent({
      actorEmail: email,
      action: 'AUTH_LOGIN_FAILED',
      details: { reason: 'invalid_credentials' },
      ipAddress: req.ip || null,
    });
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (!user.is_verified) {
    res.status(403).json({
      error: 'Please verify your email address before logging in.',
      code: 'EMAIL_NOT_VERIFIED',
      email: user.email,
    });
    return;
  }

  if (!user.is_active) {
    res.status(403).json({ error: 'Your account has been suspended. Please contact an administrator.' });
    return;
  }

  createSessionAndSetCookie(
    res,
    user.id,
    parsed.data.rememberMe,
    req.ip || null,
    req.get('user-agent') || null
  );

  logAuditEvent({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'AUTH_LOGIN_SUCCESS',
    targetType: 'user',
    targetId: user.id,
    ipAddress: req.ip || null,
  });

  res.json({
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      department: user.department,
      isVerified: Boolean(user.is_verified),
      isActive: Boolean(user.is_active),
      createdAt: user.created_at,
    },
  });
});

authRouter.post('/logout', requireAuth, (req, res) => {
  const db = getDb();
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
  }
  logAuditEvent({
    actorId: req.user?.id,
    actorEmail: req.user?.email,
    actorRole: req.user?.role,
    action: 'AUTH_LOGOUT',
    ipAddress: req.ip || null,
  });
  res.clearCookie(config.cookieName, { path: '/' });
  res.json({ message: 'Logged out securely.' });
});

authRouter.post('/forgot-password', otpLimiter, async (req, res) => {
  const schema = z.object({ email: z.string().trim().email() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  const user = db.prepare('SELECT id, full_name, is_verified FROM users WHERE email = ?').get(email) as
    | { id: number; full_name: string; is_verified: number }
    | undefined;

  let deliveredVia: 'SMTP_SES' | 'DEV_MAILBOX' = 'DEV_MAILBOX';
  if (user && user.is_verified) {
    const resDelivery = await issueOtpForUser({
      userId: user.id,
      email,
      fullName: user.full_name,
      purpose: 'PASSWORD_RESET',
    });
    deliveredVia = resDelivery.deliveredVia;
    logAuditEvent({
      actorId: user.id,
      actorEmail: email,
      action: 'AUTH_PASSWORD_RESET_OTP_ISSUED',
      ipAddress: req.ip || null,
    });
  }

  // Always return generic success message to prevent account enumeration
  res.json({
    message: 'If an account matches this email, a 6-digit password recovery code has been sent.',
    deliveredVia,
    resendCooldownSeconds: config.otpResendCooldownSeconds,
  });
});

authRouter.post('/reset-password', otpLimiter, (req, res) => {
  const schema = z
    .object({
      email: z.string().trim().email(),
      otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
      newPassword: z
        .string()
        .min(8, 'Password must be at least 8 characters')
        .regex(/[A-Z]/, 'Must contain an uppercase letter')
        .regex(/[a-z]/, 'Must contain a lowercase letter')
        .regex(/[0-9]/, 'Must contain a number'),
      confirmPassword: z.string(),
    })
    .refine((d) => d.newPassword === d.confirmPassword, {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password reset input' });
    return;
  }

  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  const record = db
    .prepare(
      `SELECT * FROM otp_codes
       WHERE email = ? AND purpose = 'PASSWORD_RESET' AND used_at IS NULL
       ORDER BY id DESC LIMIT 1`
    )
    .get(email) as
    | {
        id: number;
        user_id: number;
        code_hash: string;
        salt: string;
        attempts: number;
        max_attempts: number;
        expires_at: string;
      }
    | undefined;

  if (!record || new Date(record.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Invalid or expired recovery code. Please request a new code.' });
    return;
  }

  if (record.attempts >= record.max_attempts) {
    db.prepare("UPDATE otp_codes SET used_at = datetime('now') WHERE id = ?").run(record.id);
    res.status(429).json({ error: 'Maximum recovery attempts exceeded. Request a new code.' });
    return;
  }

  if (!verifyOtpHash(parsed.data.otp, record.salt, record.code_hash)) {
    db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').run(record.id);
    res.status(400).json({ error: 'Incorrect verification code.' });
    return;
  }

  const newHash = hashPassword(parsed.data.newPassword);
  db.prepare("UPDATE otp_codes SET used_at = datetime('now') WHERE id = ?").run(record.id);
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
    newHash,
    record.user_id
  );
  // Revoke all active sessions on password reset
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(record.user_id);

  logAuditEvent({
    actorId: record.user_id,
    actorEmail: email,
    action: 'AUTH_PASSWORD_RESET_COMPLETED',
    targetType: 'user',
    targetId: record.user_id,
    ipAddress: req.ip || null,
  });

  res.json({ message: 'Password updated successfully. You can now sign in with your new password.' });
});

authRouter.post('/accept-invite', authLimiter, (req, res) => {
  const schema = z.object({
    token: z.string().min(16),
    fullName: z.string().trim().min(2).max(80),
    password: z
      .string()
      .min(8)
      .regex(/[A-Z]/)
      .regex(/[a-z]/)
      .regex(/[0-9]/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid invitation registration data.' });
    return;
  }

  const db = getDb();
  const tokenHash = hashToken(parsed.data.token);
  const invite = db
    .prepare(
      `SELECT * FROM role_invitations WHERE token_hash = ? AND accepted_at IS NULL`
    )
    .get(tokenHash) as
    | {
        id: number;
        email: string;
        role: 'AUTHORITY' | 'ADMIN';
        department: string | null;
        expires_at: string;
      }
    | undefined;

  if (!invite || new Date(invite.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'This invitation link is invalid or has expired.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(invite.email) as
    | { id: number }
    | undefined;
  const pwdHash = hashPassword(parsed.data.password);
  let userId: number;

  if (existing) {
    db.prepare(
      `UPDATE users SET full_name = ?, password_hash = ?, role = ?, department = ?, is_verified = 1, is_active = 1, updated_at = datetime('now')
       WHERE id = ?`
    ).run(parsed.data.fullName, pwdHash, invite.role, invite.department, existing.id);
    userId = existing.id;
  } else {
    const r = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, department, is_verified, is_active)
         VALUES (?, ?, ?, ?, ?, 1, 1)`
      )
      .run(parsed.data.fullName, invite.email, pwdHash, invite.role, invite.department);
    userId = Number(r.lastInsertRowid);
  }

  db.prepare("UPDATE role_invitations SET accepted_at = datetime('now') WHERE id = ?").run(invite.id);
  createSessionAndSetCookie(res, userId, false, req.ip || null, req.get('user-agent') || null);

  logAuditEvent({
    actorId: userId,
    actorEmail: invite.email,
    actorRole: invite.role,
    action: 'ROLE_INVITATION_ACCEPTED',
    targetType: 'invitation',
    targetId: invite.id,
    details: { role: invite.role, department: invite.department },
    ipAddress: req.ip || null,
  });

  res.json({
    message: `Account activated with ${invite.role} privileges.`,
    role: invite.role,
  });
});

// Local development email preview (strictly disabled in production or when SMTP/SES is active)
authRouter.get('/dev-mailbox', (req, res) => {
  if (config.isProd || (config.smtp.host && config.smtp.user)) {
    res.status(404).json({ error: 'Not available in production' });
    return;
  }
  const email = String(req.query.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Email query parameter is required' });
    return;
  }
  const db = getDb();
  const messages = db
    .prepare(
      `SELECT id, recipient, subject, body_text, purpose, created_at
       FROM dev_email_outbox
       WHERE recipient = ?
       ORDER BY id DESC LIMIT 5`
    )
    .all(email);
  res.json({
    notice: 'Development local inbox only — configure AWS SES / SMTP in .env for live email delivery.',
    messages,
  });
});
