import { CreateClassInput, JoinClassInput, makeJoinCode, paths } from '@funpath/shared';
import { z } from 'zod';
import { audit, newId, parse, requireClassStaff, requireMember, requireNotSchoolBoss, STAFF } from './guards';
import { CoreError, type Ctx } from './store';
import type { AnnouncementDoc, AssignmentDoc, ClassDoc, EnrolmentDoc, MemberDoc } from './types';

const CLASS_EMOJI = ['🦁', '🐘', '🦒', '🦜', '🐢', '🐬', '🦋', '🌻', '🚀', '⭐'];

/** Learners read their own member doc to find their classes (no collection-group query needed). */
export async function addClassToMember(ctx: Ctx, orgId: string, uid: string, classId: string) {
  const m = await ctx.store.get<MemberDoc>(paths.member(orgId, uid));
  if (m && !(m.classIds ?? []).includes(classId)) await ctx.store.set(paths.member(orgId, uid), { ...m, classIds: [...(m.classIds ?? []), classId] });
}

/** Join codes are indexed globally so a learner can join without knowing the org id. */
const joinCodePath = (code: string) => `joinCodes/${code}`;

export async function createClass(ctx: Ctx, input: unknown) {
  const data = parse(CreateClassInput, input);
  const caller = requireMember(ctx, data.orgId, STAFF);
  if (caller.role !== 'orgAdmin' && !caller.centreIds.includes(data.centreId))
    throw new CoreError('permission-denied', 'You can only create classes in your own centre.');
  if (caller.role === 'orgAdmin') await requireNotSchoolBoss(ctx, data.orgId);

  return makeClass(ctx, data.orgId, {
    centreId: data.centreId,
    name: data.name,
    level: data.level,
    subjects: data.subjects,
    teacherIds: caller.role === 'teacher' ? [caller.uid] : [],
  });
}

/** Make a class with a fresh join code (also used for a family's home class). */
export async function makeClass(ctx: Ctx, orgId: string, fields: Pick<ClassDoc, 'centreId' | 'name' | 'level' | 'subjects' | 'teacherIds'>) {
  let code = '';
  for (let i = 0; i < 10 && !code; i++) {
    const c = makeJoinCode(ctx.random);
    if (!(await ctx.store.get(joinCodePath(c)))) code = c;
  }
  if (!code) throw new CoreError('resource-exhausted', 'Could not make a join code. Try again.');

  const classId = newId(ctx, 'k_');
  const cls: ClassDoc = {
    ...fields,
    joinCode: code,
    archived: false,
    createdAt: ctx.now,
    emoji: CLASS_EMOJI[Math.floor(ctx.random() * CLASS_EMOJI.length)]!,
  };
  await ctx.store.create(paths.class(orgId, classId), cls);
  await ctx.store.create(joinCodePath(code), { orgId, classId });
  return { classId, joinCode: code };
}

/** A learner joins with a six-character code; only classes in their own org. */
export async function joinClass(ctx: Ctx, input: unknown) {
  const { code } = parse(JoinClassInput, input);
  const claims = ctx.claims;
  if (!ctx.uid || !claims) throw new CoreError('unauthenticated', 'Please sign in.');
  const target = await ctx.store.get<{ orgId: string; classId: string }>(joinCodePath(code));
  if (!target) throw new CoreError('not-found', 'That code does not match a class. Check it with your teacher.');
  const caller = requireMember(ctx, target.orgId, ['student']);
  const cls = await ctx.store.get<ClassDoc>(paths.class(target.orgId, target.classId));
  if (!cls || cls.archived) throw new CoreError('failed-precondition', 'That class is closed.');
  const member = await ctx.store.get<MemberDoc>(paths.member(target.orgId, caller.uid));
  const enrolment: EnrolmentDoc = {
    displayName: member?.displayName ?? ctx.displayName ?? 'Learner',
    joinedAt: ctx.now,
    status: 'active',
    via: 'code',
  };
  const path = paths.enrolment(target.orgId, target.classId, caller.uid);
  if (await ctx.store.get(path)) return { orgId: target.orgId, classId: target.classId, className: cls.name, alreadyJoined: true };
  await ctx.store.create(path, enrolment);
  await addClassToMember(ctx, target.orgId, caller.uid, target.classId);
  return { orgId: target.orgId, classId: target.classId, className: cls.name, alreadyJoined: false };
}

