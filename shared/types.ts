export type UserRole = 'CITIZEN' | 'AUTHORITY' | 'ADMIN';

export type IssueCategory =
  | 'pothole'
  | 'road_damage'
  | 'garbage_accumulation'
  | 'broken_streetlight'
  | 'water_leakage'
  | 'damaged_footpath'
  | 'drainage_problems'
  | 'other_civic';

export type IssueStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'VERIFICATION_PENDING'
  | 'VERIFIED'
  | 'REOPENED';

export type VerificationState =
  | 'REPAIR_PENDING'
  | 'EVIDENCE_RECEIVED'
  | 'VERIFICATION_PENDING'
  | 'VERIFIED'
  | 'VERIFICATION_FAILED'
  | 'REOPENED';

export type PriorityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type SeverityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface PriorityFactor {
  code: string;
  label: string;
  points: number;
  maxPoints: number;
  explanation: string;
}

export interface PriorityBreakdown {
  score: number;
  level: PriorityLevel;
  factors: PriorityFactor[];
  computedAt: string;
}

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  department: string | null;
  isVerified: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface IssueImage {
  id: number;
  issueId: number;
  uploadedBy: number;
  uploaderName?: string;
  uploaderRole?: UserRole;
  kind: 'INITIAL' | 'CITIZEN_EVIDENCE' | 'REPAIR_AFTER' | 'VERIFICATION';
  fileUrl: string;
  caption: string | null;
  perceptualHash: string | null;
  createdAt: string;
}

