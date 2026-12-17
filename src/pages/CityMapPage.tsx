import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Flame, MapPin, Navigation, Shield } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { MapLibreMap } from '../components/MapLibreMap';
import { CategoryPill, PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { apiFetch, formatShortDate } from '../lib/api';
import {
  CATEGORY_META,
  STATUS_META,
  type IssueCategory,
  type IssueStatus,
  type IssueSummary,
} from '../../shared/types';

export const CityMapPage: React.FC = () => {
  const navigate = useNavigate();
  const [issues, setIssues] = useState<IssueSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('ALL');
  const [priority, setPriority] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [recurringOnly, setRecurringOnly] = useState(false);
  const [radiusMeters, setRadiusMeters] = useState('ALL');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (category !== 'ALL') params.set('category', category);
    if (priority !== 'ALL') params.set('priority', priority);
    if (status !== 'ALL') params.set('status', status);
    if (recurringOnly) params.set('recurringOnly', 'true');
    if (radiusMeters !== 'ALL' && userCoords) {
      params.set('lat', String(userCoords.lat));
      params.set('lng', String(userCoords.lng));
      params.set('radiusMeters', radiusMeters);
    }

    setLoading(true);
    apiFetch<{ issues: IssueSummary[] }>(`/api/issues?${params.toString()}`)
      .then((res) => setIssues(res.issues))
      .catch(() => setIssues([]))
      .finally(() => setLoading(false));
  }, [category, priority, status, recurringOnly, radiusMeters, userCoords]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        if (radiusMeters === 'ALL') setRadiusMeters('5000');
      },
      () => {
        // Fallback center Bengaluru CBD for demo
        setUserCoords({ lat: 12.9756, lng: 77.6066 });
        if (radiusMeters === 'ALL') setRadiusMeters('5000');
      }
    );
  };

  return (
    <AppLayout>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#38BDF8]">
            Live Geospatial Infrastructure Intelligence
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">Public City Issue Map</h1>
          <p className="mt-1 text-xs text-slate-400">
            Explore nearby reports, filter by category, priority, status, and distance, and click any marker to inspect its complete FIXTRACE history.
          </p>
        </div>

        <button
          type="button"
          onClick={handleUseMyLocation}
          className="ft-btn-secondary px-3.5 py-2 text-xs"
        >
          <Navigation className="h-3.5 w-3.5 text-[#38BDF8]" />
          {userCoords ? 'Centered Near You' : 'Filter Around My Location'}
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="ft-card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="ft-input py-2 text-xs"
        >
          <option value="ALL" className="bg-[#0B1020]">All Categories</option>
          {(Object.keys(CATEGORY_META) as IssueCategory[]).map((c) => (
            <option key={c} value={c} className="bg-[#0B1020]">
              {CATEGORY_META[c].label}
            </option>
          ))}
        </select>

        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="ft-input py-2 text-xs"
        >
          <option value="ALL" className="bg-[#0B1020]">All Priorities</option>
          <option value="CRITICAL" className="bg-[#0B1020]">Critical</option>
          <option value="HIGH" className="bg-[#0B1020]">High</option>
          <option value="MEDIUM" className="bg-[#0B1020]">Medium</option>
          <option value="LOW" className="bg-[#0B1020]">Low</option>
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="ft-input py-2 text-xs"
        >
          <option value="ALL" className="bg-[#0B1020]">All Statuses</option>
          {(Object.keys(STATUS_META) as IssueStatus[]).map((s) => (
            <option key={s} value={s} className="bg-[#0B1020]">
              {STATUS_META[s].label}
            </option>
          ))}
        </select>

        <select
          value={radiusMeters}
          onChange={(e) => {
            setRadiusMeters(e.target.value);
            if (e.target.value !== 'ALL' && !userCoords) {
              setUserCoords({ lat: 12.9756, lng: 77.6066 });
            }
          }}
          className="ft-input py-2 text-xs"
        >
          <option value="ALL" className="bg-[#0B1020]">Distance: City-wide</option>
          <option value="1500" className="bg-[#0B1020]">Within 1.5 km</option>
          <option value="3000" className="bg-[#0B1020]">Within 3 km</option>
          <option value="5000" className="bg-[#0B1020]">Within 5 km</option>
          <option value="12000" className="bg-[#0B1020]">Within 12 km</option>
        </select>

        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-[#0B1020]/70 px-3 py-2 text-xs font-medium text-amber-300">
          <input
            type="checkbox"
            checked={recurringOnly}
            onChange={(e) => setRecurringOnly(e.target.checked)}
            className="h-4 w-4 accent-[#F59E0B]"
          />
          <Flame className="h-3.5 w-3.5" />
          Recurring Only
        </label>
      </div>

      {/* Interactive MapLibre Canvas + Sidebar List */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <MapLibreMap
            center={userCoords ? [userCoords.lng, userCoords.lat] : [77.6245, 12.956]}
            zoom={12}
            heightClass="h-[520px]"
            issues={issues}
            onSelectIssue={(code) => navigate(`/issues/${code}`)}
          />
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" /> Critical
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" /> High / Recurring
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#38BDF8]" /> Medium
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" /> Low / Verified
              </span>
            </div>
            <span className="flex items-center gap-1 text-slate-500">
              <Shield className="h-3.5 w-3.5" /> Public markers use privacy-fuzzed coordinates (~40m)
            </span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="ft-card flex h-[520px] flex-col p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-white">
                Visible Issues ({loading ? '…' : issues.length})
              </h2>
              <Link to="/report" className="text-xs font-semibold text-[#38BDF8] hover:underline">
                + Report Here
              </Link>
            </div>

            <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {loading ? (
                <div className="py-12 text-center text-xs text-slate-400">Loading geospatial records…</div>
              ) : issues.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No civic reports match the current filters.
                </div>
              ) : (
                issues.map((issue) => (
                  <Link
                    key={issue.id}
                    to={`/issues/${issue.fixtraceId}`}
                    className="block rounded-xl border border-slate-800 bg-[#0B1020]/65 p-3.5 transition hover:border-[#38BDF8]/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-xs font-bold text-[#38BDF8]">
                        {issue.fixtraceId}
                      </span>
                      <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} />
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-white">{issue.title}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={issue.status} />
                      <CategoryPill category={issue.category} />
                      {issue.recurrenceCount > 1 && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                          {issue.recurrenceCount}x
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="flex items-center gap-1 truncate">
                        <MapPin className="h-3 w-3 shrink-0 text-slate-500" />
                        {issue.area}, {issue.city}
                      </span>
                      <span className="shrink-0 font-mono text-[10px]">
                        {formatShortDate(issue.createdAt)}
                      </span>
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