/** Teachers add learners they created straight into a class. */
export async function enrolLearner(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), classId: z.string(), uid: z.string() }), input);
  await requireClassStaff(ctx, data.orgId, data.classId);
  const member = await ctx.store.get<MemberDoc>(paths.member(data.orgId, data.uid));
  if (!member || member.role !== 'student') throw new CoreError('not-found', 'Learner not found in this organisation.');
  const enrolment: EnrolmentDoc = { displayName: member.displayName, joinedAt: ctx.now, status: 'active', via: 'teacher' };
  await ctx.store.set(paths.enrolment(data.orgId, data.classId, data.uid), enrolment);
  await addClassToMember(ctx, data.orgId, data.uid, data.classId);
  return { ok: true };
}

export async function assignTeacher(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), classId: z.string(), teacherUid: z.string() }), input);
  const { claims, cls } = await requireClassStaff(ctx, data.orgId, data.classId);
  if (claims.role === 'teacher') throw new CoreError('permission-denied', 'Ask your centre admin to add teachers.');
  const t = await ctx.store.get<MemberDoc>(paths.member(data.orgId, data.teacherUid));
  if (!t || t.role !== 'teacher') throw new CoreError('not-found', 'Teacher not found.');
  if (!cls.teacherIds.includes(data.teacherUid))
    await ctx.store.set(paths.class(data.orgId, data.classId), { ...cls, teacherIds: [...cls.teacherIds, data.teacherUid] });
  return { ok: true };
}

export async function postAnnouncement(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), classId: z.string(), text: z.string().trim().min(1).max(1000) }), input);
  const { claims } = await requireClassStaff(ctx, data.orgId, data.classId);
  const member = await ctx.store.get<MemberDoc>(paths.member(data.orgId, claims.uid));
  const id = newId(ctx, 'n_');
  const doc: AnnouncementDoc = { text: data.text, authorUid: claims.uid, authorName: member?.displayName ?? 'Teacher', createdAt: ctx.now };
  await ctx.store.create(paths.announcement(data.orgId, data.classId, id), doc);
  return { id };
}

export async function createAssignment(ctx: Ctx, input: unknown) {
  const data = parse(
    z.object({
      orgId: z.string(),
      classId: z.string(),
      type: z.enum(['lesson', 'quiz', 'game', 'business', 'project']),
      refId: z.string().min(1).max(128),
      title: z.string().trim().min(1).max(100),
      emoji: z.string().max(8).default('📌'),
      dueAt: z.number().int(),
    }),
    input,
  );
  const { claims } = await requireClassStaff(ctx, data.orgId, data.classId);
  const id = newId(ctx, 's_');
  const doc: AssignmentDoc = {
    type: data.type,
    refId: data.refId,
    title: data.title,
    emoji: data.emoji,
    dueAt: data.dueAt,
    createdAt: ctx.now,
    createdBy: claims.uid,
  };
  await ctx.store.create(paths.assignment(data.orgId, data.classId, id), doc);
  return { id };
}

export async function archiveClass(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), classId: z.string() }), input);
  const { cls } = await requireClassStaff(ctx, data.orgId, data.classId);
  await ctx.store.set(paths.class(data.orgId, data.classId), { ...cls, archived: true });
  await ctx.store.delete(joinCodePath(cls.joinCode));
  await audit(ctx, data.orgId, 'class.archive', paths.class(data.orgId, data.classId));
  return { ok: true };
}
