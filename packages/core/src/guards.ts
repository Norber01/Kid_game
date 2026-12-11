import type { FunpathClaims, Role } from '@funpath/shared';
import { paths } from '@funpath/shared';
import { CoreError, type Ctx } from './store';
import type { AuditDoc, ClassDoc, OrgDoc } from './types';

export function requireAuth(ctx: Ctx): string {
  if (!ctx.uid) throw new CoreError('unauthenticated', 'Please sign in.');
  return ctx.uid;
}

/** The caller must belong to this org. A role in another org grants nothing. */
export function requireMember(ctx: Ctx, orgId: string, roles?: Role[]): FunpathClaims & { uid: string } {
  const uid = requireAuth(ctx);
  const c = ctx.claims;
  if (!c || c.orgId !== orgId) throw new CoreError('permission-denied', 'You are not a member of this organisation.');
  if (roles && !roles.includes(c.role)) throw new CoreError('permission-denied', 'Your role cannot do this.');
  return { ...c, uid };
}

export const STAFF: Role[] = ['teacher', 'centreAdmin', 'orgAdmin'];

/** Can this staff member manage this class? Teachers: own classes; centre admins: own centre; org admins: all. */
export function canManageClass(claims: FunpathClaims & { uid: string }, cls: ClassDoc): boolean {
  switch (claims.role) {
    case 'orgAdmin':
      return true;
    case 'centreAdmin':
      return claims.centreIds.includes(cls.centreId);
    case 'teacher':
      return cls.teacherIds.includes(claims.uid);
    default:
      return false;
  }
}

export async function loadClass(ctx: Ctx, orgId: string, classId: string): Promise<ClassDoc> {
  const cls = await ctx.store.get<ClassDoc>(paths.class(orgId, classId));
  if (!cls) throw new CoreError('not-found', 'Class not found.');
  return cls;
}

export async function requireClassStaff(ctx: Ctx, orgId: string, classId: string) {
  const claims = requireMember(ctx, orgId, STAFF);
  const cls = await loadClass(ctx, orgId, classId);
  if (!canManageClass(claims, cls)) throw new CoreError('permission-denied', 'This is not one of your classes.');
  if (claims.role === 'orgAdmin') await requireNotSchoolBoss(ctx, orgId);
  return { claims, cls };
}

/**
 * A school's boss watches classes through the teachers' pages but does not
 * change them: teachers run classes and students. A family's parent runs
 * their own home class.
 */
export async function requireNotSchoolBoss(ctx: Ctx, orgId: string): Promise<void> {
  const org = await ctx.store.get<OrgDoc>(paths.org(orgId));
  if (org?.kind === 'school')
    throw new CoreError('permission-denied', 'School admins can view classes. Teachers add students and run the classes.');
}

export function newId(ctx: Ctx, prefix = ''): string {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = prefix;
  for (let i = 0; i < 16; i++) s += abc[Math.floor(ctx.random() * abc.length)];
  return s;
}

export async function audit(ctx: Ctx, orgId: string, action: string, target: string): Promise<void> {
  const doc: AuditDoc = { at: ctx.now, actorUid: ctx.uid ?? 'system', orgId, action, target };
  await ctx.store.create(paths.audit(newId(ctx, 'a_')), doc);
}

export function parse<T>(schema: { safeParse(x: unknown): { success: true; data: T } | { success: false; error: { issues: { message: string; path: (string | number)[] }[] } } }, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new CoreError('invalid-argument', issue ? `${issue.path.join('.') || 'input'}: ${issue.message}` : 'Invalid input.');
  }
  return r.data;
}

const ADJ = ['Brave', 'Clever', 'Swift', 'Bright', 'Kind', 'Bold', 'Happy', 'Curious', 'Mighty', 'Calm', 'Sunny', 'Lucky'];
const ANIMAL = ['Gazelle', 'Falcon', 'Tortoise', 'Lion', 'Hornbill', 'Elephant', 'Chameleon', 'Leopard', 'Dolphin', 'Owl', 'Zebra', 'Antelope'];

/** Public name for the gallery: never the learner's real or display name. */
export function pseudonymFor(uid: string): string {
  let h = 0;
  for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `${ADJ[h % ADJ.length]} ${ANIMAL[(h >>> 8) % ANIMAL.length]}`;
}

export function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
