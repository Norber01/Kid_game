import type { AccountKind, Billing, PetState, Role, TeamGoal } from '@funpath/shared';
import type { ChallengeConfig, Decision, VentureState, VentureScore } from '@funpath/sim';

export interface UserDoc {
  displayName: string;
  accountType: 'staff' | 'learner';
  defaultOrgId: string;
  ageBand: 'under13' | '13to17' | 'adult' | 'unknown';
  createdAt: number;
}

export interface OrgDoc {
  name: string;
  slug: string;
  centreWord: string;
  country: string;
  educationSystemId: string;
  /** A school/learning group, or a family paying for its own children. */
  kind: AccountKind;
  status: 'active' | 'readOnly';
  /** Nobody but the admin gets in until this is paid up. */
  billing: Billing;
  ownerUid: string;
  /** Families: the class every child is put in, so the parent sees their work. */
  homeClassId?: string;
  /** The owner confirmed, once, that they have parents' permission for the children they add. */
  guardianConsent?: { by: string; at: number };
  createdAt: number;
}

export interface PaymentDoc {
  planId: string;
  amountPesewas: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed';
  method: 'paystack' | 'manual' | 'test';
  by: string;
  createdAt: number;
  paidAt?: number;
  /** Access ran to this time after the payment was applied. */
  paidUntil?: number;
  note?: string;
}

export interface CentreDoc {
  name: string;
  region: string;
  adminIds: string[];
}

export interface MemberDoc {
  role: Role;
  centreIds: string[];
  status: 'active' | 'suspended';
  displayName: string;
  username?: string;
  /** Optional contact details. Nobody signs in with these. */
  contact?: { email?: string; phone?: string };
  /** Classes a learner is enrolled in (maintained by functions). */
  classIds?: string[];
  createdAt: number;
  createdBy: string;
}

export interface LearnerProfileDoc {
  legalName: string;
  birthYear?: number;
  level: string;
  guardianContact: string;
  centreId: string;
  consent: { recorded: boolean; by: string; at: number };
}

export interface ClassDoc {
  centreId: string;
  name: string;
  level: string;
  subjects: string[];
  teacherIds: string[];
  joinCode: string;
  archived: boolean;
  createdAt: number;
  emoji: string;
  /** The whole class's shared XP goal (kept by functions). */
  team?: TeamGoal;
}

export interface EnrolmentDoc {
  displayName: string;
  joinedAt: number;
  status: 'active' | 'removed';
  via: 'code' | 'teacher';
}

export interface AnnouncementDoc {
  text: string;
  authorUid: string;
  authorName: string;
  createdAt: number;
}

export type AssignmentType = 'lesson' | 'quiz' | 'game' | 'business' | 'project';

export interface AssignmentDoc {
  type: AssignmentType;
  refId: string;
  title: string;
  emoji: string;
  dueAt: number;
  createdAt: number;
  createdBy: string;
}

export interface AttemptDoc {
  uid: string;
  displayName: string;
  classIds: string[];
  kind: 'quiz' | 'game' | 'lesson';
  refId: string;
  status: 'started' | 'graded' | 'rejected';
  serverGraded: true;
  startedAt: number;
  submittedAt?: number;
  score?: number;
  maxScore?: number;
  percent?: number;
  /** Game sessions: the server-issued seed and level. */
  seed?: string;
  level?: number;
  detail?: unknown;
}

export interface ProgressDoc {
  uid: string;
  displayName: string;
  centreIds: string[];
  xp: number;
  lessonsDone: string[];
  quizBest: Record<string, number>;
  gameBest: Record<string, number>;
  badges: string[];
  streak: { days: number; lastDay: string };
  xpToday: { day: string; bySource: Record<string, number> };
  /** The learner's pet (set with setPet; it grows with XP). */
  pet?: PetState;
  /** Daily challenge: the last day done and how many in all. */
  daily?: { lastDay: string; count: number; lastScore: number };
  /** Sticker book, filled by the prize wheel. */
  stickers?: string[];
  updatedAt: number;
}

export interface XpEntryDoc {
  uid: string;
  source: string;
  amount: number;
  refId: string;
  at: number;
  memo: string;
}

export interface BizChallengeDoc {
  classId: string;
  title: string;
  config: ChallengeConfig;
  /** Current open round; > config.rounds when finished. */
  round: number;
  status: 'open' | 'finished';
  createdBy: string;
  createdAt: number;
  /** Rebuilt by the server after every round, so learners never read each other's ventures. */
  leaderboard: { ventureId: string; displayName: string; total: number; rank: number; cash: number }[];
}

export interface VentureDoc {
  uid: string;
  displayName: string;
  state: VentureState;
  updatedAt: number;
  score?: VentureScore;
}

export interface DecisionDoc {
  round: number;
  decision: Decision;
  submittedAt: number;
}

export type ProjectType = 'game' | 'website';

export interface ProjectDoc {
  ownerUid: string;
  ownerName: string;
  pseudonym: string;
  classId: string | null;
  type: ProjectType;
  title: string;
  status: 'draft' | 'submitted' | 'approved' | 'changesRequested';
  /** Game: Blockly-style program JSON; website: list of sections. */
  data: unknown;
  feedback?: string;
  updatedAt: number;
}

export interface GalleryDoc {
  orgId: string;
  projectId: string;
  pseudonym: string;
  title: string;
  type: ProjectType;
  scope: 'org' | 'platform';
  data: unknown;
  reactions: Record<string, number>;
  approvedBy: string;
  approvedAt: number;
  hidden: boolean;
}

export interface RollupDoc {
  day: string;
  centres: Record<string, { name: string; learners: number; xp: number; lessons: number; avgQuiz: number; activeToday: number }>;
  builtAt: number;
}

export interface AuditDoc {
  at: number;
  actorUid: string;
  orgId: string;
  action: string;
  target: string;
}

/** orgs/{orgId}/codes/{student|staff}: the codes teachers and students sign in with. */
export interface CodeDoc {
  code: string;
  updatedAt: number;
}

/** loginCodes/{normalized code}: server-only index from a code to its organisation. */
export interface LoginCodeDoc {
  orgId: string;
  kind: 'student' | 'staff';
}
