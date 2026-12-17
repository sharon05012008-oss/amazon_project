import nodemailer from 'nodemailer';
import { config } from '../config.ts';
import { getDb } from '../db/database.ts';

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
  purpose: 'SIGNUP_OTP' | 'PASSWORD_RESET_OTP' | 'NOTIFICATION' | 'INVITATION';
}

export interface EmailDeliveryResult {
  deliveredVia: 'SMTP_SES' | 'DEV_MAILBOX';
}

function hasSmtpConfigured(): boolean {
  return Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);
}

export async function sendEmail(payload: EmailPayload): Promise<EmailDeliveryResult> {
  if (hasSmtpConfigured()) {
    const transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
    });

    await transporter.sendMail({
      from: config.smtp.from,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });

    return { deliveredVia: 'SMTP_SES' };
  }

  // In production without SMTP/SES configured, refuse to silently drop or expose OTPs
  if (config.isProd) {
    throw new Error('Email delivery service (Amazon SES / SMTP) is not configured for production.');
  }

  // Local development / hackathon mailbox — persisted server-side, never printed to stdout or API response
  const db = getDb();
  db.prepare(
    `INSERT INTO dev_email_outbox (recipient, subject, body_text, body_html, purpose)
     VALUES (?, ?, ?, ?, ?)`
  ).run(payload.to.toLowerCase(), payload.subject, payload.text, payload.html, payload.purpose);

  return { deliveredVia: 'DEV_MAILBOX' };
}

export function buildOtpEmailHtml(params: {
  recipientName: string;
  otp: string;
  purposeLabel: string;
  expiryMinutes: number;
}): string {
  return `
    <div style="font-family: Inter, -apple-system, sans-serif; background:#0B1020; color:#F8FAFC; padding:32px; border-radius:12px; max-width:520px;">
      <div style="font-size:18px; font-weight:800; letter-spacing:0.14em; color:#F8FAFC; margin-bottom:4px;">
        FIX<span style="color:#38BDF8;">TRACE</span>
      </div>
      <div style="font-size:11px; letter-spacing:0.18em; color:#94A3B8; margin-bottom:24px;">
        THE CITY THAT NEVER FORGETS
      </div>
      <p style="font-size:14px; color:#CBD5E1;">Hello ${params.recipientName},</p>
      <p style="font-size:14px; color:#CBD5E1; line-height:1.6;">
        Use the single-use verification code below to complete your <strong>${params.purposeLabel}</strong> on FIXTRACE.
      </p>
      <div style="margin:24px 0; padding:18px; background:#172033; border:1px solid rgba(56,189,248,0.35); border-radius:10px; text-align:center;">
        <div style="font-family:monospace; font-size:32px; font-weight:700; letter-spacing:0.32em; color:#38BDF8;">
          ${params.otp}
        </div>
      </div>
      <p style="font-size:12px; color:#94A3B8; line-height:1.5;">
        This code expires in <strong>${params.expiryMinutes} minutes</strong> and can only be used once. If you did not request this, you can safely ignore this message.
      </p>
    </div>
  `;
}
