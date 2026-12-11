import {
  CATALOG_QUIZZES,
  CreateMemberInput,
  SignupOrgInput,
  ageBand,
  usernameFrom,
  creatableRoles,
  paths,
  type FunpathClaims,
} from '@funpath/shared';
import { addClassToMember, makeClass } from './classes';
import { issueCode } from './codes';
import { audit, newId, parse, requireAuth, requireMember } from './guards';
import { CoreError, type Ctx } from './store';
import type { CentreDoc, EnrolmentDoc, LearnerProfileDoc, MemberDoc, OrgDoc, ProgressDoc, UserDoc } from './types';

/** A short, readable code from whole words of the name: "Hilltop Academy" -> "hilltop-academy". */
function slugify(name: string): string {
  const words = name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && w !== 'the');
  let out = '';
  for (const w of words) {
    if ((out ? out.length + 1 : 0) + w.length > 16) break;
    out = out ? `${out}-${w}` : w;
  }
  return out || words[0]?.slice(0, 16) || 'org';
}

export function emptyProgress(uid: string, displayName: string, centreIds: string[], now: number): ProgressDoc {
  return {
    uid,
    displayName,
    centreIds,
    xp: 0,
    lessonsDone: [],
    quizBest: {},
    gameBest: {},
    badges: [],
    streak: { days: 0, lastDay: '' },
    xpToday: { day: '', bySource: {} },
    updatedAt: now,
  };
}

/**
 * Self-service signup for a school (or any learning group) or a family.
 * Whoever signs up becomes its admin. Nothing opens up for teachers or
 * learners until the organisation pays (see billing.ts).
 */
export async function signupOrg(ctx: Ctx, input: unknown) {
  const uid = requireAuth(ctx);
  const data = parse(SignupOrgInput, input);
  if (ctx.claims?.orgId) throw new CoreError('failed-precondition', 'You already belong to an organisation.');
  const family = data.kind === 'family';
  if (!family && !data.guardianConsent)
    throw new CoreError('failed-precondition', "Please confirm you have parents' or guardians' permission for the children you will add.");
  const centres = family ? [{ name: 'Home', region: '' }] : data.centres;
  if (!centres.length) throw new CoreError('invalid-argument', 'Add at least one centre.');

  const orgId = newId(ctx, 'o_');
  const org: OrgDoc = {
    name: data.orgName,
    slug: `${slugify(data.orgName)}-${orgId.slice(2, 6)}`,
    centreWord: family ? 'home' : data.centreWord,
    country: data.country,
    educationSystemId: data.educationSystemId,
    kind: data.kind,
    status: 'active',
    billing: { planId: null, paidUntil: 0, seats: 0 },
    ownerUid: uid,
    guardianConsent: { by: uid, at: ctx.now },
    createdAt: ctx.now,
  };
  await ctx.store.create(paths.org(orgId), org);

  const centreIds: string[] = [];
  for (const c of centres) {
    const centreId = newId(ctx, 'c_');
    centreIds.push(centreId);
    const centre: CentreDoc = { name: c.name, region: c.region, adminIds: centres.length === 1 ? [uid] : [] };
    await ctx.store.create(paths.centre(orgId, centreId), centre);
  }

  if (family) {
    // One class for the whole family, so the parent sees every child's work in one place.
    const home = await makeClass(ctx, orgId, {
      centreId: centreIds[0]!,
      name: `${data.orgName} learners`,
      level: 'P4',
      subjects: ['Maths', 'English', 'Science', 'ICT', 'Business'],
      teacherIds: [uid],
    });
    await ctx.store.set(paths.org(orgId), { ...org, homeClassId: home.classId });
  }

  const member: MemberDoc = {
    role: 'orgAdmin',
    centreIds,
    status: 'active',
    displayName: data.adminDisplayName,
    createdAt: ctx.now,
    createdBy: uid,
  };
  await ctx.store.create(paths.member(orgId, uid), member);
  const user: UserDoc = { displayName: data.adminDisplayName, accountType: 'staff', defaultOrgId: orgId, ageBand: 'adult', createdAt: ctx.now };
  await ctx.store.set(paths.user(uid), user);

  // Every org starts with the platform's starter quiz bank so teachers can assign it on day one.
  // Lesson quizzes (lq-…) are served from the catalog, so sign-up stays quick.
  for (const { quiz, keys } of CATALOG_QUIZZES.filter((q) => !q.quiz.id.startsWith('lq-'))) {
    await ctx.store.set(paths.quiz(orgId, quiz.id), quiz);
    await ctx.store.set(paths.quizKeys(orgId, quiz.id), { keys });
  }

  // The codes teachers and students sign in with.
  const studentCode = await issueCode(ctx, orgId, data.orgName, 'student');
  const staffCode = family ? null : await issueCode(ctx, orgId, data.orgName, 'staff');

  const claims: FunpathClaims = { orgId, role: 'orgAdmin', centreIds };
  await ctx.auth.setClaims(uid, claims);
  await audit(ctx, orgId, 'org.signup', paths.org(orgId));
  return { orgId, centreIds, slug: org.slug, studentCode, staffCode };
}

