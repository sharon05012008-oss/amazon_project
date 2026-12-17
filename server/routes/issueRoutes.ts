import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.ts';
import { generateNextFixtraceId, getDb, getPlatformSetting } from '../db/database.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import { fuzzLocationForPublic } from '../utils/crypto.ts';
import {
  analyzeIssueSubmission,
  compareBeforeAfterImages,
  computePerceptualHash,
} from '../services/aiAnalysis.ts';
import { detectSensitiveZone, haversineDistanceMeters } from '../services/geoService.ts';
import { computeExplainablePriority } from '../services/priorityEngine.ts';
import { detectRecurrenceMatch, findDuplicateCandidates } from '../services/intelligenceService.ts';
import { getIssueDetailByIdOrCode, hydrateIssueSummary } from '../services/issueMapper.ts';
import { createNotification, notifyIssueStakeholders } from '../services/notificationService.ts';
import { logAuditEvent } from '../services/auditService.ts';
import {
  CATEGORY_META,
  type IssueCategory,
  type IssueStatus,
  type SeverityLevel,
  type VerificationState,
} from '../../shared/types.ts';

export const issueRouter = Router();

fs.mkdirSync(config.uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files (JPG, PNG, WebP) are allowed.'));
  },
});

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

const VALID_CATEGORIES = Object.keys(CATEGORY_META) as [IssueCategory, ...IssueCategory[]];

function recomputeAndPersistPriority(issueId: number): void {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT i.*, (SELECT COUNT(*) FROM issue_supporters WHERE issue_id = i.id) as supporters_count
       FROM issues i WHERE i.id = ?`
    )
    .get(issueId) as Record<string, unknown> | undefined;
  if (!row) return;

  const breakdown = computeExplainablePriority({
    category: row.category as IssueCategory,
    severity: row.severity as SeverityLevel,
    supportersCount: Number(row.supporters_count || 0),
    recurrenceCount: Number(row.recurrence_count || 1),
    createdAtIso: String(row.created_at),
    sensitiveZone: row.sensitive_zone ? String(row.sensitive_zone) : null,
    status: String(row.status),
  });

  db.prepare(
    `UPDATE issues
     SET priority_score = ?, priority_level = ?, priority_breakdown_json = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(breakdown.score, breakdown.level, JSON.stringify(breakdown), issueId);
}

// 1. Public Transparency Statistics (Database-Connected)
issueRouter.get('/stats/public', (_req, res) => {
  const db = getDb();
  const counts = db
    .prepare(
      `SELECT
        COUNT(*) as totalIssues,
        SUM(CASE WHEN status = 'VERIFIED' THEN 1 ELSE 0 END) as verifiedRepairs,
        SUM(CASE WHEN status IN ('IN_PROGRESS','ASSIGNED','ACCEPTED','UNDER_REVIEW') THEN 1 ELSE 0 END) as activeInProgress,
        SUM(CASE WHEN status = 'VERIFICATION_PENDING' THEN 1 ELSE 0 END) as awaitingVerification,
        SUM(CASE WHEN recurrence_count > 1 THEN 1 ELSE 0 END) as recurringDetected,
        SUM(CASE WHEN priority_level = 'CRITICAL' AND status NOT IN ('VERIFIED','REJECTED') THEN 1 ELSE 0 END) as criticalOpen
       FROM issues`
    )
    .get() as Record<string, number>;

  const citizenCount = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'CITIZEN' AND is_verified = 1").get() as {
      c: number;
    }
  ).c;

  const timelineEvents = (
    db.prepare('SELECT COUNT(*) as c FROM issue_timeline').get() as { c: number }
  ).c;

  const byCategory = db
    .prepare(
      `SELECT category, COUNT(*) as count
       FROM issues GROUP BY category ORDER BY count DESC`
    )
    .all() as Array<{ category: IssueCategory; count: number }>;

  res.json({
    isDemoDatasetIncluded: true,
    stats: {
      totalIssues: counts.totalIssues || 0,
      verifiedRepairs: counts.verifiedRepairs || 0,
      activeInProgress: counts.activeInProgress || 0,
      awaitingVerification: counts.awaitingVerification || 0,
      recurringDetected: counts.recurringDetected || 0,
      criticalOpen: counts.criticalOpen || 0,
      verifiedCitizens: citizenCount,
      trackedTimelineEvents: timelineEvents,
    },
    byCategory,
  });
});

