import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  MapPin,
  PlusCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { CategoryPill, PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateTime } from '../lib/api';
import type { IssueSummary } from '../../shared/types';

interface CitizenDashboardData {
  stats: {
    totalSubmitted: number;
    accepted: number;
    rejected: number;
    pending: number;
    inProgress: number;
    resolved: number;
    verifiedRepairs: number;
    supportedIssues: number;
  };
  recentActivity: IssueSummary[];
}

export const CitizenDashboardPage: React.FC = () => {
  const { user, notifications, unreadCount } = useAuth();
  const [data, setData] = useState<CitizenDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<CitizenDashboardData>('/api/issues/stats/citizen')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const stats = data?.stats;

  const kpiCards = [
    { label: 'Total Submitted', value: stats?.totalSubmitted ?? 0, color: 'text-white', icon: FileText },
    { label: 'Accepted', value: stats?.accepted ?? 0, color: 'text-emerald-300', icon: CheckCircle2 },
    { label: 'Pending Review', value: stats?.pending ?? 0, color: 'text-sky-300', icon: Clock },
    { label: 'In Progress', value: stats?.inProgress ?? 0, color: 'text-amber-300', icon: Flame },
    { label: 'Resolved / Awaiting Proof', value: stats?.resolved ?? 0, color: 'text-teal-300', icon: ShieldCheck },
    { label: 'Verified Repairs', value: stats?.verifiedRepairs ?? 0, color: 'text-emerald-400', icon: CheckCircle2 },
    { label: 'Rejected', value: stats?.rejected ?? 0, color: 'text-red-400', icon: XCircle },
  ];

  return (
    <AppLayout>
      {/* Welcome Banner & Profile */}
      <div className="ft-card relative overflow-hidden p-6">
        <div
          className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, #38BDF8 0%, transparent 70%)' }}
        />
        <div className="relative flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#38BDF8]">
                {user?.role} ACCOUNT · VERIFIED
              </span>
              {user?.department && (
                <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-300">
                  {user.department}
                </span>
              )}
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-white">
              Welcome back, {user?.fullName}
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              {user?.email} · Every issue you report or support is permanently tracked in FIXTRACE city memory.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link to="/report" className="ft-btn-primary text-xs sm:text-sm">
              <PlusCircle className="h-4 w-4" />
              REPORT A NEW ISSUE
            </Link>
            <Link to="/my-requests" className="ft-btn-secondary text-xs sm:text-sm">
              <FileText className="h-4 w-4 text-[#38BDF8]" />
              MY REQUESTS
            </Link>
          </div>
        </div>

        {/* Secondary Prominent Action Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-5 sm:grid-cols-4">
          <Link
            to="/report"
            className="flex items-center justify-between rounded-xl border border-[#38BDF8]/25 bg-[#38BDF8]/8 px-4 py-3 text-xs font-semibold text-[#38BDF8] transition hover:bg-[#38BDF8]/15"
          >
            <span>Report New Issue</span>
            <PlusCircle className="h-4 w-4" />
          </Link>
          <Link
            to="/my-requests"
            className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-[#0B1020]/60 px-4 py-3 text-xs font-semibold text-slate-100 transition hover:border-[#38BDF8]/40"
          >
            <span>My Requests</span>
            <FileText className="h-4 w-4 text-slate-400" />
          </Link>
          <Link
            to="/map"
            className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-[#0B1020]/60 px-4 py-3 text-xs font-semibold text-slate-100 transition hover:border-[#38BDF8]/40"
          >
            <span>Explore Nearby Issues</span>
            <MapPin className="h-4 w-4 text-[#38BDF8]" />
          </Link>
          <Link
            to="/notifications"
            className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-[#0B1020]/60 px-4 py-3 text-xs font-semibold text-slate-100 transition hover:border-[#F59E0B]/45"
          >
            <span>Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}</span>
            <Bell className="h-4 w-4 text-[#F59E0B]" />
          </Link>
        </div>
      </div>

      {/* Dynamic Database-Connected KPI Grid */}
      <div className="mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-7">
        {kpiCards.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="ft-card p-4">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-medium leading-tight">{k.label}</span>
                <Icon className="h-3.5 w-3.5 opacity-70" />
              </div>
              <div className={`mt-2.5 font-mono text-2xl font-bold ${k.color}`}>
                {loading ? '—' : k.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Activity + Recent Notifications Split */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="ft-card p-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
              <div>
                <h2 className="text-base font-semibold text-white">Recent Complaint Activity</h2>
                <p className="text-xs text-slate-400">
                  Issues you reported or supported, ordered by latest authority/verification updates.
                </p>
              </div>
              <Link
                to="/my-requests"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#38BDF8] hover:underline"
              >
                All Requests <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">Loading your issue memory…</div>
            ) : !data || data.recentActivity.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-slate-300">No civic reports submitted yet.</p>
                <Link to="/report" className="ft-btn-primary mt-4 text-xs">
                  Submit Your First Report
                </Link>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {data.recentActivity.map((issue) => (
                  <Link
                    key={issue.id}
                    to={`/issues/${issue.fixtraceId}`}
                    className="block rounded-xl border border-slate-800/90 bg-[#0B1020]/60 p-4 transition hover:border-[#38BDF8]/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#38BDF8]">
                          {issue.fixtraceId}
                        </span>
                        <StatusBadge status={issue.status} />
                        <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} />
                        {issue.recurrenceCount > 1 && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                            <Flame className="h-3 w-3" />
                            {issue.recurrenceCount}x RECURRING
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">
                        {formatDateTime(issue.updatedAt)}
                      </span>
                    </div>

                    <div className="mt-2 text-sm font-semibold text-white">{issue.title}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <CategoryPill category={issue.category} />
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-500" />
                        {issue.area}, {issue.city}
                      </span>
                    </div>

                    {issue.authorityResponse && (
                      <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#111827]/80 px-3 py-2 text-xs text-slate-300">
                        <span className="font-semibold text-slate-200">Latest Authority Note: </span>
                        {issue.authorityResponse}
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Recent Notifications Feed */}
        <div className="lg:col-span-4">
          <div className="ft-card p-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
              <h2 className="text-base font-semibold text-white">Recent Notifications</h2>
              <Link to="/notifications" className="text-xs font-semibold text-[#38BDF8] hover:underline">
                View All
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  All quiet — notifications appear here as authorities review or update your reports.
                </div>
              ) : (
                notifications.slice(0, 6).map((n) => (
                  <Link
                    key={n.id}
                    to={n.fixtraceId ? `/issues/${n.fixtraceId}` : '/notifications'}
                    className={`block rounded-xl border p-3 transition hover:border-[#38BDF8]/40 ${
                      !n.isRead
                        ? 'border-[#38BDF8]/30 bg-[#38BDF8]/8'
                        : 'border-slate-800 bg-[#0B1020]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{n.title}</span>
                      {!n.isRead && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#38BDF8]" />}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{n.message}</p>
                    <div className="mt-1.5 font-mono text-[10px] text-slate-500">
                      {formatDateTime(n.createdAt)}
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