export interface TimelineEntry {
  id: number;
  issueId: number;
  actorId: number | null;
  actorName: string;
  actorRole: string;
  eventType: string;
  fromStatus: IssueStatus | null;
  toStatus: IssueStatus | null;
  department: string | null;
  explanation: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface RepairVerificationRecord {
  id: number;
  issueId: number;
  submittedBy: number;
  submitterName: string;
  submitterRole: UserRole;
  verdict: 'SUBMITTED_REPAIR' | 'CONFIRMED' | 'DISPUTED' | 'EVIDENCE_ADDED';
  notes: string;
  imageUrl: string | null;
  aiComparison: {
    visualChangeScore: number;
    assessment: string;
    confidence: number;
    caveat: string;
    signals: string[];
  } | null;
  createdAt: string;
}

export interface IssueSummary {
  id: number;
  fixtraceId: string;
  title: string;
  description: string;
  category: IssueCategory;
  aiPredictedCategory: IssueCategory | null;
  aiConfidence: number | null;
  aiNotes: string | null;
  status: IssueStatus;
  verificationState: VerificationState;
  severity: SeverityLevel;
  priorityScore: number;
  priorityLevel: PriorityLevel;
  priorityBreakdown: PriorityBreakdown;
  reporterId: number;
  reporterName: string;
  assignedDepartment: string | null;
  assignedAuthorityId: number | null;
  assignedAuthorityName: string | null;
  rejectionReason: string | null;
  authorityResponse: string | null;
  latitude: number;
  longitude: number;
  isApproximateLocation: boolean;
  address: string;
  city: string;
  area: string;
  postalCode: string | null;
  locationAccuracy: number | null;
  locationTimestamp: string;
  supportersCount: number;
  evidenceCount: number;
  recurrenceGroupId: string | null;
  recurrenceCount: number;
  previousIssueId: number | null;
  previousFixtraceId: string | null;
  sensitiveZone: string | null;
  primaryImageUrl: string | null;
  createdAt: string;
  updatedAt: string;
  userHasSupported?: boolean;
}

export interface IssueDetail extends IssueSummary {
  images: IssueImage[];
  timeline: TimelineEntry[];
  verifications: RepairVerificationRecord[];
  relatedRecurrences: Array<{
    id: number;
    fixtraceId: string;
    title: string;
    status: IssueStatus;
    createdAt: string;
    resolvedAt: string | null;
    assignedDepartment: string | null;
  }>;
}

export interface NotificationItem {
  id: number;
  userId: number;
  issueId: number | null;
  fixtraceId: string | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface DuplicateCandidate {
  issue: IssueSummary;
  distanceMeters: number;
  overallScore: number;
  reasons: string[];
  breakdown: {
    proximityScore: number;
    categoryScore: number;
    textScore: number;
    imageScore: number;
    recencyScore: number;
  };
}

export const CATEGORY_META: Record<
  IssueCategory,
  { label: string; department: string; hazardWeight: number; shortLabel: string }
> = {
  pothole: {
    label: 'Pothole',
    shortLabel: 'Pothole',
    department: 'Roads & Highways',
    hazardWeight: 22,
  },
  road_damage: {
    label: 'Road Damage',
    shortLabel: 'Road Damage',
    department: 'Roads & Highways',
    hazardWeight: 21,
  },
  garbage_accumulation: {
    label: 'Garbage Accumulation',
    shortLabel: 'Sanitation',
    department: 'Sanitation & Solid Waste',
    hazardWeight: 15,
  },
  broken_streetlight: {
    label: 'Broken Streetlight',
    shortLabel: 'Streetlight',
    department: 'Street Lighting & Electrical',
    hazardWeight: 23,
  },
  water_leakage: {
    label: 'Water Leakage',
    shortLabel: 'Water Leak',
    department: 'Water Supply & Pipelines',
    hazardWeight: 20,
  },
  damaged_footpath: {
    label: 'Damaged Footpath',
    shortLabel: 'Footpath',
    department: 'Urban Mobility & Pedestrian Safety',
    hazardWeight: 17,
  },
  drainage_problems: {
    label: 'Drainage Problems',
    shortLabel: 'Drainage',
    department: 'Stormwater & Drainage',
    hazardWeight: 24,
  },
  other_civic: {
    label: 'Other Civic Infrastructure',
    shortLabel: 'Other Civic',
    department: 'General Civic Infrastructure',
    hazardWeight: 14,
  },
};

export const STATUS_META: Record<
  IssueStatus,
  { label: string; color: string; bg: string; border: string }
> = {
  SUBMITTED: {
    label: 'Submitted',
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.12)',
    border: 'rgba(56, 189, 248, 0.3)',
  },
  UNDER_REVIEW: {
    label: 'Under Review',
    color: '#60A5FA',
    bg: 'rgba(96, 165, 250, 0.12)',
    border: 'rgba(96, 165, 250, 0.3)',
  },
  ACCEPTED: {
    label: 'Accepted',
    color: '#34D399',
    bg: 'rgba(52, 211, 153, 0.12)',
    border: 'rgba(52, 211, 153, 0.3)',
  },
  REJECTED: {
    label: 'Rejected',
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.12)',
    border: 'rgba(239, 68, 68, 0.3)',
  },
  ASSIGNED: {
    label: 'Assigned',
    color: '#A78BFA',
    bg: 'rgba(167, 139, 250, 0.12)',
    border: 'rgba(167, 139, 250, 0.3)',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.35)',
  },
  RESOLVED: {
    label: 'Resolved',
    color: '#2DD4BF',
    bg: 'rgba(45, 212, 191, 0.12)',
    border: 'rgba(45, 212, 191, 0.3)',
  },
  VERIFICATION_PENDING: {
    label: 'Verification Pending',
    color: '#FBBF24',
    bg: 'rgba(251, 191, 36, 0.14)',
    border: 'rgba(251, 191, 36, 0.35)',
  },
  VERIFIED: {
    label: 'Verified Repair',
    color: '#10B981',
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.35)',
  },
  REOPENED: {
    label: 'Reopened',
    color: '#F97316',
    bg: 'rgba(249, 115, 22, 0.14)',
    border: 'rgba(249, 115, 22, 0.35)',
  },
};

export const DEPARTMENTS = [
  'Roads & Highways',
  'Street Lighting & Electrical',
  'Sanitation & Solid Waste',
  'Water Supply & Pipelines',
  'Urban Mobility & Pedestrian Safety',
  'Stormwater & Drainage',
  'General Civic Infrastructure',
];