// 2. Citizen Personal Dashboard Statistics
issueRouter.get('/stats/citizen', requireAuth, (req, res) => {
  const db = getDb();
  const uid = req.user!.id;

  const stats = db
    .prepare(
      `SELECT
        COUNT(*) as totalSubmitted,
        SUM(CASE WHEN status IN ('ACCEPTED','ASSIGNED','IN_PROGRESS','RESOLVED','VERIFICATION_PENDING','VERIFIED') THEN 1 ELSE 0 END) as accepted,
        SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) as rejected,
        SUM(CASE WHEN status IN ('SUBMITTED','UNDER_REVIEW') THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status IN ('ASSIGNED','IN_PROGRESS','REOPENED') THEN 1 ELSE 0 END) as inProgress,
        SUM(CASE WHEN status IN ('RESOLVED','VERIFICATION_PENDING') THEN 1 ELSE 0 END) as resolved,
        SUM(CASE WHEN status = 'VERIFIED' THEN 1 ELSE 0 END) as verifiedRepairs
       FROM issues WHERE reporter_id = ?`
    )
    .get(uid) as Record<string, number>;

  const supportedCount = (
    db.prepare('SELECT COUNT(*) as c FROM issue_supporters WHERE user_id = ?').get(uid) as { c: number }
  ).c;

  const recentRows = db
    .prepare(
      `SELECT i.*, u.full_name as reporter_name, au.full_name as assigned_authority_name,
              (SELECT file_url FROM issue_images WHERE issue_id = i.id ORDER BY id ASC LIMIT 1) as primary_image_url,
              (SELECT COUNT(*) FROM issue_supporters WHERE issue_id = i.id) as supporters_count,
              (SELECT COUNT(*) FROM issue_images WHERE issue_id = i.id) as evidence_count
       FROM issues i
       JOIN users u ON u.id = i.reporter_id
       LEFT JOIN users au ON au.id = i.assigned_authority_id
       WHERE i.reporter_id = ? OR i.id IN (SELECT issue_id FROM issue_supporters WHERE user_id = ?)
       ORDER BY datetime(i.updated_at) DESC
       LIMIT 6`
    )
    .all(uid, uid) as Array<Record<string, unknown>>;

  res.json({
    stats: {
      totalSubmitted: stats.totalSubmitted || 0,
      accepted: stats.accepted || 0,
      rejected: stats.rejected || 0,
      pending: stats.pending || 0,
      inProgress: stats.inProgress || 0,
      resolved: stats.resolved || 0,
      verifiedRepairs: stats.verifiedRepairs || 0,
      supportedIssues: supportedCount,
    },
    recentActivity: recentRows.map((r) => hydrateIssueSummary(r, req.user)),
  });
});

// 3. Recurring Problem Intelligence Dashboard
issueRouter.get('/recurring', (req, res) => {
  const db = getDb();

  const recurringRows = db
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
       WHERE i.recurrence_group_id IS NOT NULL
       ORDER BY i.recurrence_count DESC, datetime(i.created_at) DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const issues = recurringRows.map((r) => hydrateIssueSummary(r, req.user));

  // Group into hotspots
  const groups = new Map<
    string,
    {
      groupId: string;
      area: string;
      city: string;
      address: string;
      category: IssueCategory;
      latitude: number;
      longitude: number;
      occurrences: typeof issues;
      latestStatus: IssueStatus;
      highestPriority: number;
      assignedDepartment: string | null;
      avgDaysBetweenRecurrences: number | null;
    }
  >();

  for (const item of issues) {
    const gid = item.recurrenceGroupId!;
    const existing = groups.get(gid);
    if (!existing) {
      groups.set(gid, {
        groupId: gid,
        area: item.area,
        city: item.city,
        address: item.address,
        category: item.category,
        latitude: item.latitude,
        longitude: item.longitude,
        occurrences: [item],
        latestStatus: item.status,
        highestPriority: item.priorityScore,
        assignedDepartment: item.assignedDepartment,
        avgDaysBetweenRecurrences: null,
      });
    } else {
      existing.occurrences.push(item);
      if (item.priorityScore > existing.highestPriority) {
        existing.highestPriority = item.priorityScore;
      }
    }
  }

  const hotspots = Array.from(groups.values())
    .filter((g) => g.occurrences.length >= 2)
    .map((g) => {
      const sorted = [...g.occurrences].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      let avgDays: number | null = null;
      if (sorted.length >= 2) {
        let totalSpanDays = 0;
        for (let i = 1; i < sorted.length; i++) {
          totalSpanDays +=
            (new Date(sorted[i].createdAt).getTime() - new Date(sorted[i - 1].createdAt).getTime()) /
            (1000 * 60 * 60 * 24);
        }
        avgDays = Math.max(1, Math.round(totalSpanDays / (sorted.length - 1)));
      }
      return {
        ...g,
        occurrenceCount: sorted.length,
        latestIssue: sorted[sorted.length - 1],
        firstReportedAt: sorted[0].createdAt,
        lastReportedAt: sorted[sorted.length - 1].createdAt,
        avgDaysBetweenRecurrences: avgDays,
        occurrences: sorted,
      };
    })
    .sort((a, b) => b.occurrenceCount - a.occurrenceCount || b.highestPriority - a.highestPriority);

  const byCategoryMap = new Map<string, number>();
  const byAreaMap = new Map<string, number>();
  for (const h of hotspots) {
    byCategoryMap.set(h.category, (byCategoryMap.get(h.category) || 0) + h.occurrenceCount);
    byAreaMap.set(h.area, (byAreaMap.get(h.area) || 0) + h.occurrenceCount);
  }

  res.json({
    summary: {
      totalHotspots: hotspots.length,
      totalRecurringReports: hotspots.reduce((s, h) => s + h.occurrenceCount, 0),
      activeRecurringAlerts: hotspots.filter(
        (h) => !['VERIFIED', 'REJECTED'].includes(h.latestIssue.status)
      ).length,
      avgRepairLifespanDays:
        hotspots.length > 0
          ? Math.round(
              hotspots.reduce((s, h) => s + (h.avgDaysBetweenRecurrences || 30), 0) / hotspots.length
            )
          : 0,
    },
    hotspots,
    categoryBreakdown: Array.from(byCategoryMap.entries()).map(([category, count]) => ({
      category,
      label: CATEGORY_META[category as IssueCategory]?.shortLabel || category,
      count,
    })),
    areaBreakdown: Array.from(byAreaMap.entries())
      .map(([area, count]) => ({ area, count }))
      .sort((a, b) => b.count - a.count),
  });
});

