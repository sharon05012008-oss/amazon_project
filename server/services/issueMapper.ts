import { getDb } from '../db/database.ts';
import type {
  IssueCategory,
  IssueDetail,
  IssueImage,
  IssueStatus,
  IssueSummary,
  PriorityBreakdown,
  PriorityLevel,
  RepairVerificationRecord,
  SeverityLevel,
  TimelineEntry,
  UserProfile,
  UserRole,
  VerificationState,
} from '../../shared/types.ts';

export function hydrateIssueSummary(
  row: Record<string, unknown>,
  viewer?: UserProfile | null
): IssueSummary {
  const canSeeExactLocation = Boolean(
    viewer &&
      (viewer.role === 'ADMIN' ||
        viewer.role === 'AUTHORITY' ||
        viewer.id === Number(row.reporter_id))
  );

  let priorityBreakdown: PriorityBreakdown;
  try {
    priorityBreakdown = JSON.parse(String(row.priority_breakdown_json)) as PriorityBreakdown;
  } catch {
    priorityBreakdown = {
      score: Number(row.priority_score || 50),
      level: (row.priority_level as PriorityLevel) || 'MEDIUM',
      factors: [],
      computedAt: String(row.updated_at || new Date().toISOString()),
    };
  }

  return {
    id: Number(row.id),
    fixtraceId: String(row.fixtrace_id),
    title: String(row.title),
    description: String(row.description),
    category: row.category as IssueCategory,
    aiPredictedCategory: (row.ai_predicted_category as IssueCategory) || null,
    aiConfidence: row.ai_confidence != null ? Number(row.ai_confidence) : null,
    aiNotes: row.ai_notes ? String(row.ai_notes) : null,
    status: row.status as IssueStatus,
    verificationState: row.verification_state as VerificationState,
    severity: row.severity as SeverityLevel,
    priorityScore: Number(row.priority_score),
    priorityLevel: row.priority_level as PriorityLevel,
    priorityBreakdown,
    reporterId: Number(row.reporter_id),
    reporterName: String(row.reporter_name || 'Citizen Reporter'),
    assignedDepartment: row.assigned_department ? String(row.assigned_department) : null,
    assignedAuthorityId: row.assigned_authority_id != null ? Number(row.assigned_authority_id) : null,
    assignedAuthorityName: row.assigned_authority_name ? String(row.assigned_authority_name) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    authorityResponse: row.authority_response ? String(row.authority_response) : null,
    latitude: canSeeExactLocation ? Number(row.latitude) : Number(row.public_latitude),
    longitude: canSeeExactLocation ? Number(row.longitude) : Number(row.public_longitude),
    isApproximateLocation: !canSeeExactLocation,
    address: String(row.address),
    city: String(row.city),
    area: String(row.area),
    postalCode: row.postal_code ? String(row.postal_code) : null,
    locationAccuracy: row.location_accuracy != null ? Number(row.location_accuracy) : null,
    locationTimestamp: String(row.location_timestamp),
    supportersCount: Number(row.supporters_count || 0),
    evidenceCount: Number(row.evidence_count || 0),
    recurrenceGroupId: row.recurrence_group_id ? String(row.recurrence_group_id) : null,
    recurrenceCount: Number(row.recurrence_count || 1),
    previousIssueId: row.previous_issue_id != null ? Number(row.previous_issue_id) : null,
    previousFixtraceId: row.previous_fixtrace_id ? String(row.previous_fixtrace_id) : null,
    sensitiveZone: row.sensitive_zone ? String(row.sensitive_zone) : null,
    primaryImageUrl: row.primary_image_url ? String(row.primary_image_url) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    userHasSupported: row.user_has_supported != null ? Boolean(row.user_has_supported) : undefined,
  };
}

