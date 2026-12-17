import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Inbox,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import type { UserProfile } from '../../shared/types';

/* ============================================================================
   Shared Auth Shell & Local Dev Mailbox Inspector (dev-only when SMTP unset)
============================================================================ */
const AuthShell: React.FC<{
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => (
  <div className="flex min-h-screen flex-col justify-center bg-[#0B1020] px-4 py-10 ft-grid-bg">
    <div className="mx-auto w-full max-w-md">
      <div className="mb-7 flex flex-col items-center text-center">
        <Link to="/">
          <BrandLogo size="md" showTagline />
        </Link>
      </div>
      <div className="ft-card p-6 sm:p-8">
        <h1 className="text-xl font-bold text-white">{title}</h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
      <div className="mt-5 text-center text-xs text-slate-500">
        <Link to="/" className="inline-flex items-center gap-1 hover:text-[#38BDF8]">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to FIXTRACE Home
        </Link>
      </div>
    </div>
  </div>
);

interface DevMailMessage {
  id: number;
  recipient: string;
  subject: string;
  body_text: string;
  created_at: string;
}

const DevMailboxPanel: React.FC<{ email: string }> = ({ email }) => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<DevMailMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const loadMail = async () => {
    if (!email) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ messages: DevMailMessage[] }>(
        `/api/auth/dev-mailbox?email=${encodeURIComponent(email)}`
      );
      setMessages(res.messages);
      setUnavailable(false);
    } catch {
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void loadMail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, email]);

  if (unavailable) return null;

  return (
    <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/8 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-semibold text-amber-300">
          <Inbox className="h-3.5 w-3.5" />
          Local Demo Email Outbox (SMTP/SES Dev Mode)
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            if (!open) void loadMail();
          }}
          className="text-[11px] font-semibold text-[#38BDF8] hover:underline"
        >
          {open ? 'Hide' : 'Open Inbox'}
        </button>
      </div>
      {open && (
        <div className="mt-2.5 space-y-2 border-t border-amber-500/20 pt-2.5">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span>Mailbox for {email}</span>
            <button
              type="button"
              onClick={loadMail}
              className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
          {messages.length === 0 ? (
            <div className="text-[11px] text-slate-400">No messages captured yet.</div>
          ) : (
            messages.slice(0, 2).map((m) => (
              <div
                key={m.id}
                className="rounded-lg border border-slate-700/80 bg-[#0B1020] p-2.5 text-[11px]"
              >
                <div className="font-semibold text-slate-200">{m.subject}</div>
                <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] text-sky-300">
                  {m.body_text}
                </pre>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   1. SIGN UP PAGE
============================================================================ */
export const SignupPage: React.FC = () => {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const checks = {
    len: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    num: /[0-9]/.test(password),
    match: password.length > 0 && password === confirmPassword,
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ email: string; deliveredVia: string }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, password, confirmPassword }),
      });
      navigate(`/verify-email?email=${encodeURIComponent(res.email)}&via=${res.deliveredVia}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create Citizen Account"
      subtitle="Join FIXTRACE to report infrastructure issues, verify repairs, and track municipal accountability."
    >
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Full Name</label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Ananya Sharma"
              className="ft-input pl-9"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Email Address</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="ft-input pl-9"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Password</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type={showPwd ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 chars, upper, lower & number"
              className="ft-input pl-9 pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              aria-label="Toggle password visibility"
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Confirm Password</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type={showPwd ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="ft-input pl-9"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-[#0B1020]/60 p-3 text-[11px]">
          {[
            { ok: checks.len, label: '8+ characters' },
            { ok: checks.upper, label: 'Uppercase (A-Z)' },
            { ok: checks.lower, label: 'Lowercase (a-z)' },
            { ok: checks.num, label: 'Number (0-9)' },
            { ok: checks.match, label: 'Passwords match' },
          ].map((c) => (
            <span
              key={c.label}
              className={`flex items-center gap-1.5 ${c.ok ? 'text-emerald-400' : 'text-slate-500'}`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {c.label}
            </span>
          ))}
        </div>

        <button type="submit" disabled={submitting} className="ft-btn-primary w-full py-2.5 text-sm">
          {submitting ? 'Sending 6-Digit Verification OTP…' : 'Create Account & Verify Email'}
        </button>
      </form>

      <div className="mt-5 rounded-xl border border-slate-800/80 bg-slate-900/50 p-3 text-[11px] text-slate-400">
        <strong className="text-slate-200">Security Policy:</strong> Public registration creates
        verified Citizen accounts only. Authority and Admin roles require administrator invitation.
      </div>

      <p className="mt-5 text-center text-xs text-slate-400">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#38BDF8] hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
};

/* ============================================================================
   2. DEDICATED 6-DIGIT EMAIL OTP VERIFICATION PAGE
============================================================================ */
export const VerifyOtpPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setUser, refreshNotifications } = useAuth();

  const initialEmail = searchParams.get('email') || '';
  const [email, setEmail] = useState(initialEmail);
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [cooldown, setCooldown] = useState(60);
  const [changingEmail, setChangingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(
    'Enter the 6-digit single-use verification code sent to your email (expires in 5 minutes).'
  );
  const [submitting, setSubmitting] = useState(false);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[idx] = '';
      setDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6 && i < cleaned.length; i++) {
        next[i] = cleaned[i];
      }
      setDigits(next);
      const focusIdx = Math.min(5, cleaned.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[idx] = cleaned;
    setDigits(next);
    if (idx < 5) inputRefs.current[idx + 1]?.focus();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const otp = digits.join('');
    if (otp.length !== 6) {
      setError('Please enter all 6 digits of your verification code.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email, otp }),
      });
      setUser(res.user);
      await refreshNotifications();
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    try {
      const res = await apiFetch<{ message: string; resendCooldownSeconds: number }>(
        '/api/auth/resend-otp',
        {
          method: 'POST',
          body: JSON.stringify({ email, purpose: 'SIGNUP' }),
        }
      );
      setStatusMsg(res.message);
      setCooldown(res.resendCooldownSeconds || 60);
      setDigits(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend OTP.');
    }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ email: string; message: string }>(
        '/api/auth/change-unverified-email',
        {
          method: 'POST',
          body: JSON.stringify({ currentEmail: email, newEmail }),
        }
      );
      setEmail(res.email);
      setSearchParams({ email: res.email });
      setStatusMsg(res.message);
      setChangingEmail(false);
      setNewEmail('');
      setCooldown(60);
      setDigits(['', '', '', '', '', '']);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update email address.');
    }
  };

  return (
    <AuthShell
      title="Verify Your Email Address"
      subtitle={`We sent a 6-digit single-use OTP to ${email || 'your email'}.`}
    >
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {statusMsg && !error && (
        <div className="mb-4 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 p-3 text-xs text-sky-200">
          {statusMsg}
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-5">
        {!initialEmail && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Registered Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="ft-input"
              placeholder="you@example.com"
            />
          </div>
        )}

        <div>
          <label className="mb-2 block text-center text-xs font-medium text-slate-300">
            6-Digit Verification Code
          </label>
          <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  inputRefs.current[i] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={d}
                onChange={(e) => handleDigitChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                aria-label={`OTP digit ${i + 1}`}
                className="h-12 rounded-xl border border-slate-700 bg-[#0B1020] text-center font-mono text-xl font-bold text-[#38BDF8] transition focus:border-[#38BDF8] focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/25"
              />
            ))}
          </div>
        </div>

        <button type="submit" disabled={submitting} className="ft-btn-primary w-full py-2.5 text-sm">
          {submitting ? 'Verifying Code…' : 'Verify & Activate Account'}
        </button>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          disabled={cooldown > 0}
          onClick={handleResend}
          className="font-semibold text-[#38BDF8] disabled:cursor-not-allowed disabled:text-slate-500"
        >
          {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend 6-digit OTP'}
        </button>

        <button
          type="button"
          onClick={() => setChangingEmail((v) => !v)}
          className="text-slate-400 hover:text-white"
        >
          {changingEmail ? 'Cancel email edit' : 'Change email address'}
        </button>
      </div>

      {changingEmail && (
        <form onSubmit={handleChangeEmail} className="mt-4 space-y-2.5 rounded-xl border border-slate-800 bg-[#0B1020]/70 p-3.5">
          <label className="block text-xs font-medium text-slate-300">New Email Address</label>
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="corrected@example.com"
            className="ft-input text-xs"
          />
          <button type="submit" className="ft-btn-secondary w-full py-2 text-xs">
            Update Email &amp; Send New OTP
          </button>
        </form>
      )}

      {email && <DevMailboxPanel email={email} />}
    </AuthShell>
  );
};

/* ============================================================================
   3. LOGIN PAGE
============================================================================ */
export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { setUser, refreshNotifications } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    apiFetch<{ googleOAuthEnabled: boolean }>('/api/auth/providers')
      .then((d) => setGoogleEnabled(d.googleOAuthEnabled))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, rememberMe }),
      });
      setUser(res.user);
      await refreshNotifications();
      if (res.user.role === 'ADMIN') navigate('/admin');
      else if (res.user.role === 'AUTHORITY') navigate('/authority');
      else navigate('/dashboard');
    } catch (err) {
      if (err instanceof ApiError && err.data.code === 'EMAIL_NOT_VERIFIED') {
        navigate(`/verify-email?email=${encodeURIComponent(String(err.data.email || email))}`);
        return;
      }
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (eVal: string, pVal: string) => {
    setEmail(eVal);
    setPassword(pVal);
    setError(null);
  };

  return (
    <AuthShell
      title="Sign In to FIXTRACE"
      subtitle="Access your personalized dashboard, track civic requests, or manage authority queues."
    >
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Email Address</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="ft-input pl-9"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">Password</label>
            <Link to="/forgot-password" className="text-xs font-medium text-[#38BDF8] hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type={showPwd ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="ft-input pl-9 pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-slate-700 bg-[#0B1020] accent-[#38BDF8]"
          />
          Remember me on this device (7 days)
        </label>

        <button type="submit" disabled={submitting} className="ft-btn-primary w-full py-2.5 text-sm">
          {submitting ? 'Authenticating…' : 'Sign In'}
        </button>
      </form>

      {googleEnabled && (
        <button
          type="button"
          onClick={() => setError('Redirecting to configured Google OAuth provider…')}
          className="ft-btn-secondary mt-3 w-full py-2.5 text-xs"
        >
          Continue with Google
        </button>
      )}

      {/* Seeded Hackathon Demo Accounts Helper */}
      <div className="mt-6 rounded-xl border border-slate-800 bg-[#0B1020]/70 p-3.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
          <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
          Seeded Role Accounts (Demo Testing)
        </div>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => fillDemo('ananya.sharma@fixtrace.demo', 'Citizen@2026')}
            className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1.5 text-[11px] font-semibold text-sky-300 transition hover:bg-sky-500/20"
          >
            Citizen
          </button>
          <button
            type="button"
            onClick={() => fillDemo('vikram.nair@authority.fixtrace.demo', 'Authority@2026')}
            className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[11px] font-semibold text-amber-300 transition hover:bg-amber-500/20"
          >
            Authority
          </button>
          <button
            type="button"
            onClick={() => fillDemo('admin@fixtrace.demo', 'Admin@2026')}
            className="rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1.5 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/20"
          >
            Admin
          </button>
        </div>
      </div>

      <p className="mt-5 text-center text-xs text-slate-400">
        New to FIXTRACE?{' '}
        <Link to="/signup" className="font-semibold text-[#38BDF8] hover:underline">
          Create a Citizen account
        </Link>
      </p>
    </AuthShell>
  );
};

/* ============================================================================
   4. FORGOT PASSWORD / OTP RECOVERY PAGE
============================================================================ */
export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<'EMAIL' | 'RESET'>('EMAIL');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setInfo(res.message);
      setStep('RESET');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process recovery request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, otp, newPassword, confirmPassword }),
      });
      navigate('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Password Recovery"
      subtitle="Verify your identity with a single-use 6-digit email OTP to set a new password."
    >
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {info && (
        <div className="mb-4 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 p-3 text-xs text-sky-200">
          {info}
        </div>
      )}

      {step === 'EMAIL' ? (
        <form onSubmit={handleRequestCode} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Account Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="ft-input"
            />
          </div>
          <button type="submit" disabled={submitting} className="ft-btn-primary w-full py-2.5 text-sm">
            {submitting ? 'Sending Recovery OTP…' : 'Send 6-Digit Recovery Code'}
          </button>
        </form>
      ) : (
        <>
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">6-Digit OTP</label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="ft-input pl-9 font-mono tracking-widest"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">New Password</label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, upper, lower & number"
                className="ft-input"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="ft-input"
              />
            </div>
            <button type="submit" disabled={submitting} className="ft-btn-primary w-full py-2.5 text-sm">
              {submitting ? 'Updating Password…' : 'Verify OTP & Update Password'}
            </button>
          </form>
          {email && <DevMailboxPanel email={email} />}
        </>
      )}

      <p className="mt-5 text-center text-xs text-slate-400">
        Remembered your password?{' '}
        <Link to="/login" className="font-semibold text-[#38BDF8] hover:underline">
          Back to Login
        </Link>
      </p>
    </AuthShell>
  );
};

/* ============================================================================
   5. ACCEPT ADMIN-ISSUED AUTHORITY / ADMIN INVITATION PAGE
============================================================================ */
export const AcceptInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const token = searchParams.get('token') || '';
  const invitedEmail = searchParams.get('email') || '';

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ role: string }>('/api/auth/accept-invite', {
        method: 'POST',
        body: JSON.stringify({ token, fullName, password }),
      });
      await refreshUser();
      navigate(res.role === 'ADMIN' ? '/admin' : '/authority');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Activate Official FIXTRACE Account"
      subtitle={
        invitedEmail
          ? `Invitation bound to ${invitedEmail}. Set your credentials to activate your role.`
          : 'Complete your administrator-invited account setup.'
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Full Name</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Official full name"
            className="ft-input"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">Set Password</label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min 8 chars, upper, lower & number"
            className="ft-input"
          />
        </div>
        <button type="submit" disabled={submitting || !token} className="ft-btn-primary w-full py-2.5 text-sm">
          {submitting ? 'Activating Account…' : 'Activate Official Account'}
        </button>
      </form>
    </AuthShell>
  );
};