// 4. List Issues with Filtering & Distance Calculation
issueRouter.get('/', (req, res) => {
  const db = getDb();
  const { category, status, priority, search, recurringOnly, mine, department, lat, lng, radiusMeters } =
    req.query;

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (category && category !== 'ALL') {
    conditions.push('i.category = ?');
    params.push(String(category));
  }
  if (status && status !== 'ALL') {
    conditions.push('i.status = ?');
    params.push(String(status));
  }
  if (priority && priority !== 'ALL') {
    conditions.push('i.priority_level = ?');
    params.push(String(priority));
  }
  if (department && department !== 'ALL') {
    conditions.push('i.assigned_department = ?');
    params.push(String(department));
  }
  if (recurringOnly === 'true') {
    conditions.push('i.recurrence_count > 1');
  }
  if (mine === 'true') {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required to filter your own requests.' });
      return;
    }
    conditions.push('i.reporter_id = ?');
    params.push(req.user.id);
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    conditions.push(
      '(i.fixtrace_id LIKE ? OR i.title LIKE ? OR i.description LIKE ? OR i.address LIKE ? OR i.area LIKE ? OR i.city LIKE ?)'
    );
    params.push(q, q, q, q, q, q);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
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
       ${where}
       ORDER BY i.priority_score DESC, datetime(i.created_at) DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  let items = rows.map((r) => hydrateIssueSummary(r, req.user));

  // Optional geographic radius filter
  const userLat = lat != null ? Number(lat) : NaN;
  const userLng = lng != null ? Number(lng) : NaN;
  const maxRadius = radiusMeters != null ? Number(radiusMeters) : NaN;

  if (Number.isFinite(userLat) && Number.isFinite(userLng) && Number.isFinite(maxRadius) && maxRadius > 0) {
    items = items.filter(
      (item) => haversineDistanceMeters(userLat, userLng, item.latitude, item.longitude) <= maxRadius
    );
  }

  res.json({ issues: items, total: items.length });
});

// 5. AI Image Analysis Endpoint (Before Submission)
issueRouter.post('/analyze-image', requireAuth, memoryUpload.single('image'), async (req, res) => {
  const description = String(req.body?.description || '');
  const prediction = await analyzeIssueSubmission({
    imageBuffer: req.file?.buffer || null,
    mimeType: req.file?.mimetype,
    originalFilename: req.file?.originalname,
    description,
  });
  res.json({ prediction });
});