/**
 * Add a teacher or a student. Only a name is needed: they sign in with their
 * organisation's code and their username (made from their name).
 * Accounts are only ever created downwards, inside the caller's org and centres.
 */
export async function createMember(ctx: Ctx, input: unknown) {
  const data = parse(CreateMemberInput, input);
  const caller = requireMember(ctx, data.orgId);
  if (!creatableRoles(caller.role).includes(data.role) || data.role === 'orgAdmin')
    throw new CoreError('permission-denied', `A ${caller.role} cannot create a ${data.role} account.`);
  if (caller.role !== 'orgAdmin' && data.centreIds.some((c) => !caller.centreIds.includes(c)))
    throw new CoreError('permission-denied', 'You can only add people to your own centre.');
  if (data.centreIds.length === 0) throw new CoreError('invalid-argument', 'Choose at least one centre.');

  const org = await ctx.store.get<OrgDoc>(paths.org(data.orgId));
  if (!org) throw new CoreError('not-found', 'Organisation not found.');
  if (org.status !== 'active') throw new CoreError('failed-precondition', 'This organisation is read-only.');
  if (org.kind === 'family' && data.role !== 'student')
    throw new CoreError('permission-denied', 'A family account adds children only. Schools can add teachers.');
  if (org.kind === 'school' && caller.role === 'orgAdmin' && data.role === 'student')
    throw new CoreError('permission-denied', 'Teachers add students to their classes. School admins add teachers.');

  const members = await ctx.store.list<MemberDoc>(`orgs/${data.orgId}/members`);
  if (data.role === 'student') {
    const active = members.filter((m) => m.data.role === 'student' && m.data.status === 'active').length;
    if (active >= org.billing.seats)
      throw new CoreError(
        'resource-exhausted',
        `Your plan has ${org.billing.seats} learner places and they are all used. Choose a bigger plan on the billing page.`,
      );
  }

  // Usernames are unique in the organisation: a second "Kofi" becomes "kofi2".
  const taken = new Set(members.map((m) => m.data.username).filter(Boolean));
  const base = data.username ?? usernameFrom(data.displayName);
  let username = base;
  for (let n = 2; taken.has(username); n++) username = `${base}${n}`;

  const birthYear = data.learner?.birthYear;
  const band: UserDoc['ageBand'] = data.role !== 'student' ? 'adult' : birthYear ? ageBand(birthYear, new Date(ctx.now)) : 'unknown';
  const uid = await ctx.auth.createUser({ displayName: data.displayName });

  const contact = { ...(data.email ? { email: data.email } : {}), ...(data.phone ? { phone: data.phone } : {}) };
  const member: MemberDoc = {
    role: data.role,
    centreIds: data.centreIds,
    status: 'active',
    displayName: data.displayName,
    username,
    ...(Object.keys(contact).length ? { contact } : {}),
    createdAt: ctx.now,
    createdBy: caller.uid,
  };
  await ctx.store.create(paths.member(data.orgId, uid), member);
  const user: UserDoc = {
    displayName: data.displayName,
    accountType: data.role === 'student' ? 'learner' : 'staff',
    defaultOrgId: data.orgId,
    ageBand: band,
    createdAt: ctx.now,
  };
  await ctx.store.set(paths.user(uid), user);

  if (data.role === 'student') {
    const profile: LearnerProfileDoc = {
      legalName: data.displayName,
      ...(birthYear ? { birthYear } : {}),
      level: data.learner?.level ?? '',
      guardianContact: data.learner?.guardianContact ?? data.phone ?? '',
      centreId: data.centreIds[0]!,
      // Covered by the permission the owner confirmed when the organisation signed up.
      consent: { recorded: true, by: org.guardianConsent?.by ?? org.ownerUid, at: org.guardianConsent?.at ?? org.createdAt },
    };
    await ctx.store.create(paths.learnerProfile(data.orgId, uid), profile);
    await ctx.store.create(paths.progress(data.orgId, uid), emptyProgress(uid, data.displayName, data.centreIds, ctx.now));
  }

  if (data.role === 'centreAdmin') {
    for (const centreId of data.centreIds) {
      const centre = await ctx.store.get<CentreDoc>(paths.centre(data.orgId, centreId));
      if (centre) await ctx.store.set(paths.centre(data.orgId, centreId), { ...centre, adminIds: [...centre.adminIds, uid] });
    }
  }

  await ctx.auth.setClaims(uid, { orgId: data.orgId, role: data.role, centreIds: data.centreIds });
  if (data.role === 'student' && org.homeClassId) {
    const enrolment: EnrolmentDoc = { displayName: data.displayName, joinedAt: ctx.now, status: 'active', via: 'teacher' };
    await ctx.store.set(paths.enrolment(data.orgId, org.homeClassId, uid), enrolment);
    await addClassToMember(ctx, data.orgId, uid, org.homeClassId);
  }
  await audit(ctx, data.orgId, `member.create.${data.role}`, paths.member(data.orgId, uid));
  return { uid, username, displayName: data.displayName };
}