export function getIssueDetailByIdOrCode(
  idOrCode: string | number,
  viewer?: UserProfile | null
): IssueDetail | null {
  const db = getDb();
  const isNumeric = /^\d+$/.test(String(idOrCode));
  const whereClause = isNumeric ? 'i.id = ?' : 'UPPER(i.fixtrace_id) = UPPER(?)';

  const row = db
    .prepare(
      `SELECT i.*, u.full_name as reporter_name, au.full_name as assigned_authority_name,
              pi.fixtrace_id as previous_fixtrace_id,
              (SELECT file_url FROM issue_images WHERE issue_id = i.id ORDER BY id ASC LIMIT 1) as primary_image_url,
              (SELECT COUNT(*) FROM issue_supporters WHERE issue_id = i.id) as supporters_count,
              (SELECT COUNT(*) FROM issue_images WHERE issue_id = i.id) as evidence_count
       FROM issues i
       JOIN users u ON u.id = i.reporter_id
       LEFT JOIN users au ON au.id = i.assigned_authority_id
       LEFT JOIN issues pi ON pi.id = i.previous_issue_id
       WHERE ${whereClause}`
    )
    .get(isNumeric ? Number(idOrCode) : String(idOrCode)) as Record<string, unknown> | undefined;

  if (!row) return null;

  const issueId = Number(row.id);

  if (viewer) {
    const sup = db
      .prepare('SELECT 1 FROM issue_supporters WHERE issue_id = ? AND user_id = ?')
      .get(issueId, viewer.id);
    row.user_has_supported = Boolean(sup);
  }

  const summary = hydrateIssueSummary(row, viewer);

  const imageRows = db
    .prepare(
      `SELECT im.*, u.full_name as uploader_name, u.role as uploader_role
       FROM issue_images im
       JOIN users u ON u.id = im.uploaded_by
       WHERE im.issue_id = ?
       ORDER BY im.id ASC`
    )
    .all(issueId) as Array<Record<string, unknown>>;

  const images: IssueImage[] = imageRows.map((im) => ({
    id: Number(im.id),
    issueId: Number(im.issue_id),
    uploadedBy: Number(im.uploaded_by),
    uploaderName: String(im.uploader_name),
    uploaderRole: im.uploader_role as UserRole,
    kind: im.kind as IssueImage['kind'],
    fileUrl: String(im.file_url),
    caption: im.caption ? String(im.caption) : null,
    perceptualHash: im.perceptual_hash ? String(im.perceptual_hash) : null,
    createdAt: String(im.created_at),
  }));

  const timelineRows = db
    .prepare(
      `SELECT * FROM issue_timeline WHERE issue_id = ? ORDER BY datetime(created_at) ASC, id ASC`
    )
    .all(issueId) as Array<Record<string, unknown>>;

  const timeline: TimelineEntry[] = timelineRows.map((t) => ({
    id: Number(t.id),
    issueId: Number(t.issue_id),
    actorId: t.actor_id != null ? Number(t.actor_id) : null,
    actorName: String(t.actor_name),
    actorRole: String(t.actor_role),
    eventType: String(t.event_type),
    fromStatus: (t.from_status as IssueStatus) || null,
    toStatus: (t.to_status as IssueStatus) || null,
    department: t.department ? String(t.department) : null,
    explanation: String(t.explanation),
    metadata: t.metadata_json ? (JSON.parse(String(t.metadata_json)) as Record<string, unknown>) : null,
    createdAt: String(t.created_at),
  }));

  const verRows = db
    .prepare(
      `SELECT rv.*, u.full_name as submitter_name, u.role as submitter_role
       FROM repair_verifications rv
       JOIN users u ON u.id = rv.submitted_by
       WHERE rv.issue_id = ?
       ORDER BY datetime(rv.created_at) DESC, rv.id DESC`
    )
    .all(issueId) as Array<Record<string, unknown>>;

  const verifications: RepairVerificationRecord[] = verRows.map((rv) => ({
    id: Number(rv.id),
    issueId: Number(rv.issue_id),
    submittedBy: Number(rv.submitted_by),
    submitterName: String(rv.submitter_name),
    submitterRole: rv.submitter_role as UserRole,
    verdict: rv.verdict as RepairVerificationRecord['verdict'],
    notes: String(rv.notes),
    imageUrl: rv.image_url ? String(rv.image_url) : null,
    aiComparison: rv.ai_comparison_json
      ? (JSON.parse(String(rv.ai_comparison_json)) as RepairVerificationRecord['aiComparison'])
      : null,
    createdAt: String(rv.created_at),
  }));

  let relatedRecurrences: IssueDetail['relatedRecurrences'] = [];
  if (summary.recurrenceGroupId) {
    const recRows = db
      .prepare(
        `SELECT id, fixtrace_id, title, status, created_at, resolved_at, assigned_department
         FROM issues
         WHERE recurrence_group_id = ?
         ORDER BY datetime(created_at) ASC`
      )
      .all(summary.recurrenceGroupId) as Array<Record<string, unknown>>;
    relatedRecurrences = recRows.map((r) => ({
      id: Number(r.id),
      fixtraceId: String(r.fixtrace_id),
      title: String(r.title),
      status: r.status as IssueStatus,
      createdAt: String(r.created_at),
      resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
      assignedDepartment: r.assigned_department ? String(r.assigned_department) : null,
    }));
  }

  return {
    ...summary,
    images,
    timeline,
    verifications,
    relatedRecurrences,
  };
}