// 6. Intelligent Duplicate Check Endpoint (Before Submission)
issueRouter.post('/check-duplicates', requireAuth, (req, res) => {
  const schema = z.object({
    latitude: z.number(),
    longitude: z.number(),
    category: z.enum(VALID_CATEGORIES),
    title: z.string().optional().default(''),
    description: z.string().optional().default(''),
    perceptualHash: z.string().optional().nullable(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid location and category are required for duplicate check.' });
    return;
  }

  const duplicates = findDuplicateCandidates({
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
    category: parsed.data.category,
    title: parsed.data.title,
    description: parsed.data.description,
    perceptualHash: parsed.data.perceptualHash,
    hydrateIssue: (row) => hydrateIssueSummary(row, req.user),
  });

  const recurrencePreview = detectRecurrenceMatch({
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
    category: parsed.data.category,
  });

  res.json({
    hasDuplicates: duplicates.length > 0,
    message:
      duplicates.length > 0
        ? 'An issue has already been reported near this location.'
        : 'No active duplicate issue found near this location.',
    duplicates,
    recurrencePreview,
  });
});

// 7. Create a New Civic Issue Report (with Persistent FIXTRACE ID & Recurrence Memory)
issueRouter.post('/', requireAuth, upload.single('image'), async (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(5, 'Please provide a descriptive title (min 5 characters)').max(140),
    description: z.string().trim().min(10, 'Please describe the issue (min 10 characters)').max(2000),
    category: z.enum(VALID_CATEGORIES),
    severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']).optional().default('MEDIUM'),
    aiPredictedCategory: z.enum(VALID_CATEGORIES).optional().nullable(),
    aiConfidence: z.coerce.number().min(0).max(1).optional().nullable(),
    aiNotes: z.string().max(500).optional().nullable(),
    latitude: z.coerce.number().min(-90).max(90),
    longitude: z.coerce.number().min(-180).max(180),
    address: z.string().trim().min(3).max(300),
    city: z.string().trim().min(1).max(100),
    area: z.string().trim().min(1).max(120),
    postalCode: z.string().trim().max(24).optional().nullable(),
    locationAccuracy: z.coerce.number().optional().nullable(),
    locationTimestamp: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid issue submission' });
    return;
  }

  const data = parsed.data;
  const db = getDb();
  const fixtraceId = generateNextFixtraceId();
  const fuzzMeters = Number(getPlatformSetting('public_location_fuzz_meters', '40'));
  const { publicLat, publicLng } = fuzzLocationForPublic(
    data.latitude,
    data.longitude,
    fixtraceId,
    fuzzMeters
  );

  // Check for historical recurrence at this location
  const recurrence = detectRecurrenceMatch({
    latitude: data.latitude,
    longitude: data.longitude,
    category: data.category,
  });

  const sensitiveZone = detectSensitiveZone(data.address, data.description);
  const nowIso = new Date().toISOString();
  const priority = computeExplainablePriority({
    category: data.category,
    severity: data.severity,
    supportersCount: 0,
    recurrenceCount: recurrence ? recurrence.recurrenceCount : 1,
    createdAtIso: nowIso,
    sensitiveZone,
    status: 'SUBMITTED',
  });

  const defaultDept = CATEGORY_META[data.category].department;

  const insertResult = db
    .prepare(
      `INSERT INTO issues (
        fixtrace_id, title, description, category, ai_predicted_category, ai_confidence, ai_notes,
        status, verification_state, severity, priority_score, priority_level, priority_breakdown_json,
        reporter_id, assigned_department, latitude, longitude, public_latitude, public_longitude,
        address, city, area, postal_code, location_accuracy, location_timestamp,
        recurrence_group_id, recurrence_count, previous_issue_id, sensitive_zone, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', 'REPAIR_PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      fixtraceId,
      data.title,
      data.description,
      data.category,
      data.aiPredictedCategory ?? null,
      data.aiConfidence ?? null,
      data.aiNotes ?? null,
      data.severity,
      priority.score,
      priority.level,
      JSON.stringify(priority),
      req.user!.id,
      defaultDept,
      data.latitude,
      data.longitude,
      publicLat,
      publicLng,
      data.address,
      data.city,
      data.area,
      data.postalCode ?? null,
      data.locationAccuracy ?? null,
      data.locationTimestamp || nowIso,
      recurrence ? recurrence.recurrenceGroupId : null,
      recurrence ? recurrence.recurrenceCount : 1,
      recurrence ? recurrence.previousIssueId : null,
      sensitiveZone,
      nowIso,
      nowIso
    );

  const issueId = Number(insertResult.lastInsertRowid);

  // Store uploaded image & compute perceptual hash
  if (req.file) {
    const fileBuf = fs.readFileSync(req.file.path);
    const pHash = computePerceptualHash(fileBuf);
    const fileUrl = `/uploads/${req.file.filename}`;
    db.prepare(
      `INSERT INTO issue_images (issue_id, uploaded_by, kind, file_url, caption, perceptual_hash)
       VALUES (?, ?, 'INITIAL', ?, ?, ?)`
    ).run(issueId, req.user!.id, fileUrl, 'Initial citizen report photograph', pHash);
  }

  // Initial immutable timeline event
  db.prepare(
    `INSERT INTO issue_timeline (issue_id, actor_id, actor_name, actor_role, event_type, from_status, to_status, department, explanation, metadata_json, created_at)
     VALUES (?, ?, ?, ?, 'ISSUE_SUBMITTED', NULL, 'SUBMITTED', ?, ?, ?, ?)`
  ).run(
    issueId,
    req.user!.id,
    req.user!.fullName,
    req.user!.role,
    defaultDept,
    `Issue ${fixtraceId} reported by citizen at ${data.address}. Suggested department: ${defaultDept}. Priority score: ${priority.score}/100 (${priority.level}).`,
    JSON.stringify({
      aiPredictedCategory: data.aiPredictedCategory,
      aiConfidence: data.aiConfidence,
      sensitiveZone,
    }),
    nowIso
  );

  // If recurrence detected, record a dedicated recurrence alert in persistent memory & alert authorities
  if (recurrence) {
    db.prepare(
      `INSERT INTO issue_timeline (issue_id, actor_id, actor_name, actor_role, event_type, from_status, to_status, department, explanation, metadata_json, created_at)
       VALUES (?, NULL, 'FIXTRACE Memory Engine', 'SYSTEM', 'RECURRENCE_DETECTED', 'SUBMITTED', 'SUBMITTED', ?, ?, ?, ?)`
    ).run(
      issueId,
      defaultDept,
      `RECURRING PROBLEM ALERT: Matched previous issue ${recurrence.previousFixtraceId} (${recurrence.distanceMeters}m away). This is occurrence #${recurrence.recurrenceCount} at this location.`,
      JSON.stringify(recurrence),
      nowIso
    );

    await notifyIssueStakeholders({
      issueId,
      fixtraceId,
      type: 'RECURRENCE_ALERT',
      title: `Recurring Hotspot Alert (${fixtraceId})`,
      message: `Issue returned near previously resolved ${recurrence.previousFixtraceId} (occurrence #${recurrence.recurrenceCount}). Priority elevated to ${priority.level}.`,
      includeAuthorities: true,
    });
  } else {
    await createNotification({
      userId: req.user!.id,
      issueId,
      fixtraceId,
      type: 'ISSUE_SUBMITTED',
      title: `Complaint Submitted (${fixtraceId})`,
      message: `Your report "${data.title}" has been logged in FIXTRACE memory and queued for authority review.`,
    });
  }

  logAuditEvent({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ISSUE_CREATED',
    targetType: 'issue',
    targetId: fixtraceId,
    details: { category: data.category, priorityScore: priority.score, recurrenceCount: recurrence?.recurrenceCount || 1 },
    ipAddress: req.ip || null,
  });

  const detail = getIssueDetailByIdOrCode(issueId, req.user);
  res.status(201).json({ issue: detail, recurrenceDetected: Boolean(recurrence) });
});

