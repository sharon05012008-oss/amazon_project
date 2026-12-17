import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.ts';
import { generateNextFixtraceId, getDb } from './database.ts';
import { fuzzLocationForPublic, hashPassword } from '../utils/crypto.ts';
import { computeExplainablePriority } from '../services/priorityEngine.ts';
import { computePerceptualHash } from '../services/aiAnalysis.ts';
import type {
  IssueCategory,
  IssueStatus,
  SeverityLevel,
  VerificationState,
} from '../../shared/types.ts';

function createEvidenceSvgFile(
  filename: string,
  title: string,
  subtitle: string,
  accent: string,
  badge: string,
  variant: 'before' | 'after'
): { fileUrl: string; perceptualHash: string } {
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  const bgA = variant === 'after' ? '#0F2A24' : '#1E1B2E';
  const bgB = variant === 'after' ? '#0B1721' : '#0E1424';
  const gridColor = variant === 'after' ? '#10B981' : accent;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 480" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="800" y2="480" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${bgA}"/>
      <stop offset="100%" stop-color="${bgB}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="46%" r="48%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.26"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="480" fill="url(#bg)"/>
  <rect width="800" height="480" fill="url(#glow)"/>
  <path d="M0 120H800M0 240H800M0 360H800M160 0V480M320 0V480M480 0V480M640 0V480" stroke="${gridColor}" stroke-opacity="0.09" stroke-width="1"/>
  <!-- Stylized street surface & sensor reticle -->
  <path d="M60 390L240 215H560L740 390" stroke="#94A3B8" stroke-opacity="0.28" stroke-width="2" fill="#0B1020" fill-opacity="0.45"/>
  <path d="M400 220V390" stroke="#F59E0B" stroke-opacity="0.35" stroke-width="3" stroke-dasharray="14 14"/>
  ${
    variant === 'before'
      ? `<ellipse cx="400" cy="300" rx="112" ry="44" fill="#090D18" stroke="${accent}" stroke-width="3" stroke-dasharray="8 6"/>
         <ellipse cx="400" cy="300" rx="74" ry="25" fill="${accent}" fill-opacity="0.22"/>
         <path d="M350 286L385 312M440 284L412 316M398 272V326" stroke="${accent}" stroke-width="2.2" stroke-opacity="0.75"/>`
      : `<rect x="275" y="256" width="250" height="86" rx="12" fill="#10B981" fill-opacity="0.18" stroke="#10B981" stroke-width="3"/>
         <path d="M368 300L390 322L436 276" stroke="#10B981" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  <!-- Telemetry HUD -->
  <rect x="28" y="24" width="228" height="32" rx="8" fill="#0B1020" fill-opacity="0.82" stroke="${accent}" stroke-opacity="0.5"/>
  <circle cx="46" cy="40" r="5" fill="${accent}"/>
  <text x="60" y="44" fill="#F8FAFC" font-family="Inter, sans-serif" font-size="12" font-weight="700" letter-spacing="0.1em">${badge}</text>
  <rect x="28" y="404" width="744" height="52" rx="10" fill="#0B1020" fill-opacity="0.86" stroke="#94A3B8" stroke-opacity="0.2"/>
  <text x="46" y="427" fill="#F8FAFC" font-family="Inter, sans-serif" font-size="15" font-weight="700">${title}</text>
  <text x="46" y="446" fill="#94A3B8" font-family="monospace" font-size="12">${subtitle}</text>
</svg>`;

  const filePath = path.join(config.uploadsDir, filename);
  fs.writeFileSync(filePath, svg, 'utf8');
  const hash = computePerceptualHash(Buffer.from(svg, 'utf8'));
  return { fileUrl: `/uploads/${filename}`, perceptualHash: hash };
}

function daysAgoIso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

export function seedDatabaseIfEmpty(): void {
  const db = getDb();
  const existingUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (existingUsers > 0) return;

  // 1. Seed Users (Citizen, Authority, Admin)
  const insertUser = db.prepare(
    `INSERT INTO users (full_name, email, password_hash, role, department, is_verified, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, 1, 1, ?)`
  );

  const citizen1Id = Number(
    insertUser.run(
      'Ananya Sharma',
      'ananya.sharma@fixtrace.demo',
      hashPassword('Citizen@2026'),
      'CITIZEN',
      null,
      daysAgoIso(180)
    ).lastInsertRowid
  );

  const citizen2Id = Number(
    insertUser.run(
      'Rohan Mehta',
      'rohan.mehta@fixtrace.demo',
      hashPassword('Citizen@2026'),
      'CITIZEN',
      null,
      daysAgoIso(150)
    ).lastInsertRowid
  );

  const citizen3Id = Number(
    insertUser.run(
      'Meera Krishnan',
      'meera.krishnan@fixtrace.demo',
      hashPassword('Citizen@2026'),
      'CITIZEN',
      null,
      daysAgoIso(120)
    ).lastInsertRowid
  );

  const authRoadsId = Number(
    insertUser.run(
      'Vikram Nair',
      'vikram.nair@authority.fixtrace.demo',
      hashPassword('Authority@2026'),
      'AUTHORITY',
      'Roads & Highways',
      daysAgoIso(220)
    ).lastInsertRowid
  );

  const authDrainId = Number(
    insertUser.run(
      'Priya Iyer',
      'priya.iyer@authority.fixtrace.demo',
      hashPassword('Authority@2026'),
      'AUTHORITY',
      'Stormwater & Drainage',
      daysAgoIso(210)
    ).lastInsertRowid
  );

  const adminId = Number(
    insertUser.run(
      'Siddharth Rao',
      'admin@fixtrace.demo',
      hashPassword('Admin@2026'),
      'ADMIN',
      'Civic Command & Governance',
      daysAgoIso(260)
    ).lastInsertRowid
  );

  // Helper to seed an issue cleanly
  const insertIssueStmt = db.prepare(
    `INSERT INTO issues (
      fixtrace_id, title, description, category, ai_predicted_category, ai_confidence, ai_notes,
      status, verification_state, severity, priority_score, priority_level, priority_breakdown_json,
      reporter_id, assigned_department, assigned_authority_id, rejection_reason, authority_response,
      latitude, longitude, public_latitude, public_longitude, address, city, area, postal_code,
      location_accuracy, location_timestamp, recurrence_group_id, recurrence_count, previous_issue_id,
      sensitive_zone, resolved_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const insertTimelineStmt = db.prepare(
    `INSERT INTO issue_timeline (issue_id, actor_id, actor_name, actor_role, event_type, from_status, to_status, department, explanation, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const insertImageStmt = db.prepare(
    `INSERT INTO issue_images (issue_id, uploaded_by, kind, file_url, caption, perceptual_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  const insertSupporterStmt = db.prepare(
    `INSERT OR IGNORE INTO issue_supporters (issue_id, user_id, note, created_at) VALUES (?, ?, ?, ?)`
  );

  interface SeedSpec {
    title: string;
    description: string;
    category: IssueCategory;
    aiConfidence: number;
    status: IssueStatus;
    verificationState: VerificationState;
    severity: SeverityLevel;
    reporterId: number;
    department: string;
    authorityId: number | null;
    rejectionReason?: string;
    authorityResponse?: string;
    lat: number;
    lng: number;
    address: string;
    city: string;
    area: string;
    postalCode: string;
    recurrenceGroupId?: string;
    recurrenceCount?: number;
    previousIssueId?: number;
    sensitiveZone?: string | null;
    createdDaysAgo: number;
    resolvedDaysAgo?: number;
    supporters?: number[];
    imgPrefix: string;
    accent: string;
    includeAfterPhoto?: boolean;
  }

  const createdIds: number[] = [];

  const createSeedIssue = (spec: SeedSpec): { id: number; fixtraceId: string } => {
    const fixtraceId = generateNextFixtraceId();
    const createdAt = daysAgoIso(spec.createdDaysAgo);
    const resolvedAt = spec.resolvedDaysAgo != null ? daysAgoIso(spec.resolvedDaysAgo) : null;
    const updatedAt = resolvedAt || daysAgoIso(Math.max(0, spec.createdDaysAgo - 1));
    const { publicLat, publicLng } = fuzzLocationForPublic(spec.lat, spec.lng, fixtraceId, 40);

    const priority = computeExplainablePriority({
      category: spec.category,
      severity: spec.severity,
      supportersCount: spec.supporters?.length || 0,
      recurrenceCount: spec.recurrenceCount || 1,
      createdAtIso: createdAt,
      sensitiveZone: spec.sensitiveZone ?? null,
      status: spec.status,
    });

    const id = Number(
      insertIssueStmt.run(
        fixtraceId,
        spec.title,
        spec.description,
        spec.category,
        spec.category,
        spec.aiConfidence,
        'AI visual analysis matched surface defect cues; verified by citizen on submission.',
        spec.status,
        spec.verificationState,
        spec.severity,
        priority.score,
        priority.level,
        JSON.stringify(priority),
        spec.reporterId,
        spec.department,
        spec.authorityId,
        spec.rejectionReason ?? null,
        spec.authorityResponse ?? null,
        spec.lat,
        spec.lng,
        publicLat,
        publicLng,
        spec.address,
        spec.city,
        spec.area,
        spec.postalCode,
        12.4,
        createdAt,
        spec.recurrenceGroupId ?? null,
        spec.recurrenceCount ?? 1,
        spec.previousIssueId ?? null,
        spec.sensitiveZone ?? null,
        resolvedAt,
        createdAt,
        updatedAt
      ).lastInsertRowid
    );

    createdIds.push(id);

    const beforeAsset = createEvidenceSvgFile(
      `${spec.imgPrefix}-before.svg`,
      `${fixtraceId} · ${spec.area}`,
      `CAPTURED ${createdAt.slice(0, 10)} · ${spec.lat.toFixed(4)}N, ${spec.lng.toFixed(4)}E`,
      spec.accent,
      'INITIAL EVIDENCE',
      'before'
    );

    insertImageStmt.run(
      id,
      spec.reporterId,
      'INITIAL',
      beforeAsset.fileUrl,
      'Initial field evidence captured via FIXTRACE',
      beforeAsset.perceptualHash,
      createdAt
    );

    if (spec.includeAfterPhoto) {
      const afterAsset = createEvidenceSvgFile(
        `${spec.imgPrefix}-after.svg`,
        `${fixtraceId} · Post-Repair Inspection`,
        `REPAIR LOGGED ${(resolvedAt || updatedAt).slice(0, 10)} · ${spec.department}`,
        '#10B981',
        'AFTER-REPAIR PROOF',
        'after'
      );
      insertImageStmt.run(
        id,
        spec.authorityId || authRoadsId,
        'REPAIR_AFTER',
        afterAsset.fileUrl,
        'Post-repair photographic proof submitted by municipal crew',
        afterAsset.perceptualHash,
        resolvedAt || updatedAt
      );

      db.prepare(
        `INSERT INTO repair_verifications (issue_id, submitted_by, verdict, notes, image_url, ai_comparison_json, created_at)
         VALUES (?, ?, 'SUBMITTED_REPAIR', ?, ?, ?, ?)`
      ).run(
        id,
        spec.authorityId || authRoadsId,
        spec.authorityResponse || 'Cold-mix bituminous resurfacing completed and compacted.',
        afterAsset.fileUrl,
        JSON.stringify({
          visualChangeScore: 0.74,
          assessment:
            'Substantial visual change detected between original defect and after-repair evidence. Proceed with citizen confirmation.',
          confidence: 0.77,
          caveat:
            'AI comparison assists reviewers by detecting visual change; human verification is required to certify repair.',
          signals: [
            'Perceptual structural delta: 74% change detected between before & after captures.',
            'Distinct surface composition recorded after maintenance.',
          ],
        }),
        resolvedAt || updatedAt
      );
    }

    if (spec.supporters) {
      for (const supUid of spec.supporters) {
        insertSupporterStmt.run(id, supUid, 'Confirmed hazard still active during commute.', daysAgoIso(Math.max(0, spec.createdDaysAgo - 1)));
      }
    }

    // Seed chronological timeline
    const reporterName =
      spec.reporterId === citizen1Id
        ? 'Ananya Sharma'
        : spec.reporterId === citizen2Id
          ? 'Rohan Mehta'
          : 'Meera Krishnan';
    insertTimelineStmt.run(
      id,
      spec.reporterId,
      reporterName,
      'CITIZEN',
      'ISSUE_SUBMITTED',
      null,
      'SUBMITTED',
      spec.department,
      `Reported via FIXTRACE GPS + AI triage at ${spec.address}.`,
      createdAt
    );

    if (spec.recurrenceCount && spec.recurrenceCount > 1) {
      insertTimelineStmt.run(
        id,
        null,
        'FIXTRACE Memory Engine',
        'SYSTEM',
        'RECURRENCE_DETECTED',
        'SUBMITTED',
        'SUBMITTED',
        spec.department,
        `RECURRING PROBLEM ALERT: Occurrence #${spec.recurrenceCount} linked to hotspot group ${spec.recurrenceGroupId}. Previous repairs failed to hold permanently.`,
        createdAt
      );
    }

    if (spec.status !== 'SUBMITTED') {
      const authName = spec.authorityId === authDrainId ? 'Priya Iyer' : 'Vikram Nair';
      if (spec.status === 'REJECTED') {
        insertTimelineStmt.run(
          id,
          spec.authorityId || authRoadsId,
          authName,
          'AUTHORITY',
          'STATUS_REJECTED',
          'SUBMITTED',
          'REJECTED',
          spec.department,
          spec.rejectionReason || 'Location falls inside private gated apartment campus outside municipal jurisdiction.',
          updatedAt
        );
      } else {
        insertTimelineStmt.run(
          id,
          spec.authorityId || authRoadsId,
          authName,
          'AUTHORITY',
          'STATUS_ACCEPTED',
          'SUBMITTED',
          'ACCEPTED',
          spec.department,
          `Validated and accepted by ${spec.department}.`,
          daysAgoIso(Math.max(0, spec.createdDaysAgo - 1))
        );
        if (['ASSIGNED', 'IN_PROGRESS', 'VERIFICATION_PENDING', 'VERIFIED', 'REOPENED'].includes(spec.status)) {
          insertTimelineStmt.run(
            id,
            spec.authorityId || authRoadsId,
            authName,
            'AUTHORITY',
            'STATUS_IN_PROGRESS',
            'ACCEPTED',
            'IN_PROGRESS',
            spec.department,
            `Field maintenance crew dispatched to ${spec.area}.`,
            daysAgoIso(Math.max(0, spec.createdDaysAgo - 2))
          );
        }
        if (['VERIFICATION_PENDING', 'VERIFIED', 'REOPENED'].includes(spec.status)) {
          insertTimelineStmt.run(
            id,
            spec.authorityId || authRoadsId,
            authName,
            'AUTHORITY',
            'REPAIR_EVIDENCE_UPLOADED',
            'IN_PROGRESS',
            'VERIFICATION_PENDING',
            spec.department,
            spec.authorityResponse || 'Repair completed and photographic evidence uploaded for citizen verification.',
            resolvedAt || updatedAt
          );
        }
        if (spec.status === 'VERIFIED') {
          insertTimelineStmt.run(
            id,
            spec.reporterId,
            reporterName,
            'CITIZEN',
            'REPAIR_VERIFIED',
            'VERIFICATION_PENDING',
            'VERIFIED',
            spec.department,
            'Citizen inspected site and confirmed repair quality.',
            daysAgoIso(Math.max(0, (spec.resolvedDaysAgo || 1) - 1))
          );
        }
        if (spec.status === 'REOPENED') {
          insertTimelineStmt.run(
            id,
            spec.reporterId,
            reporterName,
            'CITIZEN',
            'VERIFICATION_FAILED_REOPENED',
            'VERIFICATION_PENDING',
            'REOPENED',
            spec.department,
            'Patch washed away within 48 hours of rainfall. Repair verification disputed and issue reopened.',
            daysAgoIso(1)
          );
        }
      }
    }

    return { id, fixtraceId };
  };

  // === HOTSPOT 1: Indiranagar 100 Feet Road Recurring Pothole (3 occurrences!) ===
  const h1a = createSeedIssue({
    title: 'Deep carriageway pothole near 12th Main Signal',
    description: 'Two-wheelers swerving sharply around a 2-foot crater on Indiranagar 100 Feet Road northbound lane.',
    category: 'pothole',
    aiConfidence: 0.91,
    status: 'VERIFIED',
    verificationState: 'VERIFIED',
    severity: 'HIGH',
    reporterId: citizen2Id,
    department: 'Roads & Highways',
    authorityId: authRoadsId,
    authorityResponse: 'Filled with cold-mix asphalt patch by Ward 80 crew.',
    lat: 12.9784,
    lng: 77.6408,
    address: '100 Feet Road & 12th Main Junction, Indiranagar, Bengaluru',
    city: 'Bengaluru',
    area: 'Indiranagar',
    postalCode: '560038',
    recurrenceGroupId: 'REC-INDIRANAGAR-100FT',
    recurrenceCount: 1,
    sensitiveZone: 'High-Traffic Transit Arterial',
    createdDaysAgo: 112,
    resolvedDaysAgo: 105,
    supporters: [citizen1Id],
    imgPrefix: 'seed-ind-1',
    accent: '#F59E0B',
    includeAfterPhoto: true,
  });

  const h1b = createSeedIssue({
    title: 'Asphalt patch collapsed again at 100ft Rd 12th Main',
    description: 'Previous patch from 2 months ago disintegrated after monsoon showers, exposing loose gravel and rebar.',
    category: 'pothole',
    aiConfidence: 0.89,
    status: 'VERIFIED',
    verificationState: 'VERIFIED',
    severity: 'HIGH',
    reporterId: citizen1Id,
    department: 'Roads & Highways',
    authorityId: authRoadsId,
    authorityResponse: 'Hot-mix resurfacing applied across 3m strip.',
    lat: 12.9786,
    lng: 77.6409,
    address: '100 Feet Road near 12th Main, Indiranagar, Bengaluru',
    city: 'Bengaluru',
    area: 'Indiranagar',
    postalCode: '560038',
    recurrenceGroupId: 'REC-INDIRANAGAR-100FT',
    recurrenceCount: 2,
    previousIssueId: h1a.id,
    sensitiveZone: 'High-Traffic Transit Arterial',
    createdDaysAgo: 54,
    resolvedDaysAgo: 46,
    supporters: [citizen2Id, citizen3Id],
    imgPrefix: 'seed-ind-2',
    accent: '#F59E0B',
    includeAfterPhoto: true,
  });

  const h1c = createSeedIssue({
    title: 'Recurring sunken pothole reopened on Indiranagar 100ft Rd',
    description: 'Third failure at exact same junction this year. Water seepage beneath sub-base appears to be eroding every temporary patch.',
    category: 'pothole',
    aiConfidence: 0.93,
    status: 'IN_PROGRESS',
    verificationState: 'REPAIR_PENDING',
    severity: 'CRITICAL',
    reporterId: citizen1Id,
    department: 'Roads & Highways',
    authorityId: authRoadsId,
    authorityResponse: 'Escalated to Structural Roads Division for full sub-base excavation rather than surface patching.',
    lat: 12.9785,
    lng: 77.6407,
    address: '100 Feet Road, 12th Main Crossing, Indiranagar, Bengaluru',
    city: 'Bengaluru',
    area: 'Indiranagar',
    postalCode: '560038',
    recurrenceGroupId: 'REC-INDIRANAGAR-100FT',
    recurrenceCount: 3,
    previousIssueId: h1b.id,
    sensitiveZone: 'High-Traffic Transit Arterial',
    createdDaysAgo: 5,
    supporters: [citizen2Id, citizen3Id],
    imgPrefix: 'seed-ind-3',
    accent: '#EF4444',
  });

  // === HOTSPOT 2: Koramangala Hospital Corridor Blocked Stormwater Drain (2 occurrences) ===
  const h2a = createSeedIssue({
    title: 'Clogged stormwater drain flooding hospital entry lane',
    description: 'Heavy silt and plastic buildup blocking grate outside St. John Hospital emergency gate.',
    category: 'drainage_problems',
    aiConfidence: 0.87,
    status: 'VERIFIED',
    verificationState: 'VERIFIED',
    severity: 'CRITICAL',
    reporterId: citizen3Id,
    department: 'Stormwater & Drainage',
    authorityId: authDrainId,
    authorityResponse: 'Jetting truck cleared 40m culvert and replaced broken iron grill.',
    lat: 12.9352,
    lng: 77.6245,
    address: '80 Feet Road near Hospital Gate, Koramangala, Bengaluru',
    city: 'Bengaluru',
    area: 'Koramangala',
    postalCode: '560034',
    recurrenceGroupId: 'REC-KORAMANGALA-DRAIN',
    recurrenceCount: 1,
    sensitiveZone: 'Hospital / Emergency Corridor',
    createdDaysAgo: 68,
    resolvedDaysAgo: 63,
    supporters: [citizen1Id],
    imgPrefix: 'seed-kor-1',
    accent: '#38BDF8',
    includeAfterPhoto: true,
  });

  createSeedIssue({
    title: 'Stormwater drain overflowing again outside Koramangala Hospital',
    description: 'Knee-deep stagnant water returning at the same blocked inlet despite prior jetting clearance. Needs culvert widening.',
    category: 'drainage_problems',
    aiConfidence: 0.9,
    status: 'VERIFICATION_PENDING',
    verificationState: 'VERIFICATION_PENDING',
    severity: 'CRITICAL',
    reporterId: citizen1Id,
    department: 'Stormwater & Drainage',
    authorityId: authDrainId,
    authorityResponse: 'Desilting completed and high-flow baffle grate installed. Ready for citizen confirmation.',
    lat: 12.9354,
    lng: 77.6247,
    address: '80 Feet Road Emergency Gate, Koramangala, Bengaluru',
    city: 'Bengaluru',
    area: 'Koramangala',
    postalCode: '560034',
    recurrenceGroupId: 'REC-KORAMANGALA-DRAIN',
    recurrenceCount: 2,
    previousIssueId: h2a.id,
    sensitiveZone: 'Hospital / Emergency Corridor',
    createdDaysAgo: 6,
    resolvedDaysAgo: 1,
    supporters: [citizen2Id, citizen3Id],
    imgPrefix: 'seed-kor-2',
    accent: '#38BDF8',
    includeAfterPhoto: true,
  });

  // === HOTSPOT 3: MG Road Metro Dark Streetlight Cluster (2 occurrences) ===
  const h3a = createSeedIssue({
    title: 'Three consecutive streetlights out near MG Road Metro Exit B',
    description: 'Pedestrian crossing completely dark after 7 PM, creating severe safety risk for commuters.',
    category: 'broken_streetlight',
    aiConfidence: 0.85,
    status: 'VERIFIED',
    verificationState: 'VERIFIED',
    severity: 'HIGH',
    reporterId: citizen2Id,
    department: 'Street Lighting & Electrical',
    authorityId: authRoadsId,
    authorityResponse: 'Replaced LED driver modules on poles #41-#43.',
    lat: 12.9756,
    lng: 77.6066,
    address: 'MG Road Metro Exit B, Central Business District, Bengaluru',
    city: 'Bengaluru',
    area: 'MG Road',
    postalCode: '560001',
    recurrenceGroupId: 'REC-MGROAD-LIGHTS',
    recurrenceCount: 1,
    sensitiveZone: 'High-Traffic Transit Arterial',
    createdDaysAgo: 44,
    resolvedDaysAgo: 40,
    imgPrefix: 'seed-mg-1',
    accent: '#F59E0B',
    includeAfterPhoto: true,
  });

  createSeedIssue({
    title: 'Streetlight feeder outage returned at MG Road Metro Exit B',
    description: 'Same three LED poles dark again since Tuesday night; likely underground feeder cable short.',
    category: 'broken_streetlight',
    aiConfidence: 0.88,
    status: 'ASSIGNED',
    verificationState: 'REPAIR_PENDING',
    severity: 'HIGH',
    reporterId: citizen1Id,
    department: 'Street Lighting & Electrical',
    authorityId: authRoadsId,
    authorityResponse: 'Assigned to Underground Electrical Fault team for feeder diagnostics.',
    lat: 12.9758,
    lng: 77.6064,
    address: 'MG Road & Brigade Junction, Bengaluru',
    city: 'Bengaluru',
    area: 'MG Road',
    postalCode: '560001',
    recurrenceGroupId: 'REC-MGROAD-LIGHTS',
    recurrenceCount: 2,
    previousIssueId: h3a.id,
    sensitiveZone: 'High-Traffic Transit Arterial',
    createdDaysAgo: 4,
    supporters: [citizen2Id],
    imgPrefix: 'seed-mg-2',
    accent: '#F59E0B',
  });

  // === Additional Issues Covering All Remaining Statuses ===
  createSeedIssue({
    title: 'Burst municipal water pipeline wasting clean water on 27th Main',
    description: 'Pressurized water gushing from roadside valve chamber for over 18 hours, eroding adjacent shoulder.',
    category: 'water_leakage',
    aiConfidence: 0.86,
    status: 'SUBMITTED',
    verificationState: 'REPAIR_PENDING',
    severity: 'HIGH',
    reporterId: citizen1Id,
    department: 'Water Supply & Pipelines',
    authorityId: null,
    lat: 12.9121,
    lng: 77.6446,
    address: '27th Main Road, HSR Layout Sector 2, Bengaluru',
    city: 'Bengaluru',
    area: 'HSR Layout',
    postalCode: '560102',
    createdDaysAgo: 1,
    supporters: [citizen3Id],
    imgPrefix: 'seed-hsr-water',
    accent: '#38BDF8',
  });

  createSeedIssue({
    title: 'Broken footpath slabs outside Jayanagar Public School',
    description: 'Exposed storm drain gap and cracked concrete slabs forcing schoolchildren onto main traffic lane.',
    category: 'damaged_footpath',
    aiConfidence: 0.82,
    status: 'REOPENED',
    verificationState: 'VERIFICATION_FAILED',
    severity: 'HIGH',
    reporterId: citizen1Id,
    department: 'Urban Mobility & Pedestrian Safety',
    authorityId: authRoadsId,
    authorityResponse: 'Temporary concrete leveling performed; reopening triggered after citizen disputed loose slab.',
    lat: 12.9279,
    lng: 77.5838,
    address: '4th Block Shopping Complex Road, Jayanagar, Bengaluru',
    city: 'Bengaluru',
    area: 'Jayanagar',
    postalCode: '560011',
    sensitiveZone: 'School / Educational Zone',
    createdDaysAgo: 9,
    resolvedDaysAgo: 3,
    supporters: [citizen2Id],
    imgPrefix: 'seed-jay-foot',
    accent: '#F97316',
    includeAfterPhoto: true,
  });

  createSeedIssue({
    title: 'Overflowing illegal garbage dump beside Whitefield Bus Stop',
    description: 'Three days of uncollected solid waste and construction rubble encroaching half the bus bay.',
    category: 'garbage_accumulation',
    aiConfidence: 0.89,
    status: 'ACCEPTED',
    verificationState: 'REPAIR_PENDING',
    severity: 'MEDIUM',
    reporterId: citizen2Id,
    department: 'Sanitation & Solid Waste',
    authorityId: authDrainId,
    authorityResponse: 'Accepted by Solid Waste Management; compactor truck scheduled for morning shift.',
    lat: 12.9698,
    lng: 77.75,
    address: 'Whitefield Main Road near ITPL Bus Bay, Bengaluru',
    city: 'Bengaluru',
    area: 'Whitefield',
    postalCode: '560066',
    sensitiveZone: 'High-Traffic Transit Arterial',
    createdDaysAgo: 3,
    imgPrefix: 'seed-wf-garb',
    accent: '#10B981',
  });

  createSeedIssue({
    title: 'Cracked driveway tiles inside private apartment basement',
    description: 'Parking ramp tiles cracked near Tower B entrance.',
    category: 'other_civic',
    aiConfidence: 0.64,
    status: 'REJECTED',
    verificationState: 'REPAIR_PENDING',
    severity: 'LOW',
    reporterId: citizen1Id,
    department: 'General Civic Infrastructure',
    authorityId: authRoadsId,
    rejectionReason:
      'Location verified inside private residential society premises outside municipal public road jurisdiction. Citizen may submit public-road boundary evidence for reconsideration.',
    authorityResponse:
      'Outside municipal jurisdiction (private premises). Submit proof if adjacent to public footpath.',
    lat: 12.9312,
    lng: 77.618,
    address: '6th Block Inner Lane, Koramangala, Bengaluru',
    city: 'Bengaluru',
    area: 'Koramangala',
    postalCode: '560095',
    createdDaysAgo: 7,
    imgPrefix: 'seed-rej',
    accent: '#EF4444',
  });

  // Seed initial notifications for Ananya Sharma (citizen1)
  const insertNotif = db.prepare(
    `INSERT INTO notifications (user_id, issue_id, fixtrace_id, type, title, message, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertNotif.run(
    citizen1Id,
    h1c.id,
    h1c.fixtraceId,
    'RECURRENCE_ALERT',
    `Recurring Hotspot Escalated (${h1c.fixtraceId})`,
    'Your report on Indiranagar 100ft Road was linked to 2 prior repairs and escalated to Structural Roads Division.',
    0,
    daysAgoIso(2)
  );
  insertNotif.run(
    citizen1Id,
    createdIds[4],
    'FX-2026-00005',
    'VERIFICATION_PENDING',
    'Repair Verification Pending (FX-2026-00005)',
    'Stormwater & Drainage uploaded after-repair photographic proof for Koramangala Hospital Gate. Please review and verify.',
    0,
    daysAgoIso(1)
  );
  insertNotif.run(
    citizen1Id,
    createdIds[10],
    'FX-2026-00011',
    'STATUS_REJECTED',
    'Complaint Rejected with Explanation (FX-2026-00011)',
    'Authority determined location lies on private premises. You can upload additional evidence to request reconsideration.',
    1,
    daysAgoIso(5)
  );

  // Seed Audit Log entries
  const insertAudit = db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, details_json, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertAudit.run(
    adminId,
    'admin@fixtrace.demo',
    'ADMIN',
    'PLATFORM_INITIALIZED',
    'system',
    'fixtrace-v1',
    JSON.stringify({ seededDemoIssues: createdIds.length, recurringHotspots: 3 }),
    '127.0.0.1',
    daysAgoIso(10)
  );
  insertAudit.run(
    authRoadsId,
    'vikram.nair@authority.fixtrace.demo',
    'AUTHORITY',
    'ISSUE_STATUS_CHANGED',
    'issue',
    h1c.fixtraceId,
    JSON.stringify({ from: 'ACCEPTED', to: 'IN_PROGRESS', department: 'Roads & Highways' }),
    '127.0.0.1',
    daysAgoIso(2)
  );
}

// Allow direct execution via `npm run seed`
if (import.meta.url === `file://${process.argv[1]}`) {
  getDb();
  seedDatabaseIfEmpty();
  console.log('FIXTRACE database seeded successfully.');
}
