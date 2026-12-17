import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  Camera,
  CheckCircle2,
  Clock,
  Flame,
  History,
  MapPin,
  ShieldCheck,
  ThumbsUp,
  Upload,
  XCircle,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import {
  CategoryPill,
  PriorityBadge,
  StatusBadge,
  VerificationBadge,
} from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateTime, formatShortDate } from '../lib/api';
import type { IssueDetail } from '../../shared/types';

export const IssueDetailPage: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const { user, refreshNotifications } = useAuth();
  const [issue, setIssue] = useState<IssueDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Additional evidence / reconsideration form
  const [evidenceNote, setEvidenceNote] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [submittingEvidence, setSubmittingEvidence] = useState(false);

  // Repair verification form (Citizen or Authority confirm/dispute)
  const [verdict, setVerdict] = useState<'CONFIRMED' | 'DISPUTED'>('CONFIRMED');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifyFile, setVerifyFile] = useState<File | null>(null);
  const [submittingVerify, setSubmittingVerify] = useState(false);

  const loadIssue = useCallback(async () => {
    if (!code) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ issue: IssueDetail }>(`/api/issues/${encodeURIComponent(code)}`);
      setIssue(res.issue);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load issue record.');
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadIssue();
  }, [loadIssue]);

  const handleSupport = async () => {
    if (!issue) return;
    setError(null);
    try {
      const res = await apiFetch<{ issue: IssueDetail }>(`/api/issues/${issue.id}/support`, {
        method: 'POST',
        body: JSON.stringify({ note: 'Corroborated directly from issue memory page.' }),
      });
      setIssue(res.issue);
      setActionMsg('Thank you — your corroboration was added and the Smart Priority Score updated.');
      await refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not support issue.');
    }
  };

  const handleEvidenceSubmit = async (e: React.FormEvent, requestReconsideration = false) => {
    e.preventDefault();
    if (!issue) return;
    setError(null);
    setSubmittingEvidence(true);
    try {
      const fd = new FormData();
      fd.append('note', evidenceNote);
      fd.append('requestReconsideration', String(requestReconsideration));
      if (evidenceFile) fd.append('image', evidenceFile);
      const res = await apiFetch<{ issue: IssueDetail }>(`/api/issues/${issue.id}/evidence`, {
        method: 'POST',
        body: fd,
      });
      setIssue(res.issue);
      setEvidenceNote('');
      setEvidenceFile(null);
      setActionMsg(
        requestReconsideration
          ? 'Reconsideration requested with new evidence — status moved to Under Review.'
          : 'Additional evidence permanently recorded in FIXTRACE issue memory.'
      );
      await refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload evidence.');
    } finally {
      setSubmittingEvidence(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue) return;
    setError(null);
    setSubmittingVerify(true);
    try {
      const fd = new FormData();
      fd.append('verdict', verdict);
      fd.append('notes', verifyNotes);
      if (verifyFile) fd.append('image', verifyFile);
      const res = await apiFetch<{ issue: IssueDetail }>(`/api/issues/${issue.id}/verify`, {
        method: 'POST',
        body: fd,
      });
      setIssue(res.issue);
      setVerifyNotes('');
      setVerifyFile(null);
      setActionMsg(
        verdict === 'CONFIRMED'
          ? 'Repair officially marked VERIFIED in FIXTRACE memory.'
          : 'Verification disputed — issue automatically REOPENED and authorities alerted.'
      );
      await refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification submission failed.');
    } finally {
      setSubmittingVerify(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="ft-card py-16 text-center text-sm text-slate-400">
          Loading persistent infrastructure memory…
        </div>
      </AppLayout>
    );
  }

  if (!issue) {
    return (
      <AppLayout>
        <div className="ft-card py-16 text-center">
          <p className="text-sm text-red-300">{error || 'Issue record not found.'}</p>
          <Link to="/map" className="ft-btn-secondary mt-4 text-xs">
            Return to City Map
          </Link>
        </div>
      </AppLayout>
    );
  }

  const beforeImages = issue.images.filter((im) => im.kind === 'INITIAL' || im.kind === 'CITIZEN_EVIDENCE');
  const afterImages = issue.images.filter((im) => im.kind === 'REPAIR_AFTER' || im.kind === 'VERIFICATION');
  const latestAiDiff = issue.verifications.find((v) => v.aiComparison)?.aiComparison || null;

  return (
    <AppLayout>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          to={user ? '/my-requests' : '/map'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-[#38BDF8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Link>
        {(user?.role === 'AUTHORITY' || user?.role === 'ADMIN') && (
          <Link
            to={`/authority?focus=${issue.fixtraceId}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/12 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Manage in Authority Portal
          </Link>
        )}
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="mb-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          {actionMsg}
        </div>
      )}

      {/* Header Card */}
      <div className="ft-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-2.5 py-0.5 font-mono text-xs font-bold text-[#38BDF8]">
                {issue.fixtraceId}
              </span>
              <StatusBadge status={issue.status} />
              <VerificationBadge state={issue.verificationState} />
              <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} />
              {issue.recurrenceCount > 1 && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                  <Flame className="h-3.5 w-3.5" />
                  RECURRING #{issue.recurrenceCount}
                </span>
              )}
            </div>

            <h1 className="mt-3 text-2xl font-bold text-white">{issue.title}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
              {issue.description}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <CategoryPill category={issue.category} />
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#38BDF8]" />
                {issue.address}
                {issue.isApproximateLocation && (
                  <span className="ml-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                    Approx. Public Location
                  </span>
                )}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {issue.latitude.toFixed(5)}°N, {issue.longitude.toFixed(5)}°E
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            {user && user.id !== issue.reporterId && (
              <button
                type="button"
                disabled={issue.userHasSupported}
                onClick={() => void handleSupport()}
                className={
                  issue.userHasSupported
                    ? 'ft-btn-secondary px-4 py-2 text-xs text-emerald-300'
                    : 'ft-btn-primary px-4 py-2 text-xs'
                }
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                {issue.userHasSupported
                  ? `Supported (${issue.supportersCount})`
                  : `Support This Issue (${issue.supportersCount})`}
              </button>
            )}
            <div className="text-right font-mono text-[11px] text-slate-400">
              <div>Reported by: {issue.reporterName}</div>
              <div>Department: {issue.assignedDepartment || 'Unassigned'}</div>
              <div>Logged: {formatDateTime(issue.createdAt)}</div>
            </div>
          </div>
        </div>

        {/* Rejection Banner if Rejected */}
        {issue.status === 'REJECTED' && issue.rejectionReason && (
          <div className="mt-5 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200">
            <div className="flex items-center gap-2 font-bold text-red-300">
              <XCircle className="h-4 w-4" />
              AUTHORITY REJECTION EXPLANATION
            </div>
            <p className="mt-1.5 leading-relaxed">{issue.rejectionReason}</p>
          </div>
        )}

        {/* Recurrence Memory Banner */}
        {issue.relatedRecurrences.length > 1 && (
          <div className="mt-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Flame className="h-4 w-4" />
                PERSISTENT RECURRENCE CHAIN ({issue.relatedRecurrences.length} RECORDED OCCURRENCES)
              </div>
              <Link to="/recurring" className="text-xs font-semibold text-[#38BDF8] hover:underline">
                Open Recurring Intelligence →
              </Link>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {issue.relatedRecurrences.map((rec, idx) => (
                <Link
                  key={rec.id}
                  to={`/issues/${rec.fixtraceId}`}
                  className={`rounded-lg border p-2.5 text-xs transition ${
                    rec.id === issue.id
                      ? 'border-amber-400/60 bg-[#0B1020]'
                      : 'border-amber-500/20 bg-[#0B1020]/60 hover:border-amber-400/50'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-bold text-[#38BDF8]">
                      #{idx + 1} · {rec.fixtraceId}
                    </span>
                    <span className="text-slate-400">{formatShortDate(rec.createdAt)}</span>
                  </div>
                  <div className="mt-1 truncate text-slate-200">{rec.title}</div>
                  <div className="mt-1 text-[10px] text-slate-400">Status: {rec.status}</div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Content Split: Evidence + Verification + Timeline | Smart Priority Engine */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Before & After Photographic Evidence + AI Diff Assist */}
          <div className="ft-card p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Camera className="h-4 w-4 text-[#38BDF8]" />
              Before &amp; After Photographic Evidence
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Initial &amp; Citizen Evidence ({beforeImages.length})
                </div>
                {beforeImages.length === 0 ? (
                  <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-700 text-xs text-slate-500">
                    No initial photograph uploaded
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {beforeImages.map((img) => (
                      <div key={img.id} className="overflow-hidden rounded-xl border border-slate-700/80 bg-[#0B1020]">
                        <img src={img.fileUrl} alt={img.caption || 'Issue evidence'} className="h-48 w-full object-cover" />
                        <div className="p-2.5 text-[11px] text-slate-300">
                          <div>{img.caption || 'Evidence capture'}</div>
                          <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                            By {img.uploaderName} · {formatDateTime(img.createdAt)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  After-Repair &amp; Verification Proof ({afterImages.length})
                </div>
                {afterImages.length === 0 ? (
                  <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-500">
                    <ShieldCheck className="mb-2 h-6 w-6 opacity-40" />
                    Awaiting authority after-repair photographic proof. Repairs cannot be certified VERIFIED without evidence.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {afterImages.map((img) => (
                      <div key={img.id} className="overflow-hidden rounded-xl border border-emerald-500/35 bg-[#0B1020]">
                        <img src={img.fileUrl} alt={img.caption || 'After repair proof'} className="h-48 w-full object-cover" />
                        <div className="p-2.5 text-[11px] text-slate-300">
                          <div>{img.caption || 'Post-repair evidence'}</div>
                          <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                            By {img.uploaderName} ({img.uploaderRole}) · {formatDateTime(img.createdAt)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {latestAiDiff && (
              <div className="mt-4 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/8 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#38BDF8]">
                    <Brain className="h-4 w-4" />
                    AI Before-vs-After Verification Assist
                  </div>
                  <span className="rounded bg-[#0B1020] px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                    {Math.round(latestAiDiff.visualChangeScore * 100)}% Visual Delta
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-200">{latestAiDiff.assessment}</p>
                <ul className="mt-1.5 space-y-1 text-[11px] text-slate-400">
                  {latestAiDiff.signals.map((sig, i) => (
                    <li key={i}>• {sig}</li>
                  ))}
                </ul>
                <p className="mt-2 border-t border-[#38BDF8]/20 pt-2 text-[10px] text-slate-400">
                  {latestAiDiff.caveat}
                </p>
              </div>
            )}
          </div>

          {/* Repair Verification Interactive Panel */}
          {user && ['RESOLVED', 'VERIFICATION_PENDING'].includes(issue.status) && (
            <div className="rounded-2xl border border-amber-500/45 bg-[#172033] p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
                <ShieldCheck className="h-5 w-5" />
                Repair Verification Required — Confirm or Dispute Repair
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Inspect the after-repair evidence above or check the site in person. Confirming certifies the repair as <strong>VERIFIED</strong>; disputing automatically <strong>REOPENS</strong> the issue and alerts authorities.
              </p>

              <form onSubmit={handleVerifySubmit} className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setVerdict('CONFIRMED')}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition ${
                      verdict === 'CONFIRMED'
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                        : 'border-slate-700 bg-[#0B1020] text-slate-400'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Confirm Repair Is Genuine
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerdict('DISPUTED')}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition ${
                      verdict === 'DISPUTED'
                        ? 'border-red-500 bg-red-500/20 text-red-300'
                        : 'border-slate-700 bg-[#0B1020] text-slate-400'
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4" />
                    Dispute &amp; Reopen Issue
                  </button>
                </div>

                <textarea
                  rows={2}
                  required
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  placeholder="Describe your on-site inspection (e.g., road resurfaced smoothly / drain still clogged after rain)..."
                  className="ft-input text-xs"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-[#0B1020] px-3 py-1.5 text-xs text-slate-300 hover:border-[#38BDF8]/50">
                    <Upload className="h-3.5 w-3.5 text-[#38BDF8]" />
                    {verifyFile ? verifyFile.name : 'Attach Verification Photo (Optional)'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setVerifyFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  <button type="submit" disabled={submittingVerify} className="ft-btn-primary text-xs">
                    {submittingVerify ? 'Recording Verification…' : 'Submit Verification Verdict'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Submit Additional Evidence or Reconsideration */}
          {user && (
            <div id="add-evidence" className="ft-card p-5">
              <h2 className="text-sm font-semibold text-white">
                {issue.status === 'REJECTED'
                  ? 'Submit Additional Evidence & Request Reconsideration'
                  : 'Add Supporting Evidence to Issue Memory'}
              </h2>
              <form
                onSubmit={(e) => void handleEvidenceSubmit(e, issue.status === 'REJECTED')}
                className="mt-3 space-y-3"
              >
                <textarea
                  rows={2}
                  value={evidenceNote}
                  onChange={(e) => setEvidenceNote(e.target.value)}
                  placeholder="Provide additional context, site update, or boundary proof..."
                  className="ft-input text-xs"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-[#0B1020] px-3 py-1.5 text-xs text-slate-300 hover:border-[#38BDF8]/50">
                    <Upload className="h-3.5 w-3.5 text-[#38BDF8]" />
                    {evidenceFile ? evidenceFile.name : 'Attach Photo Evidence'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={submittingEvidence}
                    className="ft-btn-secondary text-xs"
                  >
                    {submittingEvidence
                      ? 'Saving…'
                      : issue.status === 'REJECTED'
                        ? 'Request Reconsideration'
                        : 'Attach Evidence'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Chronological Infrastructure Memory Timeline */}
          <div className="ft-card p-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <History className="h-4 w-4 text-[#38BDF8]" />
                  Immutable Chronological Infrastructure Timeline
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Append-only permanent record — previous statuses and authority explanations are never erased.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400">
                {issue.timeline.length} Events
              </span>
            </div>

            <div className="mt-5 space-y-5 border-l-2 border-slate-800 pl-5">
              {issue.timeline.map((ev) => {
                const isRecurrence = ev.eventType === 'RECURRENCE_DETECTED';
                const isRejected = ev.toStatus === 'REJECTED' || ev.toStatus === 'REOPENED';
                const isVerified = ev.toStatus === 'VERIFIED';
                const dotColor = isRecurrence
                  ? 'bg-[#F59E0B]'
                  : isRejected
                    ? 'bg-red-500'
                    : isVerified
                      ? 'bg-emerald-400'
                      : 'bg-[#38BDF8]';

                return (
                  <div key={ev.id} className="relative">
                    <span
                      className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-[#0B1020] ${dotColor}`}
                    />
                    <div className="rounded-xl border border-slate-800/90 bg-[#0B1020]/65 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-white">{ev.actorName}</span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                            {ev.actorRole}
                          </span>
                          {ev.toStatus && <StatusBadge status={ev.toStatus} />}
                        </div>
                        <span className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
                          <Clock className="h-3 w-3" />
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">{ev.explanation}</p>
                      {ev.department && (
                        <div className="mt-1.5 font-mono text-[10px] text-slate-500">
                          Department: {ev.department}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Explainable Smart Priority Engine Breakdown */}
        <div className="space-y-6 lg:col-span-4">
          <div className="ft-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Explainable Smart Priority</h2>
              <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} />
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Transparent point-by-point formula showing why this issue is ranked{' '}
              <strong className="text-white">{issue.priorityScore}/100</strong>.
            </p>

            {/* Total score meter */}
            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${issue.priorityScore}%`,
                  background:
                    issue.priorityScore >= 76
                      ? 'linear-gradient(90deg, #F59E0B, #EF4444)'
                      : issue.priorityScore >= 58
                        ? 'linear-gradient(90deg, #38BDF8, #F59E0B)'
                        : 'linear-gradient(90deg, #10B981, #38BDF8)',
                }}
              />
            </div>

            <div className="mt-5 space-y-3.5">
              {issue.priorityBreakdown.factors.map((f) => (
                <div key={f.code} className="rounded-xl border border-slate-800 bg-[#0B1020]/60 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">{f.label}</span>
                    <span className="font-mono font-bold text-[#38BDF8]">
                      +{f.points} / {f.maxPoints}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-[#38BDF8]"
                      style={{ width: `${Math.round((f.points / Math.max(1, f.maxPoints)) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{f.explanation}</p>
                </div>
              ))}
            </div>
          </div>

          {/* AI Classification Metadata Card */}
          {issue.aiPredictedCategory && (
            <div className="ft-card p-5">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Brain className="h-4 w-4 text-[#38BDF8]" />
                AI Intake Telemetry
              </h3>
              <div className="mt-3 space-y-2 text-xs text-slate-400">
                <div className="flex justify-between">
                  <span>Predicted Category:</span>
                  <span className="font-medium text-white">{issue.aiPredictedCategory}</span>
                </div>
                <div className="flex justify-between">
                  <span>Model Confidence:</span>
                  <span className="font-mono text-amber-300">
                    {issue.aiConfidence != null ? `${Math.round(issue.aiConfidence * 100)}%` : '—'}
                  </span>
                </div>
                {issue.sensitiveZone && (
                  <div className="flex justify-between">
                    <span>Civic Zone Flag:</span>
                    <span className="font-medium text-red-300">{issue.sensitiveZone}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};
