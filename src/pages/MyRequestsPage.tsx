import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Flame, MapPin, PlusCircle, Search } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import {
  CategoryPill,
  PriorityBadge,
  StatusBadge,
  VerificationBadge,
} from '../components/StatusBadge';
import { apiFetch, formatDateTime, formatShortDate } from '../lib/api';
import { STATUS_META, type IssueStatus, type IssueSummary } from '../../shared/types';

export const MyRequestsPage: React.FC = () => {
  const [issues, setIssues] = useState<IssueSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const params = new URLSearchParams({ mine: 'true' });
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (search.trim()) params.set('search', search.trim());

    setLoading(true);
    apiFetch<{ issues: IssueSummary[] }>(`/api/issues?${params.toString()}`)
      .then((res) => setIssues(res.issues))
      .catch(() => setIssues([]))
      .finally(() => setLoading(false));
  }, [statusFilter, search]);

  return (
    <AppLayout>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#38BDF8]">
            Citizen Request Tracker
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">My Requests</h1>
          <p className="mt-1 text-xs text-slate-400">
            Track acceptance, mandatory rejection reasons, department progress, and repair verification for every report you filed.
          </p>
        </div>
        <Link to="/report" className="ft-btn-primary text-xs sm:text-sm">
          <PlusCircle className="h-4 w-4" />
          Report New Issue
        </Link>
      </div>

      {/* Filters */}
      <div className="ft-card mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by FX-2026 ID, title, street, or area..."
            className="ft-input pl-9 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="ft-input sm:w-56 text-xs"
        >
          <option value="ALL" className="bg-[#0B1020]">All 10 Statuses</option>
          {(Object.keys(STATUS_META) as IssueStatus[]).map((st) => (
            <option key={st} value={st} className="bg-[#0B1020]">
              {STATUS_META[st].label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="ft-card py-14 text-center text-xs text-slate-400">Loading your requests…</div>
      ) : issues.length === 0 ? (
        <div className="ft-card py-14 text-center">
          <p className="text-sm font-medium text-slate-200">No matching requests found.</p>
          <p className="mt-1 text-xs text-slate-400">
            Submit a civic infrastructure issue to start tracking its lifecycle in FIXTRACE memory.
          </p>
          <Link to="/report" className="ft-btn-primary mt-4 text-xs">
            Report an Issue
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {issues.map((issue) => (
            <div key={issue.id} className="ft-card ft-card-hover p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#38BDF8]">
                      {issue.fixtraceId}
                    </span>
                    <StatusBadge status={issue.status} />
                    <VerificationBadge state={issue.verificationState} />
                    <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} />
                    {issue.recurrenceCount > 1 && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                        <Flame className="h-3 w-3" />
                        Occurrence #{issue.recurrenceCount}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 text-base font-semibold text-white">{issue.title}</h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <CategoryPill category={issue.category} />
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-500" />
                      {issue.address}
                    </span>
                  </div>
                </div>

                <div className="text-right font-mono text-[11px] text-slate-400">
                  <div>Submitted: {formatShortDate(issue.createdAt)}</div>
                  <div className="mt-0.5 text-slate-500">
                    Updated: {formatDateTime(issue.updatedAt)}
                  </div>
                </div>
              </div>

              {issue.status === 'REJECTED' && issue.rejectionReason && (
                <div className="mt-3.5 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200">
                  <strong className="text-red-300">Mandatory Authority Rejection Reason: </strong>
                  {issue.rejectionReason}
                </div>
              )}

              {issue.status !== 'REJECTED' && issue.authorityResponse && (
                <div className="mt-3.5 rounded-xl border border-slate-800 bg-[#0B1020]/70 p-3 text-xs text-slate-300">
                  <strong className="text-slate-100">Authority Response: </strong>
                  {issue.authorityResponse}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3.5">
                <div className="text-xs text-slate-400">
                  Department:{' '}
                  <span className="font-medium text-slate-200">
                    {issue.assignedDepartment || 'Pending assignment'}
                  </span>{' '}
                  · {issue.supportersCount} supporters · {issue.evidenceCount} photo(s)
                </div>

                <Link
                  to={`/issues/${issue.fixtraceId}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-3.5 py-1.5 text-xs font-semibold text-[#38BDF8] transition hover:bg-[#38BDF8]/20"
                >
                  {issue.status === 'VERIFICATION_PENDING'
                    ? 'Verify Completed Repair'
                    : issue.status === 'REJECTED'
                      ? 'Submit Evidence / Reconsider'
                      : 'View Full Activity Timeline'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
};
