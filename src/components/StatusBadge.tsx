import React from 'react';
import {
  CATEGORY_META,
  STATUS_META,
  type IssueCategory,
  type IssueStatus,
  type PriorityLevel,
  type VerificationState,
} from '../../shared/types';

export const StatusBadge: React.FC<{ status: IssueStatus; className?: string }> = ({
  status,
  className = '',
}) => {
  const meta = STATUS_META[status] || STATUS_META.SUBMITTED;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide ${className}`}
      style={{
        color: meta.color,
        backgroundColor: meta.bg,
        border: `1px solid ${meta.border}`,
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.label}
    </span>
  );
};

export const PriorityBadge: React.FC<{
  level: PriorityLevel;
  score?: number;
  className?: string;
}> = ({ level, score, className = '' }) => {
  const styles: Record<PriorityLevel, { color: string; bg: string; border: string }> = {
    CRITICAL: {
      color: '#EF4444',
      bg: 'rgba(239, 68, 68, 0.14)',
      border: 'rgba(239, 68, 68, 0.35)',
    },
    HIGH: {
      color: '#F59E0B',
      bg: 'rgba(245, 158, 11, 0.14)',
      border: 'rgba(245, 158, 11, 0.35)',
    },
    MEDIUM: {
      color: '#38BDF8',
      bg: 'rgba(56, 189, 248, 0.14)',
      border: 'rgba(56, 189, 248, 0.32)',
    },
    LOW: {
      color: '#94A3B8',
      bg: 'rgba(148, 163, 184, 0.12)',
      border: 'rgba(148, 163, 184, 0.28)',
    },
  };
  const s = styles[level] || styles.MEDIUM;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${className}`}
      style={{ color: s.color, backgroundColor: s.bg, border: `1px solid ${s.border}` }}
    >
      {level}
      {score != null && <span className="opacity-80">· {score}</span>}
    </span>
  );
};

export const CategoryPill: React.FC<{ category: IssueCategory }> = ({ category }) => {
  const meta = CATEGORY_META[category] || CATEGORY_META.other_civic;
  return (
    <span className="inline-flex items-center rounded-md border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 text-xs font-medium text-slate-200">
      {meta.label}
    </span>
  );
};

export const VerificationBadge: React.FC<{ state: VerificationState }> = ({ state }) => {
  const map: Record<VerificationState, { label: string; cls: string }> = {
    REPAIR_PENDING: {
      label: 'Repair Pending',
      cls: 'border-slate-700 bg-slate-800/70 text-slate-300',
    },
    EVIDENCE_RECEIVED: {
      label: 'Evidence Received',
      cls: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
    },
    VERIFICATION_PENDING: {
      label: 'Verification Pending',
      cls: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
    },
    VERIFIED: {
      label: 'Verified',
      cls: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
    },
    VERIFICATION_FAILED: {
      label: 'Verification Failed',
      cls: 'border-red-500/35 bg-red-500/15 text-red-300',
    },
    REOPENED: {
      label: 'Reopened',
      cls: 'border-orange-500/35 bg-orange-500/15 text-orange-300',
    },
  };
  const m = map[state] || map.REPAIR_PENDING;
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${m.cls}`}>
      {m.label}
    </span>
  );
};
