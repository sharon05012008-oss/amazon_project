import { getDb, getPlatformSetting } from '../db/database.ts';
import { haversineDistanceMeters } from './geoService.ts';
import { hammingSimilarity } from './aiAnalysis.ts';
import type { DuplicateCandidate, IssueCategory, IssueSummary } from '../../shared/types.ts';

function tokenize(text: string): Set<string> {
  const stop = new Set([
    'the', 'and', 'for', 'with', 'this', 'that', 'near', 'from', 'have', 'been', 'very', 'there', 'here', 'area', 'road', 'issue',
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stop.has(w))
  );
}

function jaccardSimilarity(a: string, b: string): number {
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const w of setA) {
    if (setB.has(w)) inter++;
  }
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function findDuplicateCandidates(params: {
  latitude: number;
  longitude: number;
  category: IssueCategory;
  title: string;
  description: string;
  perceptualHash?: string | null;
  hydrateIssue: (row: Record<string, unknown>) => IssueSummary;
}): DuplicateCandidate[] {
  const db = getDb();
  const radiusMeters = Number(getPlatformSetting('duplicate_radius_meters', '160'));

  // Active or recently reported issues (excluding already VERIFIED or REJECTED — those are recurrence checks, not active duplicates!)
  const activeRows = db
    .prepare(
      `SELECT i.*, u.full_name as reporter_name, au.full_name as assigned_authority_name,
              (SELECT file_url FROM issue_images WHERE issue_id = i.id ORDER BY id ASC LIMIT 1) as primary_image_url,
              (SELECT perceptual_hash FROM issue_images WHERE issue_id = i.id ORDER BY id ASC LIMIT 1) as primary_hash,
              (SELECT COUNT(*) FROM issue_supporters WHERE issue_id = i.id) as supporters_count,
              (SELECT COUNT(*) FROM issue_images WHERE issue_id = i.id) as evidence_count
       FROM issues i
       JOIN users u ON u.id = i.reporter_id
       LEFT JOIN users au ON au.id = i.assigned_authority_id
       WHERE i.status NOT IN ('VERIFIED', 'REJECTED')`
    )
    .all() as Array<Record<string, unknown>>;

  const candidates: DuplicateCandidate[] = [];
  const queryText = `${params.title} ${params.description}`;

  for (const row of activeRows) {
    const dist = haversineDistanceMeters(
      params.latitude,
      params.longitude,
      Number(row.latitude),
      Number(row.longitude)
    );

    if (dist > radiusMeters * 2.5) continue;

    const proximityScore = dist <= radiusMeters ? Math.max(0.35, 1 - dist / (radiusMeters * 1.4)) : 0.15;
    const sameCategory = row.category === params.category;
    const relatedCategory =
      (row.category === 'pothole' && params.category === 'road_damage') ||
      (row.category === 'road_damage' && params.category === 'pothole');
    const categoryScore = sameCategory ? 1 : relatedCategory ? 0.65 : 0;

    const textScore = jaccardSimilarity(queryText, `${row.title} ${row.description}`);
    const imageScore =
      params.perceptualHash && row.primary_hash
        ? hammingSimilarity(params.perceptualHash, String(row.primary_hash))
        : 0;

    const ageDays = Math.max(
      0,
      (Date.now() - new Date(String(row.created_at)).getTime()) / (1000 * 60 * 60 * 24)
    );
    const recencyScore = ageDays <= 14 ? 1 : ageDays <= 45 ? 0.65 : 0.3;

    // Weighted duplicate match score
    const overall =
      proximityScore * 0.4 +
      categoryScore * 0.28 +
      textScore * 0.14 +
      imageScore * 0.1 +
      recencyScore * 0.08;

    // Require strong proximity + category/visual overlap so unrelated issues are never falsely grouped
    if ((dist <= radiusMeters && (sameCategory || relatedCategory || imageScore > 0.8)) || overall >= 0.64) {
      const reasons: string[] = [];
      reasons.push(`${dist}m from your selected location`);
      if (sameCategory) reasons.push('Same issue category');
      else if (relatedCategory) reasons.push('Closely related road/surface category');
      if (textScore >= 0.25) reasons.push(`Description similarity (${Math.round(textScore * 100)}%)`);
      if (imageScore >= 0.72) reasons.push(`Visual similarity (${Math.round(imageScore * 100)}%)`);
      if (ageDays <= 14) reasons.push(`Reported ${Math.max(1, Math.round(ageDays))} day(s) ago`);

      candidates.push({
        issue: params.hydrateIssue(row),
        distanceMeters: dist,
        overallScore: Number(overall.toFixed(2)),
        reasons,
        breakdown: {
          proximityScore: Number(proximityScore.toFixed(2)),
          categoryScore: Number(categoryScore.toFixed(2)),
          textScore: Number(textScore.toFixed(2)),
          imageScore: Number(imageScore.toFixed(2)),
          recencyScore: Number(recencyScore.toFixed(2)),
        },
      });
    }
  }

  return candidates.sort((a, b) => b.overallScore - a.overallScore).slice(0, 4);
}

export interface RecurrenceMatch {
  previousIssueId: number;
  previousFixtraceId: string;
  recurrenceGroupId: string;
  recurrenceCount: number;
  distanceMeters: number;
  previousResolvedAt: string | null;
}

export function detectRecurrenceMatch(params: {
  latitude: number;
  longitude: number;
  category: IssueCategory;
  excludeIssueId?: number;
}): RecurrenceMatch | null {
  const db = getDb();
  const radiusMeters = Number(getPlatformSetting('recurrence_radius_meters', '130'));

  const historical = db
    .prepare(
      `SELECT id, fixtrace_id, category, latitude, longitude, recurrence_group_id, recurrence_count, resolved_at, created_at
       FROM issues
       WHERE status IN ('RESOLVED', 'VERIFICATION_PENDING', 'VERIFIED')
       ORDER BY datetime(created_at) DESC`
    )
    .all() as Array<{
    id: number;
    fixtrace_id: string;
    category: string;
    latitude: number;
    longitude: number;
    recurrence_group_id: string | null;
    recurrence_count: number;
    resolved_at: string | null;
    created_at: string;
  }>;

  for (const row of historical) {
    if (params.excludeIssueId && row.id === params.excludeIssueId) continue;
    const sameOrRelated =
      row.category === params.category ||
      (row.category === 'pothole' && params.category === 'road_damage') ||
      (row.category === 'road_damage' && params.category === 'pothole');
    if (!sameOrRelated) continue;

    const dist = haversineDistanceMeters(params.latitude, params.longitude, row.latitude, row.longitude);
    if (dist <= radiusMeters) {
      const groupId = row.recurrence_group_id || `REC-${row.fixtrace_id}`;
      // Ensure earlier issue also carries the recurrence_group_id
      if (!row.recurrence_group_id) {
        db.prepare('UPDATE issues SET recurrence_group_id = ? WHERE id = ?').run(groupId, row.id);
      }

      const countRow = db
        .prepare('SELECT COUNT(*) as cnt FROM issues WHERE recurrence_group_id = ?')
        .get(groupId) as { cnt: number };

      return {
        previousIssueId: row.id,
        previousFixtraceId: row.fixtrace_id,
        recurrenceGroupId: groupId,
        recurrenceCount: countRow.cnt + 1,
        distanceMeters: dist,
        previousResolvedAt: row.resolved_at,
      };
    }
  }

  return null;
}
