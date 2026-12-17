import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

export const config = {
  isProd,
  port: Number(process.env.PORT || 4000),
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  databasePath: path.resolve(process.cwd(), process.env.DATABASE_PATH || './data/fixtrace.db'),
  uploadsDir: path.resolve(process.cwd(), './data/uploads'),
  sessionSecret: process.env.SESSION_SECRET || 'fixtrace-dev-session-secret-change-in-production',
  otpPepper: process.env.OTP_PEPPER || 'fixtrace-dev-otp-pepper-change-in-production',
  cookieName: 'fixtrace_session',
  otpExpiryMinutes: 5,
  otpResendCooldownSeconds: 60,
  otpMaxAttempts: 5,
  authProvider: process.env.AUTH_PROVIDER || (process.env.COGNITO_USER_POOL_ID ? 'cognito' : 'local'),
  cognito: {
    region: process.env.AWS_REGION || '',
    userPoolId: process.env.COGNITO_USER_POOL_ID || '',
    clientId: process.env.COGNITO_CLIENT_ID || '',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'FIXTRACE Civic Intelligence <no-reply@fixtrace.city>',
  },
  googleOAuth: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  },
  ai: {
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
  },
};
