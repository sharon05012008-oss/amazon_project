import {
  CATEGORY_META,
  type IssueCategory,
  type PriorityBreakdown,
  type PriorityFactor,
  type PriorityLevel,
  type SeverityLevel,
} from '../../shared/types.ts';

export interface PriorityInput {
  category: IssueCategory;
  severity: SeverityLevel;
  supportersCount: number;
  recurrenceCount: number;
  createdAtIso: string;
  sensitiveZone: string | null;
  status?: string;
}

const SEVERITY_POINTS: Record<SeverityLevel, number> = {
  CRITICAL: 25,
  HIGH: 19,
  MEDIUM: 12,
  LOW: 6,
};

export function computeExplainablePriority(input: PriorityInput): PriorityBreakdown {
  const factors: PriorityFactor[] = [];

  // 1. Public Safety Hazard Weight (max 25)
  const meta = CATEGORY_META[input.category] || CATEGORY_META.other_civic;
  const safetyPoints = Math.min(25, meta.hazardWeight);
  factors.push({
    code: 'PUBLIC_SAFETY',
    label: 'Public Safety Hazard',
    points: safetyPoints,
    maxPoints: 25,
    explanation: `${meta.label} carries a baseline urban safety risk score of ${safetyPoints}/25.`,
  });

  // 2. Assessed Severity (max 25)
  const severityPoints = SEVERITY_POINTS[input.severity] ?? 12;
  factors.push({
    code: 'SEVERITY',
    label: 'Reported & AI Severity',
    points: severityPoints,
    maxPoints: 25,
    explanation: `Classified as ${input.severity} severity based on visual/field impact assessment.`,
  });

  // 3. Citizen Support & Community Corroboration (max 18)
  // Smooth diminishing curve: 1st supporter = 3pts, up to 18pts
  const supportersPoints = Math.min(18, Math.round(Math.log2(input.supportersCount + 1) * 5.2));
  factors.push({
    code: 'COMMUNITY_SUPPORT',
    label: 'Supporting Citizens',
    points: supportersPoints,
    maxPoints: 18,
    explanation:
      input.supportersCount > 0
        ? `${input.supportersCount} additional citizen${input.supportersCount === 1 ? '' : 's'} corroborated this issue.`
        : 'Initial single-citizen report; score rises automatically as nearby citizens support it.',
  });

  // 4. Recurring Problem Penalty / Infrastructure Memory (max 16)
  const recurrencePoints =
    input.recurrenceCount > 1 ? Math.min(16, (input.recurrenceCount - 1) * 7 + 2) : 0;
  factors.push({
    code: 'RECURRENCE_MEMORY',
    label: 'Persistent Recurrence History',
    points: recurrencePoints,
    maxPoints: 16,
    explanation:
      input.recurrenceCount > 1
        ? `Recurring hotspot: occurrence #${input.recurrenceCount} at this location despite prior repair attempts.`
        : 'First recorded occurrence at this location in FIXTRACE memory.',
  });

  // 5. SLA Age / Unresolved Escalation (max 8)
  const ageHours = Math.max(
    0,
    (Date.now() - new Date(input.createdAtIso).getTime()) / (1000 * 60 * 60)
  );
  const isClosed = input.status === 'VERIFIED' || input.status === 'REJECTED';
  const agePoints = isClosed ? 0 : Math.min(8, Math.floor(ageHours / 24) * 2);
  factors.push({
    code: 'AGE_ESCALATION',
    label: 'Time-to-Action Escalation',
    points: agePoints,
    maxPoints: 8,
    explanation: isClosed
      ? 'Closed issue — no active SLA aging escalation.'
      : ageHours >= 24
        ? `Open for ${Math.floor(ageHours / 24)} day(s), adding +${agePoints} SLA escalation points.`
        : 'Recently reported (< 24 hours).',
  });

  // 6. Sensitive Civic Zone Proximity (max 8)
  const zonePoints = input.sensitiveZone ? 8 : 0;
  factors.push({
    code: 'SENSITIVE_ZONE',
    label: 'Sensitive Civic Zone',
    points: zonePoints,
    maxPoints: 8,
    explanation: input.sensitiveZone
      ? `Located near ${input.sensitiveZone}, elevating civic impact priority.`
      : 'Standard urban corridor (no hospital/school/transit zone flagged).',
  });

  const totalScore = Math.min(
    100,
    factors.reduce((sum, f) => sum + f.points, 0)
  );

  let level: PriorityLevel = 'LOW';
  if (totalScore >= 76) level = 'CRITICAL';
  else if (totalScore >= 58) level = 'HIGH';
  else if (totalScore >= 38) level = 'MEDIUM';

  return {
    score: totalScore,
    level,
    factors,
    computedAt: new Date().toISOString(),
  };
}
