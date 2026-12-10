import { z } from 'zod';
import { ROLES } from './roles';

/** Ghana's ordered levels; organisations elsewhere add their own system. */
export const GHANA_LEVELS = [
  'KG1', 'KG2',
  'P1', 'P2', 'P3', 'P4', 'P5', 'P6',
  'JHS1', 'JHS2', 'JHS3',
  'SHS1', 'SHS2', 'SHS3',
  'Adult',
] as const;

export const SUBJECTS = ['Maths', 'English', 'Science', 'ICT', 'Business', 'Creative Arts'] as const;
export type Subject = (typeof SUBJECTS)[number];

export type AgeBand = 'under13' | '13to17' | 'adult';

export function ageBand(birthYear: number, now = new Date()): AgeBand {
  const age = now.getFullYear() - birthYear;
  return age < 13 ? 'under13' : age < 18 ? '13to17' : 'adult';
}

/** Firestore paths: the org is always in the path so rules can check it alone. */
export const paths = {
  user: (uid: string) => `users/${uid}`,
  org: (o: string) => `orgs/${o}`,
  centre: (o: string, c: string) => `orgs/${o}/centres/${c}`,
  member: (o: string, uid: string) => `orgs/${o}/members/${uid}`,
  learnerProfile: (o: string, uid: string) => `orgs/${o}/learnerProfiles/${uid}`,
  class: (o: string, c: string) => `orgs/${o}/classes/${c}`,
  enrolment: (o: string, c: string, uid: string) => `orgs/${o}/classes/${c}/enrolments/${uid}`,
  announcement: (o: string, c: string, id: string) => `orgs/${o}/classes/${c}/announcements/${id}`,
  assignment: (o: string, c: string, id: string) => `orgs/${o}/classes/${c}/assignments/${id}`,
  lesson: (o: string, id: string) => `orgs/${o}/lessons/${id}`,
  quiz: (o: string, id: string) => `orgs/${o}/quizzes/${id}`,
  quizKeys: (o: string, id: string) => `orgs/${o}/quizzes/${id}/keys/answers`,
  attempt: (o: string, id: string) => `orgs/${o}/attempts/${id}`,
  progress: (o: string, uid: string) => `orgs/${o}/progress/${uid}`,
  xp: (o: string, id: string) => `orgs/${o}/xpLedger/${id}`,
  bizChallenge: (o: string, b: string) => `orgs/${o}/bizChallenges/${b}`,
  venture: (o: string, b: string, v: string) => `orgs/${o}/bizChallenges/${b}/ventures/${v}`,
  ventureLedger: (o: string, b: string, v: string, e: string) => `orgs/${o}/bizChallenges/${b}/ventures/${v}/ledger/${e}`,
  ventureDecision: (o: string, b: string, v: string, r: number) => `orgs/${o}/bizChallenges/${b}/ventures/${v}/decisions/${r}`,
  project: (o: string, id: string) => `orgs/${o}/projects/${id}`,
  gallery: (id: string) => `gallery/${id}`,
  report: (id: string) => `reports/${id}`,
  billing: (o: string) => `orgs/${o}/billing/current`,
  audit: (id: string) => `auditLog/${id}`,
} as const;

// ---- Callable function inputs (validated on the server with zod) ----

const id = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
const name = z.string().trim().min(1).max(80);

export const SignupOrgInput = z.object({
  /** A school (or any learning group) or a family paying for its own children. */
  kind: z.enum(['school', 'family']).default('school'),
  orgName: name,
  centreWord: z.string().trim().min(1).max(20).default('centre'),
  country: z.string().length(2),
  educationSystemId: id.default('ghana'),
  /** Families get a single "Home" centre made for them. */
  centres: z.array(z.object({ name, region: z.string().trim().max(60) })).max(20).default([]),
  adminDisplayName: name,
});

export const StartCheckoutInput = z.object({
  orgId: id,
  planId: id,
  /** Where the payment page sends the payer back to (our billing page). */
  callbackUrl: z.string().url().max(300),
});

