import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowRight, Clock, Flame, History, MapPin } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { MapLibreMap } from '../components/MapLibreMap';
import { CategoryPill, PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { apiFetch, formatShortDate } from '../lib/api';
import type { IssueCategory, IssueSummary } from '../../shared/types';

interface RecurringDashboardResponse {
  summary: {
    totalHotspots: number;
    totalRecurringReports: number;
    activeRecurringAlerts: number;
    avgRepairLifespanDays: number;
  };
  hotspots: Array<{
    groupId: string;
    area: string;
    city: string;
    address: string;
    category: IssueCategory;
    latitude: number;
    longitude: number;
    occurrenceCount: number;
    highestPriority: number;
    assignedDepartment: string | null;
    avgDaysBetweenRecurrences: number | null;
    firstReportedAt: string;
    lastReportedAt: string;
    latestIssue: IssueSummary;
    occurrences: IssueSummary[];
  }>;
  categoryBreakdown: Array<{ category: string; label: string; count: number }>;
  areaBreakdown: Array<{ area: string; count: number }>;
}

export const RecurringIntelligencePage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<RecurringDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<RecurringDashboardResponse>('/api/issues/recurring')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const markers =
    data?.hotspots.map((h) => ({
      id: h.groupId,
      latitude: h.latitude,
      longitude: h.longitude,
      title: `${h.area} (${h.occurrenceCount}x Recurring)`,
      subtitle: `${h.address} · Avg lifespan ${h.avgDaysBetweenRecurrences ?? '—'}d`,
      fixtraceId: h.latestIssue.fixtraceId,
      recurrenceCount: h.occurrenceCount,
      color: h.occurrenceCount >= 3 ? '#EF4444' : '#F59E0B',
    })) || [];

  return (
    <AppLayout>
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#F59E0B]">
          <Flame className="h-3.5 w-3.5" />
          Signature FIXTRACE Innovation
        </span>
        <h1 className="mt-1 text-2xl font-bold text-white">Recurring Problem Intelligence</h1>
        <p className="mt-1 max-w-3xl text-xs text-slate-400">
          When a previously repaired civic defect returns near the same coordinates, FIXTRACE links it to its historical repair record, calculates recurrence frequency, and exposes chronic infrastructure hotspots.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="ft-card p-5">
          <div className="text-xs text-slate-400">Chronic Hotspots Detected</div>
          <div className="mt-2 font-mono text-3xl font-bold text-[#F59E0B]">
            {loading ? '—' : data?.summary.totalHotspots ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Locations with 2+ linked failures</div>
        </div>
        <div className="ft-card p-5">
          <div className="text-xs text-slate-400">Active Recurrence Alerts</div>
          <div className="mt-2 font-mono text-3xl font-bold text-red-400">
            {loading ? '—' : data?.summary.activeRecurringAlerts ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Unresolved returning failures</div>
        </div>
        <div className="ft-card p-5">
          <div className="text-xs text-slate-400">Linked Historical Reports</div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">
            {loading ? '—' : data?.summary.totalRecurringReports ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Preserved in FIXTRACE memory</div>
        </div>
        <div className="ft-card p-5">
          <div className="text-xs text-slate-400">Avg. Repair Lifespan</div>
          <div className="mt-2 font-mono text-3xl font-bold text-[#38BDF8]">
            {loading ? '—' : `${data?.summary.avgRepairLifespanDays ?? 0}d`}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Mean days before problem returns</div>
        </div>
      </div>

      {/* Hotspot Map + Charts */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="ft-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Recurring Infrastructure Hotspot Map</h2>
              <span className="font-mono text-[11px] text-amber-300">
                {markers.length} Active Cluster{markers.length === 1 ? '' : 's'}
              </span>
            </div>
            <MapLibreMap
              center={[77.6245, 12.956]}
              zoom={12}
              heightClass="h-[360px]"
              markers={markers}
              onSelectIssue={(code) => navigate(`/issues/${code}`)}
            />
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="ft-card p-4">
            <h2 className="mb-3 text-sm font-semibold text-white">Recurrences by Category</h2>
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.categoryBreakdown || []}>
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
                  <Bar dataKey="count" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="ft-card p-4">
            <h2 className="mb-3 text-sm font-semibold text-white">Top Recurring Corridors</h2>
            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.areaBreakdown || []} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} />
                  <YAxis type="category" dataKey="area" width={95} tick={{ fill: '#CBD5E1', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111827',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#38BDF8" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Hotspot Memory Chains */}
      <div className="mt-6 space-y-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-white">
          <History className="h-4 w-4 text-[#F59E0B]" />
          Chronic Failure Memory Chains
        </h2>

        {loading ? (
          <div className="ft-card py-12 text-center text-xs text-slate-400">
            Analyzing city recurrence clusters…
          </div>
        ) : !data || data.hotspots.length === 0 ? (
          <div className="ft-card py-12 text-center text-xs text-slate-400">
            No multi-occurrence recurring hotspots recorded yet.
          </div>
        ) : (
          data.hotspots.map((spot) => (
            <div key={spot.groupId} className="ft-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {spot.occurrenceCount} OCCURRENCES
                    </span>
                    <CategoryPill category={spot.category} />
                    <PriorityBadge level={spot.latestIssue.priorityLevel} score={spot.highestPriority} />
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-white">
                    {spot.area} — {spot.address}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#38BDF8]" />
                      {spot.city}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-amber-400" />
                      Avg failure interval: <strong>{spot.avgDaysBetweenRecurrences ?? '—'} days</strong>
                    </span>
                    <span>Responsible Dept: {spot.assignedDepartment || 'Municipal Operations'}</span>
                  </div>
                </div>

                <Link
                  to={`/issues/${spot.latestIssue.fixtraceId}`}
                  className="ft-btn-secondary px-3.5 py-2 text-xs"
                >
                  Inspect Latest ({spot.latestIssue.fixtraceId})
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* Chronological repair attempt cards */}
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {spot.occurrences.map((occ, idx) => (
                  <Link
                    key={occ.id}
                    to={`/issues/${occ.fixtraceId}`}
                    className="rounded-xl border border-slate-800 bg-[#0B1020]/70 p-3.5 transition hover:border-[#38BDF8]/40"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#38BDF8]">
                        #{idx + 1} · {occ.fixtraceId}
                      </span>
                      <StatusBadge status={occ.status} />
                    </div>
                    <div className="mt-2 line-clamp-2 text-xs font-semibold text-slate-100">
                      {occ.title}
                    </div>
                    <div className="mt-2 font-mono text-[10px] text-slate-500">
                      Reported {formatShortDate(occ.createdAt)}
                    </div>
                    {occ.authorityResponse && (
                      <div className="mt-2 line-clamp-2 rounded bg-slate-900/90 px-2 py-1.5 text-[11px] text-slate-400">
                        Repair note: {occ.authorityResponse}
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </AppLayout>
  );
};
