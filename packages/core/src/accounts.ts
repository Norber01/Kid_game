import {
  CATALOG_QUIZZES,
  CreateMemberInput,
  SignupOrgInput,
  ageBand,
  creatableRoles,
  paths,
  type FunpathClaims,
} from '@funpath/shared';
import { audit, newId, parse, requireAuth, requireMember } from './guards';
import { CoreError, learnerEmail, type Ctx } from './store';
import type { CentreDoc, LearnerProfileDoc, MemberDoc, OrgDoc, ProgressDoc, UserDoc } from './types';

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'org';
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
 * Self-service signup: any group names its own organisation and centres.
 * Whoever signs up becomes org admin (and, with one centre, its centre admin).
 */
export async function signupOrg(ctx: Ctx, input: unknown) {
  const uid = requireAuth(ctx);
  const data = parse(SignupOrgInput, input);
  if (ctx.claims?.orgId) throw new CoreError('failed-precondition', 'You already belong to an organisation.');

  const orgId = newId(ctx, 'o_');
  const org: OrgDoc = {
    name: data.orgName,
    slug: `${slugify(data.orgName)}-${orgId.slice(2, 6)}`,
    centreWord: data.centreWord,
    country: data.country,
    educationSystemId: data.educationSystemId,
    plan: 'pilot',
    status: 'active',
    limits: { seats: 200 },
    ownerUid: uid,
    createdAt: ctx.now,
  };
  await ctx.store.create(paths.org(orgId), org);

  const centreIds: string[] = [];
  for (const c of data.centres) {
    const centreId = newId(ctx, 'c_');
    centreIds.push(centreId);
    const centre: CentreDoc = { name: c.name, region: c.region, adminIds: data.centres.length === 1 ? [uid] : [] };
    await ctx.store.create(paths.centre(orgId, centreId), centre);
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

  // A teacher-created learner gets a simple starter password they change with their teacher.
  const password = data.role === 'student' ? `${data.username}-${Math.floor(ctx.random() * 9000 + 1000)}` : newId(ctx);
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
  await audit(ctx, data.orgId, `member.create.${data.role}`, paths.member(data.orgId, uid));
  // Learners get a simple starter password for the teacher to hand over. Staff never get
  // a known password: they set their own from a one-time link the admin passes on.
  const setupLink = data.role === 'student' ? null : ((await ctx.auth.setupLink?.(data.email!)) ?? null);
  return { uid, username: data.username ?? null, starterPassword: data.role === 'student' ? password : null, setupLink };
}
