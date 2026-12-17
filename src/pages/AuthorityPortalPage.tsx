import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  Flame,
  MapPin,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import {
  CategoryPill,
  PriorityBadge,
  StatusBadge,
  VerificationBadge,
} from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateTime } from '../lib/api';
import {
  DEPARTMENTS,
  STATUS_META,
  type IssueStatus,
  type IssueSummary,
} from '../../shared/types';

export const AuthorityPortalPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const focusCode = searchParams.get('focus');

  const [issues, setIssues] = useState<IssueSummary[]>([]);
  const [selected, setSelected] = useState<IssueSummary | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  // Status update form
  const [nextStatus, setNextStatus] = useState<IssueStatus>('ACCEPTED');
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [explanation, setExplanation] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [requestEvidence, setRequestEvidence] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Repair proof upload form
  const [repairNotes, setRepairNotes] = useState('');
  const [repairPhoto, setRepairPhoto] = useState<File | null>(null);
  const [uploadingRepair, setUploadingRepair] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadQueue = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (deptFilter !== 'ALL') params.set('department', deptFilter);
    setLoading(true);
    try {
      const res = await apiFetch<{ issues: IssueSummary[] }>(`/api/issues?${params.toString()}`);
      setIssues(res.issues);
      setSelected((prev) => {
        if (focusCode) {
          const focused = res.issues.find((i) => i.fixtraceId === focusCode);
          if (focused) return focused;
        }
        if (prev) {
          const refreshed = res.issues.find((i) => i.id === prev.id);
          if (refreshed) return refreshed;
        }
        return res.issues[0] || null;
      });
    } catch {
      setIssues([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, deptFilter, focusCode]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (selected) {
      setDepartment(selected.assignedDepartment || user?.department || DEPARTMENTS[0]);
      setNextStatus(
        selected.status === 'SUBMITTED'
          ? 'ACCEPTED'
          : selected.status === 'ACCEPTED'
            ? 'ASSIGNED'
            : selected.status === 'ASSIGNED'
              ? 'IN_PROGRESS'
              : 'IN_PROGRESS'
      );
      setExplanation('');
      setRejectionReason('');
      setRequestEvidence(false);
    }
  }, [selected, user?.department]);

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setFeedback(null);
    setUpdatingStatus(true);
    try {
      await apiFetch(`/api/issues/${selected.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status: nextStatus,
          department,
          explanation,
          rejectionReason: nextStatus === 'REJECTED' ? rejectionReason : undefined,
          requestAdditionalEvidence: requestEvidence,
        }),
      });
      setFeedback({
        type: 'ok',
        text: `${selected.fixtraceId} updated to ${nextStatus}. Citizens notified and timeline recorded.`,
      });
      setExplanation('');
      setRejectionReason('');
      await loadQueue();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Status update rejected by server.',
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleRepairProofUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !repairPhoto) {
      setFeedback({ type: 'err', text: 'Please select an after-repair photograph first.' });
      return;
    }
    setFeedback(null);
    setUploadingRepair(true);
    try {
      const fd = new FormData();
      fd.append('image', repairPhoto);
      fd.append('notes', repairNotes);
      const res = await apiFetch<{ aiComparison: { visualChangeScore: number; assessment: string } }>(
        `/api/issues/${selected.id}/repair-evidence`,
        { method: 'POST', body: fd }
      );
      setFeedback({
        type: 'ok',
        text: `After-repair evidence uploaded! AI Visual Delta: ${Math.round(
          res.aiComparison.visualChangeScore * 100
        )}%. Issue moved to Verification Pending for citizen confirmation.`,
      });
      setRepairNotes('');
      setRepairPhoto(null);
      await loadQueue();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to upload repair evidence.',
      });
    } finally {
      setUploadingRepair(false);
    }
  };

  return (
    <AppLayout>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            Municipal Authority Operations
          </span>
          <h1 className="mt-1 text-2xl font-bold text-white">Authority Complaint Triage &amp; Dispatch</h1>
          <p className="mt-1 text-xs text-slate-400">
            Review incoming reports ordered by Smart Priority, accept or reject with mandatory explanations, assign departments, and submit after-repair photographic evidence.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="ft-input w-44 py-2 text-xs"
          >
            <option value="ALL" className="bg-[#0B1020]">All Statuses</option>
            {(Object.keys(STATUS_META) as IssueStatus[]).map((st) => (
              <option key={st} value={st} className="bg-[#0B1020]">
                {STATUS_META[st].label}
              </option>
            ))}
          </select>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="ft-input w-52 py-2 text-xs"
          >
            <option value="ALL" className="bg-[#0B1020]">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d} className="bg-[#0B1020]">
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {feedback && (
        <div
          className={`mb-5 flex items-start gap-2 rounded-xl border p-3.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-red-500/35 bg-red-500/10 text-red-300'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Queue Column */}
        <div className="lg:col-span-5">
          <div className="ft-card flex h-[640px] flex-col p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-sm font-semibold text-white">
                Priority Queue ({loading ? '…' : issues.length})
              </span>
              <span className="font-mono text-[10px] text-slate-400">Sorted by Priority Score</span>
            </div>
            <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {issues.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelected(item)}
                  className={`block w-full rounded-xl border p-3.5 text-left transition ${
                    selected?.id === item.id
                      ? 'border-[#38BDF8] bg-[#38BDF8]/10'
                      : 'border-slate-800 bg-[#0B1020]/65 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#38BDF8]">
                      {item.fixtraceId}
                    </span>
                    <PriorityBadge level={item.priorityLevel} score={item.priorityScore} />
                  </div>
                  <div className="mt-1.5 line-clamp-1 text-xs font-semibold text-white">
                    {item.title}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={item.status} />
                    {item.recurrenceCount > 1 && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                        <Flame className="h-3 w-3" />
                        {item.recurrenceCount}x
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                    <span className="truncate">{item.area}</span>
                    <span>{item.assignedDepartment || 'Unassigned'}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Action Console Column */}
        <div className="lg:col-span-7">
          {!selected ? (
            <div className="ft-card py-24 text-center text-sm text-slate-400">
              Select a complaint from the queue to review and take action.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Selected Summary */}
              <div className="ft-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#38BDF8]">
                        {selected.fixtraceId}
                      </span>
                      <StatusBadge status={selected.status} />
                      <VerificationBadge state={selected.verificationState} />
                      <PriorityBadge level={selected.priorityLevel} score={selected.priorityScore} />
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-white">{selected.title}</h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      {selected.description}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <CategoryPill category={selected.category} />
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#38BDF8]" />
                        {selected.address} ({selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)})
                      </span>
                    </div>
                  </div>
                  <Link
                    to={`/issues/${selected.fixtraceId}`}
                    className="ft-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Full Memory <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {selected.primaryImageUrl && (
                  <div className="mt-4 flex items-center gap-4 rounded-xl border border-slate-800 bg-[#0B1020]/70 p-3">
                    <img
                      src={selected.primaryImageUrl}
                      alt="Reported defect"
                      className="h-20 w-32 rounded-lg object-cover"
                    />
                    <div className="text-xs text-slate-300">
                      <div className="font-semibold text-white">Reported by {selected.reporterName}</div>
                      <div className="mt-0.5 text-slate-400">
                        {selected.supportersCount} citizen supporters · {selected.evidenceCount} evidence file(s)
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-slate-500">
                        Logged {formatDateTime(selected.createdAt)}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Status & Department Transition Form */}
              <form onSubmit={handleStatusUpdate} className="ft-card space-y-4 p-5">
                <h3 className="text-sm font-semibold text-white">
                  1. Review Decision, Department Assignment &amp; Status Update
                </h3>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">New Status</label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as IssueStatus)}
                      className="ft-input text-xs"
                    >
                      <option value="UNDER_REVIEW" className="bg-[#0B1020]">Under Review</option>
                      <option value="ACCEPTED" className="bg-[#0B1020]">Accepted</option>
                      <option value="REJECTED" className="bg-[#0B1020]">Rejected (Mandatory Reason)</option>
                      <option value="ASSIGNED" className="bg-[#0B1020]">Assigned to Department</option>
                      <option value="IN_PROGRESS" className="bg-[#0B1020]">Work In Progress</option>
                      <option value="VERIFICATION_PENDING" className="bg-[#0B1020]">Verification Pending</option>
                      <option value="REOPENED" className="bg-[#0B1020]">Reopened</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Assigned Department</label>
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="ft-input text-xs"
                    >
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d} className="bg-[#0B1020]">
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {nextStatus === 'REJECTED' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-red-300">
                      Mandatory Rejection Reason (Visible to Citizen)
                    </label>
                    <textarea
                      rows={2}
                      required
                      minLength={8}
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Explain clearly why this complaint cannot be accepted (e.g., private property outside municipal jurisdiction, duplicate of FX-2026-...)..."
                      className="ft-input border-red-500/40 text-xs"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Public Authority Response / Timeline Explanation
                  </label>
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder="Record exact action taken, crew dispatch schedule, or evidence requested..."
                    className="ft-input text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={requestEvidence}
                      onChange={(e) => setRequestEvidence(e.target.checked)}
                      className="h-4 w-4 accent-[#38BDF8]"
                    />
                    Notify citizen requesting additional evidence
                  </label>
                  <button type="submit" disabled={updatingStatus} className="ft-btn-primary text-xs">
                    {updatingStatus ? 'Recording Update…' : 'Record Authority Action'}
                  </button>
                </div>
              </form>

              {/* Upload After-Repair Photographic Proof */}
              <form onSubmit={handleRepairProofUpload} className="ft-card space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                    <Camera className="h-4 w-4" />
                    2. Upload After-Repair Photographic Evidence
                  </h3>
                  <span className="font-mono text-[10px] text-slate-400">
                    Triggers AI Visual Diff &amp; Citizen Verification
                  </span>
                </div>

                <textarea
                  rows={2}
                  required
                  minLength={5}
                  value={repairNotes}
                  onChange={(e) => setRepairNotes(e.target.value)}
                  placeholder="Describe repair materials & work completed (e.g., 50mm hot-mix asphalt laid and compacted by Ward 80 crew)..."
                  className="ft-input text-xs"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20">
                    <Upload className="h-3.5 w-3.5" />
                    {repairPhoto ? repairPhoto.name : 'Select After-Repair Photo *'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setRepairPhoto(e.target.files?.[0] || null)}
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={uploadingRepair || !repairPhoto}
                    className="ft-btn-primary text-xs"
                  >
                    {uploadingRepair ? 'Uploading & Running AI Diff…' : 'Submit Repair Proof for Verification'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};