// 8. Issue Detail + Persistent Chronological Memory Timeline
issueRouter.get('/:idOrCode', (req, res) => {
  const detail = getIssueDetailByIdOrCode(String(req.params.idOrCode), req.user);
  if (!detail) {
    res.status(404).json({ error: 'FIXTRACE issue record not found.' });
    return;
  }
  res.json({ issue: detail });
});

// 9. Citizen Support Existing Report (from Duplicate Detection or Issue Page)
issueRouter.post('/:id/support', requireAuth, async (req, res) => {
  const issueId = Number(req.params.id);
  const note = String(req.body?.note || '').trim().slice(0, 400);
  const db = getDb();

  const issue = db.prepare('SELECT id, fixtrace_id, title, status, reporter_id FROM issues WHERE id = ?').get(
    issueId
  ) as { id: number; fixtrace_id: string; title: string; status: IssueStatus; reporter_id: number } | undefined;

  if (!issue) {
    res.status(404).json({ error: 'Issue not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM issue_supporters WHERE issue_id = ? AND user_id = ?')
    .get(issueId, req.user!.id);

  if (existing) {
    res.status(409).json({ error: 'You have already supported this issue.' });
    return;
  }

  db.prepare('INSERT INTO issue_supporters (issue_id, user_id, note) VALUES (?, ?, ?)').run(
    issueId,
    req.user!.id,
    note || null
  );

  recomputeAndPersistPriority(issueId);

  db.prepare(
    `INSERT INTO issue_timeline (issue_id, actor_id, actor_name, actor_role, event_type, from_status, to_status, explanation)
     VALUES (?, ?, ?, ?, 'CITIZEN_SUPPORTED', ?, ?, ?)`
  ).run(
    issueId,
    req.user!.id,
    req.user!.fullName,
    req.user!.role,
    issue.status,
    issue.status,
    note
      ? `Citizen corroborated this report: "${note}". Community priority score recalculated.`
      : 'Citizen corroborated this report as an active nearby issue. Community priority score recalculated.'
  );

  if (issue.reporter_id !== req.user!.id) {
    await createNotification({
      userId: issue.reporter_id,
      issueId,
      fixtraceId: issue.fixtrace_id,
      type: 'CITIZEN_SUPPORTED',
      title: `New Citizen Support on ${issue.fixtrace_id}`,
      message: `${req.user!.fullName} supported your report "${issue.title}", raising its civic priority.`,
    });
  }

  res.json({ issue: getIssueDetailByIdOrCode(issueId, req.user) });
});

// 10. Submit Additional Evidence or Reconsideration Request (Citizen / Stakeholder)
issueRouter.post('/:id/evidence', requireAuth, upload.single('image'), async (req, res) => {
  const issueId = Number(req.params.id);
  const note = String(req.body?.note || '').trim().slice(0, 600);
  const requestReconsideration = req.body?.requestReconsideration === 'true' || req.body?.requestReconsideration === true;
  const db = getDb();

  const issue = db.prepare('SELECT * FROM issues WHERE id = ?').get(issueId) as
    | { id: number; fixtrace_id: string; status: IssueStatus; title: string }
    | undefined;

  if (!issue) {
    res.status(404).json({ error: 'Issue not found.' });
    return;
  }

  if (!note && !req.file) {
    res.status(400).json({ error: 'Please provide an explanation note or upload a photo.' });
    return;
  }

  let fileUrl: string | null = null;
  if (req.file) {
    const buf = fs.readFileSync(req.file.path);
    const pHash = computePerceptualHash(buf);
    fileUrl = `/uploads/${req.file.filename}`;
    db.prepare(
      `INSERT INTO issue_images (issue_id, uploaded_by, kind, file_url, caption, perceptual_hash)
       VALUES (?, ?, 'CITIZEN_EVIDENCE', ?, ?, ?)`
    ).run(issueId, req.user!.id, fileUrl, note || 'Additional citizen evidence', pHash);
  }

  let nextStatus = issue.status;
  if (requestReconsideration && issue.status === 'REJECTED') {
    nextStatus = 'UNDER_REVIEW';
    db.prepare("UPDATE issues SET status = 'UNDER_REVIEW', updated_at = datetime('now') WHERE id = ?").run(
      issueId
    );
  }

  db.prepare(
    `INSERT INTO issue_timeline (issue_id, actor_id, actor_name, actor_role, event_type, from_status, to_status, explanation, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    issueId,
    req.user!.id,
    req.user!.fullName,
    req.user!.role,
    requestReconsideration ? 'RECONSIDERATION_REQUESTED' : 'EVIDENCE_ADDED',
    issue.status,
    nextStatus,
    requestReconsideration
      ? `Citizen submitted new evidence and requested reconsideration: "${note || 'Supporting photograph attached'}".`
      : `Additional evidence attached: "${note || 'Supporting photograph uploaded'}".`,
    fileUrl ? JSON.stringify({ fileUrl }) : null
  );

  await notifyIssueStakeholders({
    issueId,
    fixtraceId: issue.fixtrace_id,
    type: requestReconsideration ? 'RECONSIDERATION_REQUESTED' : 'EVIDENCE_ADDED',
    title: requestReconsideration
      ? `Reconsideration Requested (${issue.fixtrace_id})`
      : `New Evidence Uploaded (${issue.fixtrace_id})`,
    message: `${req.user!.fullName} added new evidence to "${issue.title}".`,
    excludeUserId: req.user!.id,
    includeAuthorities: true,
  });

  res.json({ issue: getIssueDetailByIdOrCode(issueId, req.user) });
});

// 11. Authority Status Transition (STRICT BACKEND RBAC: AUTHORITY or ADMIN ONLY)
issueRouter.post('/:id/status', requireRole('AUTHORITY', 'ADMIN'), async (req, res) => {
  const schema = z.object({
    status: z.enum([
      'UNDER_REVIEW',
      'ACCEPTED',
      'REJECTED',
      'ASSIGNED',
      'IN_PROGRESS',
      'RESOLVED',
      'VERIFICATION_PENDING',
      'VERIFIED',
      'REOPENED',
    ]),
    explanation: z.string().trim().min(5, 'Please provide a clear explanation for this status update').max(1000),
    department: z.string().trim().max(120).optional().nullable(),
    rejectionReason: z.string().trim().max(600).optional().nullable(),
    requestAdditionalEvidence: z.boolean().optional().default(false),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid status transition request' });
    return;
  }

  const data = parsed.data;
  const issueId = Number(req.params.id);
  const db = getDb();

  const issue = db.prepare('SELECT * FROM issues WHERE id = ?').get(issueId) as
    | {
        id: number;
        fixtrace_id: string;
        title: string;
        status: IssueStatus;
        verification_state: VerificationState;
        assigned_department: string | null;
      }
    | undefined;

  if (!issue) {
    res.status(404).json({ error: 'Issue not found.' });
    return;
  }

  if (data.status === 'REJECTED') {
    const reason = (data.rejectionReason || data.explanation || '').trim();
    if (reason.length < 8) {
      res.status(400).json({ error: 'A clear mandatory rejection reason (min 8 chars) is required.' });
      return;
    }
  }

  // Enforce repair verification policy: marking RESOLVED without repair evidence sets VERIFICATION_PENDING
  let finalStatus: IssueStatus = data.status;
  let verificationState: VerificationState = issue.verification_state;
  const hasRepairPhoto = Boolean(
    db
      .prepare("SELECT 1 FROM issue_images WHERE issue_id = ? AND kind = 'REPAIR_AFTER' LIMIT 1")
      .get(issueId)
  );

  if (finalStatus === 'RESOLVED') {
    finalStatus = 'VERIFICATION_PENDING';
    verificationState = hasRepairPhoto ? 'VERIFICATION_PENDING' : 'REPAIR_PENDING';
  } else if (finalStatus === 'VERIFICATION_PENDING') {
    verificationState = hasRepairPhoto ? 'VERIFICATION_PENDING' : 'EVIDENCE_RECEIVED';
  } else if (finalStatus === 'VERIFIED') {
    if (!hasRepairPhoto) {
      res.status(400).json({
        error: 'Cannot certify repair as VERIFIED without after-repair photographic evidence.',
      });
      return;
    }
    verificationState = 'VERIFIED';
  } else if (finalStatus === 'REOPENED') {
    verificationState = 'REOPENED';
  }

  const department = data.department || issue.assigned_department || req.user!.department || null;
  const resolvedAt =
    finalStatus === 'VERIFICATION_PENDING' || finalStatus === 'VERIFIED'
      ? new Date().toISOString()
      : null;

  db.prepare(
    `UPDATE issues
     SET status = ?,
         verification_state = ?,
         assigned_department = ?,
         assigned_authority_id = COALESCE(assigned_authority_id, ?),
         authority_response = ?,
         rejection_reason = CASE WHEN ? = 'REJECTED' THEN ? ELSE rejection_reason END,
         resolved_at = COALESCE(?, resolved_at),
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    finalStatus,
    verificationState,
    department,
    req.user!.id,
    data.explanation,
    finalStatus,
    data.rejectionReason || data.explanation,
    resolvedAt,
    issueId
  );

  recomputeAndPersistPriority(issueId);

  const eventType = data.requestAdditionalEvidence
    ? 'EVIDENCE_REQUESTED'
    : `STATUS_${finalStatus}`;

  db.prepare(
    `INSERT INTO issue_timeline (issue_id, actor_id, actor_name, actor_role, event_type, from_status, to_status, department, explanation, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    issueId,
    req.user!.id,
    req.user!.fullName,
    req.user!.role,
    eventType,
    issue.status,
    finalStatus,
    department,
    data.explanation,
    JSON.stringify({
      rejectionReason: finalStatus === 'REJECTED' ? data.rejectionReason || data.explanation : undefined,
      requestAdditionalEvidence: data.requestAdditionalEvidence,
    })
  );

  const notifTitleMap: Partial<Record<IssueStatus, string>> = {
    UNDER_REVIEW: `Under Authority Review (${issue.fixtrace_id})`,
    ACCEPTED: `Complaint Accepted (${issue.fixtrace_id})`,
    REJECTED: `Complaint Rejected (${issue.fixtrace_id})`,
    ASSIGNED: `Assigned to ${department || 'Department'} (${issue.fixtrace_id})`,
    IN_PROGRESS: `Repair Work Started (${issue.fixtrace_id})`,
    VERIFICATION_PENDING: `Repair Marked Complete — Verification Pending (${issue.fixtrace_id})`,
    VERIFIED: `Repair Officially Verified (${issue.fixtrace_id})`,
    REOPENED: `Issue Reopened (${issue.fixtrace_id})`,
  };

  await notifyIssueStakeholders({
    issueId,
    fixtraceId: issue.fixtrace_id,
    type: eventType,
    title: data.requestAdditionalEvidence
      ? `Additional Evidence Requested (${issue.fixtrace_id})`
      : notifTitleMap[finalStatus] || `Status Updated (${issue.fixtrace_id})`,
    message: data.explanation,
    excludeUserId: req.user!.id,
  });

  logAuditEvent({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ISSUE_STATUS_CHANGED',
    targetType: 'issue',
    targetId: issue.fixtrace_id,
    details: { from: issue.status, to: finalStatus, department },
    ipAddress: req.ip || null,
  });

  res.json({ issue: getIssueDetailByIdOrCode(issueId, req.user) });
});

// 12. Authority Upload After-Repair Evidence (Triggers AI Before/After Assist & Moves to VERIFICATION_PENDING)
issueRouter.post(
  '/:id/repair-evidence',
  requireRole('AUTHORITY', 'ADMIN'),
  upload.single('image'),
  async (req, res) => {
    const issueId = Number(req.params.id);
    const notes = String(req.body?.notes || '').trim();
    if (!req.file) {
      res.status(400).json({ error: 'After-repair photograph is required to submit repair evidence.' });
      return;
    }
    if (notes.length < 5) {
      res.status(400).json({ error: 'Please describe the repair work completed (min 5 chars).' });
      return;
    }

    const db = getDb();
    const issue = db.prepare('SELECT * FROM issues WHERE id = ?').get(issueId) as
      | { id: number; fixtrace_id: string; status: IssueStatus; assigned_department: string | null }
      | undefined;

    if (!issue) {
      res.status(404).json({ error: 'Issue not found.' });
      return;
    }

    const afterBuf = fs.readFileSync(req.file.path);
    const afterHash = computePerceptualHash(afterBuf);
    const fileUrl = `/uploads/${req.file.filename}`;

    db.prepare(
      `INSERT INTO issue_images (issue_id, uploaded_by, kind, file_url, caption, perceptual_hash)
       VALUES (?, ?, 'REPAIR_AFTER', ?, ?, ?)`
    ).run(issueId, req.user!.id, fileUrl, notes, afterHash);

    // Fetch original INITIAL image for AI before/after comparison
    const beforeImg = db
      .prepare(
        `SELECT file_url, perceptual_hash FROM issue_images
         WHERE issue_id = ? AND kind = 'INITIAL' ORDER BY id ASC LIMIT 1`
      )
      .get(issueId) as { file_url: string; perceptual_hash: string | null } | undefined;

    const beforeDiskPath = beforeImg
      ? path.join(config.uploadsDir, path.basename(beforeImg.file_url))
      : null;

    const aiComparison = compareBeforeAfterImages(
      beforeDiskPath,
      req.file.path,
      beforeImg?.perceptual_hash || null,
      afterHash
    );

    db.prepare(
      `INSERT INTO repair_verifications (issue_id, submitted_by, verdict, notes, image_url, ai_comparison_json)
       VALUES (?, ?, 'SUBMITTED_REPAIR', ?, ?, ?)`
    ).run(issueId, req.user!.id, notes, fileUrl, JSON.stringify(aiComparison));

    db.prepare(
      `UPDATE issues
       SET status = 'VERIFICATION_PENDING',
           verification_state = 'VERIFICATION_PENDING',
           authority_response = ?,
           resolved_at = datetime('now'),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(notes, issueId);

    db.prepare(
      `INSERT INTO issue_timeline (issue_id, actor_id, actor_name, actor_role, event_type, from_status, to_status, department, explanation, metadata_json)
       VALUES (?, ?, ?, ?, 'REPAIR_EVIDENCE_UPLOADED', ?, 'VERIFICATION_PENDING', ?, ?, ?)`
    ).run(
      issueId,
      req.user!.id,
      req.user!.fullName,
      req.user!.role,
      issue.status,
      issue.assigned_department || req.user!.department,
      `After-repair photo submitted: "${notes}". Issue moved to Verification Pending awaiting citizen confirmation. AI visual delta: ${Math.round(
        aiComparison.visualChangeScore * 100
      )}%.`,
      JSON.stringify({ fileUrl, aiComparison })
    );

    await notifyIssueStakeholders({
      issueId,
      fixtraceId: issue.fixtrace_id,
      type: 'VERIFICATION_PENDING',
      title: `Verify Completed Repair (${issue.fixtrace_id})`,
      message: `Authority uploaded after-repair evidence: "${notes}". Please review and confirm or dispute the repair.`,
      excludeUserId: req.user!.id,
    });

    res.json({ issue: getIssueDetailByIdOrCode(issueId, req.user), aiComparison });
  }
);

// 13. Citizen / Reviewer Repair Verification Decision (CONFIRMED -> VERIFIED, DISPUTED -> REOPENED)
issueRouter.post('/:id/verify', requireAuth, upload.single('image'), async (req, res) => {
  const schema = z.object({
    verdict: z.enum(['CONFIRMED', 'DISPUTED']),
    notes: z.string().trim().min(5, 'Please provide brief verification notes').max(800),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid verification input' });
    return;
  }

  const issueId = Number(req.params.id);
  const db = getDb();
  const issue = db.prepare('SELECT * FROM issues WHERE id = ?').get(issueId) as
    | { id: number; fixtrace_id: string; title: string; status: IssueStatus; reporter_id: number }
    | undefined;

  if (!issue) {
    res.status(404).json({ error: 'Issue not found.' });
    return;
  }

  if (!['RESOLVED', 'VERIFICATION_PENDING', 'VERIFIED'].includes(issue.status)) {
    res.status(400).json({ error: 'Repair verification is only available once authority marks repair completed.' });
    return;
  }

  let fileUrl: string | null = null;
  let aiComparison = null;
  if (req.file) {
    const buf = fs.readFileSync(req.file.path);
    const hash = computePerceptualHash(buf);
    fileUrl = `/uploads/${req.file.filename}`;
    db.prepare(
      `INSERT INTO issue_images (issue_id, uploaded_by, kind, file_url, caption, perceptual_hash)
       VALUES (?, ?, 'VERIFICATION', ?, ?, ?)`
    ).run(issueId, req.user!.id, fileUrl, parsed.data.notes, hash);

    const beforeImg = db
      .prepare("SELECT file_url, perceptual_hash FROM issue_images WHERE issue_id = ? AND kind = 'INITIAL' LIMIT 1")
      .get(issueId) as { file_url: string; perceptual_hash: string | null } | undefined;

    if (beforeImg) {
      aiComparison = compareBeforeAfterImages(
        path.join(config.uploadsDir, path.basename(beforeImg.file_url)),
        req.file.path,
        beforeImg.perceptual_hash,
        hash
      );
    }
  }

  const isConfirmed = parsed.data.verdict === 'CONFIRMED';
  const nextStatus: IssueStatus = isConfirmed ? 'VERIFIED' : 'REOPENED';
  const nextVerState: VerificationState = isConfirmed ? 'VERIFIED' : 'VERIFICATION_FAILED';

  db.prepare(
    `INSERT INTO repair_verifications (issue_id, submitted_by, verdict, notes, image_url, ai_comparison_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    issueId,
    req.user!.id,
    parsed.data.verdict,
    parsed.data.notes,
    fileUrl,
    aiComparison ? JSON.stringify(aiComparison) : null
  );

  db.prepare(
    `UPDATE issues
     SET status = ?, verification_state = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(nextStatus, nextVerState, issueId);

  recomputeAndPersistPriority(issueId);

  db.prepare(
    `INSERT INTO issue_timeline (issue_id, actor_id, actor_name, actor_role, event_type, from_status, to_status, explanation, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    issueId,
    req.user!.id,
    req.user!.fullName,
    req.user!.role,
    isConfirmed ? 'REPAIR_VERIFIED' : 'VERIFICATION_FAILED_REOPENED',
    issue.status,
    nextStatus,
    isConfirmed
      ? `Repair verified by ${req.user!.fullName}: "${parsed.data.notes}".`
      : `Repair verification disputed by ${req.user!.fullName}: "${parsed.data.notes}". Issue automatically REOPENED in FIXTRACE memory.`,
    JSON.stringify({ fileUrl, verdict: parsed.data.verdict })
  );

  await notifyIssueStakeholders({
    issueId,
    fixtraceId: issue.fixtrace_id,
    type: isConfirmed ? 'REPAIR_VERIFIED' : 'ISSUE_REOPENED',
    title: isConfirmed
      ? `Repair Verified (${issue.fixtrace_id})`
      : `Verification Failed — Issue Reopened (${issue.fixtrace_id})`,
    message: parsed.data.notes,
    excludeUserId: req.user!.id,
    includeAuthorities: !isConfirmed,
  });

  res.json({ issue: getIssueDetailByIdOrCode(issueId, req.user) });
});