export const ConfirmPaymentInput = z.object({ orgId: id, reference: id });

export const GrantAccessInput = z.object({
  orgId: id,
  planId: id,
  months: z.number().int().min(1).max(36),
  note: z.string().trim().max(200).default(''),
});

export const ResetLearnerPasswordInput = z.object({ orgId: id, uid: id });

export const CreateMemberInput = z.object({
  orgId: id,
  role: z.enum(ROLES),
  centreIds: z.array(id).max(20),
  displayName: name,
  /** Username for teacher-created learner accounts (no email needed). */
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._]{3,24}$/).nullish().transform((v) => v ?? undefined),
  email: z.string().email().nullish().transform((v) => v ?? undefined),
  learner: z
    .object({
      legalName: name,
      birthYear: z.number().int().min(1920).max(2030),
      level: z.string().max(10),
      guardianContact: z.string().trim().max(120),
      consentRecorded: z.boolean(),
    })
    .nullish().transform((v) => v ?? undefined),
});

export const CreateClassInput = z.object({
  orgId: id,
  centreId: id,
  name,
  level: z.string().max(10),
  subjects: z.array(z.enum(SUBJECTS)).min(1),
});

export const JoinClassInput = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6}$/) });

export const SubmitQuizInput = z.object({
  orgId: id,
  quizId: id,
  attemptId: id,
  answers: z.record(z.string(), z.union([z.string().max(200), z.number(), z.array(z.string().max(200)).max(10)])),
});

export const SubmitDecisionInput = z.object({
  orgId: id,
  challengeId: id,
  round: z.number().int().min(1).max(20),
  decision: z.object({
    supplierId: id,
    buyQty: z.number().int().min(0).max(1000),
    marketId: id,
    sellPrice: z.number().int().min(1).max(1_000_000),
    storage: z.enum(['basic', 'cool']),
  }),
});

export const SubmitGameInput = z.object({
  orgId: id,
  gameId: z.enum(['math-race', 'typing-ninja', 'word-hunter']),
  sessionId: id,
  level: z.number().int().min(1).max(10),
  moves: z.array(z.unknown()).max(500),
});

export const CompleteLessonInput = z.object({ orgId: id, lessonId: id, checkAnswers: z.record(z.string(), z.string()) });

export type SignupOrgInput = z.infer<typeof SignupOrgInput>;
export type CreateMemberInput = z.infer<typeof CreateMemberInput>;
export type SubmitQuizInput = z.infer<typeof SubmitQuizInput>;
export type SubmitDecisionInput = z.infer<typeof SubmitDecisionInput>;

/** Six-character join code without look-alike characters (no 0/O, 1/I). */
export function makeJoinCode(rng: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => alphabet[Math.floor(rng() * alphabet.length)]).join('');
}

// ---- Lessons: structured blocks stored as JSON (no rich-text CMS) ----

export type LessonBlock =
  | { type: 'heading'; text: string }
  | { type: 'text'; text: string }
  | { type: 'image'; r2Key: string; alt: string; emoji?: string }
  | { type: 'video'; url: string; title: string }
  | { type: 'check'; id: string; prompt: string; options: string[]; answer: string; explain: string }
  | { type: 'tip'; emoji: string; text: string }
  /** Fun activities: instant feedback in the browser, low stakes, no XP of their own. */
  | { type: 'match'; id: string; prompt: string; pairs: [string, string][] }
  | { type: 'order'; id: string; prompt: string; items: string[] }
  | { type: 'sort'; id: string; prompt: string; bins: [string, string]; items: { text: string; bin: 0 | 1 }[] }
  | { type: 'fill'; id: string; prompt: string; answer: string; accept?: string[]; hint: string }
  | { type: 'flashcards'; cards: { front: string; back: string }[] };

export interface Lesson {
  id: string;
  title: string;
  subject: Subject;
  level: string;
  minutes: number;
  emoji: string;
  blocks: LessonBlock[];
}
