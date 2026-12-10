import {
  CATALOG_QUIZZES,
  CreateMemberInput,
  ResetLearnerPasswordInput,
  SignupOrgInput,
  secretWord,
  ageBand,
  creatableRoles,
  paths,
  type FunpathClaims,
} from '@funpath/shared';
import { addClassToMember, makeClass } from './classes';
import { audit, newId, parse, requireAuth, requireMember } from './guards';
import { CoreError, learnerEmail, type Ctx } from './store';
import type { CentreDoc, ClassDoc, EnrolmentDoc, LearnerProfileDoc, MemberDoc, OrgDoc, ProgressDoc, UserDoc } from './types';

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
  for (const { quiz, keys } of CATALOG_QUIZZES) {
    await ctx.store.set(paths.quiz(orgId, quiz.id), quiz);
    await ctx.store.set(paths.quizKeys(orgId, quiz.id), { keys });
  }

  const claims: FunpathClaims = { orgId, role: 'orgAdmin', centreIds };
  await ctx.auth.setClaims(uid, claims);
  await audit(ctx, orgId, 'org.signup', paths.org(orgId));
  return { orgId, centreIds, slug: org.slug };
}

/**
 * Create a staff or learner account. Accounts are only ever created downwards,
 * inside the caller's org and centres. Under-13s need recorded guardian consent.
 */
export async function createMember(ctx: Ctx, input: unknown) {
  const data = parse(CreateMemberInput, input);
  const caller = requireMember(ctx, data.orgId);
  if (!creatableRoles(caller.role).includes(data.role))
    throw new CoreError('permission-denied', `A ${caller.role} cannot create a ${data.role} account.`);
  if (caller.role !== 'orgAdmin' && data.centreIds.some((c) => !caller.centreIds.includes(c)))
    throw new CoreError('permission-denied', 'You can only add people to your own centre.');
  if (data.centreIds.length === 0) throw new CoreError('invalid-argument', 'Choose at least one centre.');

  const org = await ctx.store.get<OrgDoc>(paths.org(data.orgId));
  if (!org) throw new CoreError('not-found', 'Organisation not found.');
  if (org.status !== 'active') throw new CoreError('failed-precondition', 'This organisation is read-only.');
  if (org.kind === 'family' && data.role !== 'student')
    throw new CoreError('permission-denied', 'A family account adds children only. Schools can add teachers.');
  if (data.role === 'student') {
    const learners = await ctx.store.list<MemberDoc>(`orgs/${data.orgId}/members`, [['role', '==', 'student']]);
    const active = learners.filter((m) => m.data.status === 'active').length;
    if (active >= org.billing.seats)
      throw new CoreError(
        'resource-exhausted',
        `Your plan has ${org.billing.seats} learner places and they are all used. Choose a bigger plan on the billing page.`,
      );
  }

  let band: UserDoc['ageBand'] = 'adult';
  if (data.role === 'student') {
    if (!data.learner) throw new CoreError('invalid-argument', 'Learner details are required.');
    if (!data.username) throw new CoreError('invalid-argument', 'Learners sign in with a username.');
    band = ageBand(data.learner.birthYear, new Date(ctx.now));
    if (band === 'under13' && !data.learner.consentRecorded)
      throw new CoreError('failed-precondition', 'Record guardian consent before creating an under-13 account.');
    const taken = await ctx.store.list(`orgs/${data.orgId}/members`, [['username', '==', data.username]]);
    if (taken.length) throw new CoreError('already-exists', `The username "${data.username}" is taken in this organisation.`);
  } else if (!data.email) {
    throw new CoreError('invalid-argument', 'Staff accounts need an email address.');
  }

  // Learners get an easy secret word (like "mango42"); staff never get a known password.
  const password = data.role === 'student' ? secretWord(ctx.random) : newId(ctx);
  const uid = await ctx.auth.createUser({
    displayName: data.displayName,
    ...(data.role === 'student' ? { email: learnerEmail(data.username!, org.slug), username: data.username } : { email: data.email }),
    password,
  });

  const member: MemberDoc = {
    role: data.role,
    centreIds: data.centreIds,
    status: 'active',
    displayName: data.displayName,
    ...(data.username ? { username: data.username } : {}),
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

  if (data.role === 'student' && data.learner) {
    const profile: LearnerProfileDoc = {
      legalName: data.learner.legalName,
      birthYear: data.learner.birthYear,
      level: data.learner.level,
      guardianContact: data.learner.guardianContact,
      centreId: data.centreIds[0]!,
      consent: { recorded: data.learner.consentRecorded, by: caller.uid, at: ctx.now },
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
  // Learners get a simple starter password for the teacher to hand over. Staff never get
  // a known password: they set their own from a one-time link the admin passes on.
  const setupLink = data.role === 'student' ? null : ((await ctx.auth.setupLink?.(data.email!)) ?? null);
  return { uid, username: data.username ?? null, starterPassword: data.role === 'student' ? password : null, setupLink };
}

/**
 * A learner forgot their secret word: staff who look after them give a new one.
 * Org admin: anyone. Centre admin: learners in their centre. Teacher: learners in their classes.
 */
export async function resetLearnerPassword(ctx: Ctx, input: unknown) {
  const data = parse(ResetLearnerPasswordInput, input);
  const caller = requireMember(ctx, data.orgId, ['teacher', 'centreAdmin', 'orgAdmin']);
  const learner = await ctx.store.get<MemberDoc>(paths.member(data.orgId, data.uid));
  if (!learner || learner.role !== 'student') throw new CoreError('not-found', 'Learner not found.');
  let allowed = caller.role === 'orgAdmin';
  if (caller.role === 'centreAdmin') allowed = learner.centreIds.some((c) => caller.centreIds.includes(c));
  if (caller.role === 'teacher') {
    for (const classId of learner.classIds ?? []) {
      const cls = await ctx.store.get<ClassDoc>(paths.class(data.orgId, classId));
      if (cls?.teacherIds.includes(caller.uid)) allowed = true;
    }
  }
  if (!allowed) throw new CoreError('permission-denied', 'This learner is not in your classes.');
  const password = secretWord(ctx.random);
  await ctx.auth.setPassword(data.uid, password);
  await ctx.auth.revokeSessions(data.uid);
  await audit(ctx, data.orgId, 'member.resetPassword', paths.member(data.orgId, data.uid));
  return { username: learner.username ?? null, starterPassword: password };
}
