/**
 * Roles and the capability matrix from the architecture plan.
 * Access = the organisation in the record's path + the caller's membership in it.
 */

export const ROLES = ['student', 'teacher', 'centreAdmin', 'orgAdmin', 'superAdmin'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  student: 'Student',
  teacher: 'Teacher',
  centreAdmin: 'Centre admin',
  orgAdmin: 'Org admin',
  superAdmin: 'Super admin',
};

/** Custom claims, kept well under Firebase's 1,000-byte limit. */
export interface FunpathClaims {
  orgId: string;
  role: Role;
  centreIds: string[];
}

export type Scope = 'none' | 'self' | 'ownClasses' | 'ownCentre' | 'org' | 'platform' | 'audited';

export const CAPABILITIES = {
  seeOwnWork: { student: 'self', teacher: 'none', centreAdmin: 'none', orgAdmin: 'none', superAdmin: 'none' },
  joinClassWithCode: { student: 'self', teacher: 'none', centreAdmin: 'none', orgAdmin: 'none', superAdmin: 'none' },
  createContent: { student: 'none', teacher: 'ownClasses', centreAdmin: 'ownCentre', orgAdmin: 'org', superAdmin: 'none' },
  seeLearnerWork: { student: 'none', teacher: 'ownClasses', centreAdmin: 'ownCentre', orgAdmin: 'org', superAdmin: 'audited' },
  seeLearnerIdentity: { student: 'self', teacher: 'ownClasses', centreAdmin: 'ownCentre', orgAdmin: 'org', superAdmin: 'audited' },
  createAccounts: { student: 'none', teacher: 'ownClasses', centreAdmin: 'ownCentre', orgAdmin: 'org', superAdmin: 'platform' },
  approveGallery: { student: 'none', teacher: 'ownClasses', centreAdmin: 'ownCentre', orgAdmin: 'org', superAdmin: 'platform' },
  compareCentres: { student: 'none', teacher: 'none', centreAdmin: 'none', orgAdmin: 'org', superAdmin: 'platform' },
  manageBilling: { student: 'none', teacher: 'none', centreAdmin: 'self', orgAdmin: 'org', superAdmin: 'platform' },
  platformSettings: { student: 'none', teacher: 'none', centreAdmin: 'none', orgAdmin: 'none', superAdmin: 'platform' },
} as const satisfies Record<string, Record<Role, Scope>>;

export type Capability = keyof typeof CAPABILITIES;

export const CAPABILITY_LABELS: Record<Capability, string> = {
  seeOwnWork: 'See own work, scores, business',
  joinClassWithCode: 'Join a class with a code',
  createContent: 'Create classes, lessons, quizzes, challenges',
  seeLearnerWork: 'See learner work and reports',
  seeLearnerIdentity: 'See learner legal name / guardian contact',
  createAccounts: 'Create learner and teacher accounts',
  approveGallery: 'Approve projects for the gallery',
  compareCentres: 'Compare centres',
  manageBilling: 'Billing and plan',
  platformSettings: 'Platform settings, moderation queue',
};

export function scopeOf(role: Role, capability: Capability): Scope {
  return CAPABILITIES[capability][role];
}

export function can(role: Role, capability: Capability): boolean {
  return scopeOf(role, capability) !== 'none';
}

/** Which roles may a caller create? (Accounts are created downwards only.) */
export function creatableRoles(role: Role): Role[] {
  switch (role) {
    case 'superAdmin':
      return ['orgAdmin'];
    case 'orgAdmin':
      return ['centreAdmin', 'teacher', 'student'];
    case 'centreAdmin':
      return ['teacher', 'student'];
    case 'teacher':
      return ['student'];
    default:
      return [];
  }
}
