import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  CheckCircle2,
  Copy,
  KeyRound,
  Settings,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { apiFetch, formatDateTime } from '../lib/api';
import { DEPARTMENTS, type UserProfile, type UserRole } from '../../shared/types';

interface AdminOverview {
  issueMetrics: {
    total: number;
    verified: number;
    rejected: number;
    reopened: number;
    active: number;
    recurring: number;
    avgPriority: number;
  };
  userMetrics: {
    totalUsers: number;
    citizens: number;
    authorities: number;
    admins: number;
  };
  categoryDistribution: Array<{ category: string; label: string; count: number }>;
  statusDistribution: Array<{ status: string; count: number }>;
  departmentPerformance: Array<{
    department: string;
    total: number;
    verified: number;
    recurring: number;
    avgPriority: number;
  }>;
}

interface AuditLogEntry {
  id: number;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export const AdminConsolePage: React.FC = () => {
  const [tab, setTab] = useState<'analytics' | 'users' | 'settings' | 'audit'>('analytics');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'AUTHORITY' | 'ADMIN'>('AUTHORITY');
  const [inviteDept, setInviteDept] = useState(DEPARTMENTS[0]);
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [ov, us, st, au] = await Promise.all([
        apiFetch<AdminOverview>('/api/admin/overview'),
        apiFetch<{ users: UserProfile[] }>('/api/admin/users'),
        apiFetch<{ settings: Array<{ key: string; value: string }> }>('/api/admin/settings'),
        apiFetch<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs'),
      ]);
      setOverview(ov);
      setUsers(us.users);
      const map: Record<string, string> = {};
      st.settings.forEach((s) => {
        map[s.key] = s.value;
      });
      setSettings(map);
      setAuditLogs(au.logs);
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleUpdateUser = async (
    id: number,
    patch: { role?: UserRole; department?: string | null; isActive?: boolean }
  ) => {
    setMsg(null);
    await apiFetch(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setMsg('User role/status updated and recorded in Security Audit Logs.');
    await loadAll();
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await apiFetch<{ inviteUrl: string; email: string; role: string }>(
      '/api/admin/invitations',
      {
        method: 'POST',
        body: JSON.stringify({
          email: inviteEmail,
          role: inviteRole,
          department: inviteRole === 'AUTHORITY' ? inviteDept : 'Civic Command & Governance',
        }),
      }
    );
    setGeneratedInviteUrl(res.inviteUrl);
    setInviteEmail('');
    setMsg(`Secure single-use ${res.role} invitation issued for ${res.email}.`);
    await loadAll();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
    setMsg('Platform-wide intelligence thresholds saved.');
    await loadAll();
  };

  return (
    <AppLayout>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-red-400">
            <ShieldAlert className="h-3.5 w-3.5" />
            Administrator Governance Console
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">FIXTRACE Platform Administration</h1>
          <p className="mt-1 text-xs text-slate-400">
            Monitor city-wide analytics, manage role-based access &amp; official invitations, tune intelligence thresholds, and audit every security event.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-[#111827] p-1">
          {[
            { id: 'analytics', label: 'Analytics', icon: Activity },
            { id: 'users', label: 'Users & Invites', icon: Users },
            { id: 'settings', label: 'Settings', icon: Settings },
            { id: 'audit', label: 'Audit Logs', icon: KeyRound },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === t.id
                    ? 'bg-[#38BDF8] text-[#06101F]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {msg && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* TAB 1: ANALYTICS */}
      {tab === 'analytics' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <div className="ft-card p-4">
              <div className="text-xs text-slate-400">Total Complaints</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-white">
                {overview.issueMetrics.total}
              </div>
            </div>
            <div className="ft-card p-4">
              <div className="text-xs text-slate-400">Active Open</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-[#38BDF8]">
                {overview.issueMetrics.active}
              </div>
            </div>
            <div className="ft-card p-4">
              <div className="text-xs text-slate-400">Verified Repairs</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-400">
                {overview.issueMetrics.verified}
              </div>
            </div>
            <div className="ft-card p-4">
              <div className="text-xs text-slate-400">Recurring Alerts</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-[#F59E0B]">
                {overview.issueMetrics.recurring}
              </div>
            </div>
            <div className="ft-card p-4">
              <div className="text-xs text-slate-400">Registered Users</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-white">
                {overview.userMetrics.totalUsers}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500">
                {overview.userMetrics.citizens} Cit · {overview.userMetrics.authorities} Auth ·{' '}
                {overview.userMetrics.admins} Adm
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="ft-card p-5">
              <h2 className="mb-4 text-sm font-semibold text-white">Complaints by Category</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.categoryDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111827',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#38BDF8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="ft-card p-5">
              <h2 className="mb-4 text-sm font-semibold text-white">Department Accountability Matrix</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-[11px] text-slate-400">
                    <tr>
                      <th className="py-2">Department</th>
                      <th className="py-2 text-right">Total</th>
                      <th className="py-2 text-right">Verified</th>
                      <th className="py-2 text-right">Recurring</th>
                      <th className="py-2 text-right">Avg Prio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {overview.departmentPerformance.map((d) => (
                      <tr key={d.department}>
                        <td className="py-2.5 font-medium text-slate-200">{d.department}</td>
                        <td className="py-2.5 text-right font-mono">{d.total}</td>
                        <td className="py-2.5 text-right font-mono text-emerald-400">{d.verified}</td>
                        <td className="py-2.5 text-right font-mono text-amber-300">{d.recurring}</td>
                        <td className="py-2.5 text-right font-mono text-[#38BDF8]">{d.avgPriority}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USERS & SECURE ROLE INVITATIONS */}
      {tab === 'users' && (
        <div className="space-y-6">
          {/* Issue Authority/Admin Invitation */}
          <form onSubmit={handleCreateInvite} className="ft-card p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <UserPlus className="h-4 w-4 text-[#38BDF8]" />
              Issue Secure Authority / Admin Invitation
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Public users can never self-assign Authority or Admin roles. Generate a signed, single-use 72-hour invitation token bound to an official email address.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="official@city.gov"
                className="ft-input text-xs"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'AUTHORITY' | 'ADMIN')}
                className="ft-input text-xs"
              >
                <option value="AUTHORITY" className="bg-[#0B1020]">AUTHORITY Role</option>
                <option value="ADMIN" className="bg-[#0B1020]">ADMIN Role</option>
              </select>
              <select
                value={inviteDept}
                onChange={(e) => setInviteDept(e.target.value)}
                className="ft-input text-xs"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d} className="bg-[#0B1020]">
                    {d}
                  </option>
                ))}
              </select>
              <button type="submit" className="ft-btn-primary text-xs">
                Generate Invite Link
              </button>
            </div>

            {generatedInviteUrl && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#38BDF8]/35 bg-[#0B1020] p-3">
                <code className="truncate text-[11px] text-[#38BDF8]">{generatedInviteUrl}</code>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(generatedInviteUrl)}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-700"
                >
                  <Copy className="h-3 w-3" /> Copy Link
                </button>
              </div>
            )}
          </form>

          {/* Users Table */}
          <div className="ft-card overflow-hidden p-5">
            <h2 className="mb-4 text-sm font-semibold text-white">User Directory &amp; Role Management</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-[11px] text-slate-400">
                  <tr>
                    <th className="py-2">User</th>
                    <th className="py-2">Role</th>
                    <th className="py-2">Department</th>
                    <th className="py-2">Verified</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3">
                        <div className="font-semibold text-white">{u.fullName}</div>
                        <div className="text-[11px] text-slate-400">{u.email}</div>
                      </td>
                      <td className="py-3">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            void handleUpdateUser(u.id, { role: e.target.value as UserRole })
                          }
                          className="rounded-lg border border-slate-700 bg-[#0B1020] px-2 py-1 text-xs text-white"
                        >
                          <option value="CITIZEN">CITIZEN</option>
                          <option value="AUTHORITY">AUTHORITY</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      </td>
                      <td className="py-3">
                        <select
                          value={u.department || ''}
                          onChange={(e) =>
                            void handleUpdateUser(u.id, { department: e.target.value || null })
                          }
                          className="rounded-lg border border-slate-700 bg-[#0B1020] px-2 py-1 text-xs text-slate-200"
                        >
                          <option value="">None</option>
                          {DEPARTMENTS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3">
                        <span
                          className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                            u.isVerified
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {u.isVerified ? 'OTP VERIFIED' : 'PENDING'}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleUpdateUser(u.id, { isActive: !u.isActive })}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            u.isActive
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:border-red-500/40 hover:text-red-300'
                              : 'border-red-500/35 bg-red-500/10 text-red-300'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Suspended'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PLATFORM SETTINGS */}
      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="ft-card max-w-2xl space-y-4 p-6">
          <h2 className="text-base font-semibold text-white">Platform-Wide Intelligence Settings</h2>
          <p className="text-xs text-slate-400">
            Adjust spatial duplicate matching radius, recurring hotspot memory radius, location privacy fuzzing, and SLA escalation thresholds.
          </p>

          {Object.entries(settings).map(([key, value]) => (
            <div key={key} className="grid items-center gap-2 sm:grid-cols-2">
              <label className="font-mono text-xs text-slate-300">{key}</label>
              <input
                type="text"
                value={value}
                onChange={(e) => setSettings((prev) => ({ ...prev, [key]: e.target.value }))}
                className="ft-input py-2 font-mono text-xs"
              />
            </div>
          ))}

          <button type="submit" className="ft-btn-primary text-xs">
            Save Platform Settings
          </button>
        </form>
      )}

      {/* TAB 4: SECURITY & ACTIVITY AUDIT LOGS */}
      {tab === 'audit' && (
        <div className="ft-card overflow-hidden p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Immutable Security &amp; Governance Audit Logs</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-[11px] text-slate-400">
                <tr>
                  <th className="py-2">Timestamp</th>
                  <th className="py-2">Action</th>
                  <th className="py-2">Actor</th>
                  <th className="py-2">Target</th>
                  <th className="py-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap py-2.5 font-mono text-[11px] text-slate-400">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] font-semibold text-[#38BDF8]">
                      {log.action}
                    </td>
                    <td className="py-2.5 text-slate-200">
                      {log.actorEmail || 'System'}{' '}
                      {log.actorRole && (
                        <span className="ml-1 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] text-slate-400">
                          {log.actorRole}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-slate-300">
                      {log.targetType ? `${log.targetType}:${log.targetId}` : '—'}
                    </td>
                    <td className="max-w-xs truncate py-2.5 font-mono text-[10px] text-slate-400">
                      {log.details ? JSON.stringify(log.details) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AppLayout>
  );
};
