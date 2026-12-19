import { describe, expect, it } from 'vitest';
import { CATALOG_QUIZ, mathRaceProblems } from '@funpath/shared';
import { createRng } from '@funpath/sim';
import { CoreError, MemoryAuth, MemoryStore, handlers, testGateway, type Ctx, type HandlerName, type OrgDoc } from '../src';

function world() {
  const store = new MemoryStore();
  const rng = createRng('test-world');
  const auth = new MemoryAuth({}, rng);
  let now = Date.UTC(2026, 11, 10, 9, 0, 0);
  const ctxFor = (uid: string | null): Ctx => ({
    uid,
    claims: uid ? auth.users[uid]?.claims ?? null : null,
    now,
    store,
    auth,
    random: rng,
    email: uid ? auth.users[uid]?.email : undefined,
    emailVerified: true,
    platformAdmins: ['team@funpath.test'],
    payments: testGateway('https://funpath.test/pay/'),
  });
  const call = <N extends HandlerName>(uid: string | null, name: N, input: unknown) =>
    handlers[name](ctxFor(uid), input) as ReturnType<(typeof handlers)[N]>;
  const tick = (ms: number) => (now += ms);
  /** The admin pays for a plan through the (test) checkout. */
  const pay = async (admin: string, orgId: string, planId = 'school-starter') => {
    const c = await call(admin, 'startCheckout', { orgId, planId, callbackUrl: 'https://funpath.test/admin/billing/' });
    return call(admin, 'confirmPayment', { orgId, reference: c.reference });
  };
  return { store, auth, call, tick, pay, now: () => now };
}

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof CoreError && e.code === code);
}

async function setupOrg() {
  const w = world();
  const owner = await w.auth.createUser({ displayName: 'Mr Mensah', email: 'owner@sunrise.test', password: 'x' });
  const org = await w.call(owner, 'signupOrg', {
    orgName: 'Sunrise Learning Hub',
    centreWord: 'branch',
    country: 'GH',
    centres: [{ name: 'Accra Central', region: 'Greater Accra' }, { name: 'Kumasi North', region: 'Ashanti' }],
    adminDisplayName: 'Mr Mensah',
    guardianConsent: true,
  });
  const [accra, kumasi] = org.centreIds as [string, string];
  await w.pay(owner, org.orgId);
  const centreAdmin = (await w.call(owner, 'createMember', {
    orgId: org.orgId, role: 'centreAdmin', centreIds: [accra], displayName: 'Mrs Owusu', email: 'owusu@sunrise.test',
  })).uid;
  const teacher = (await w.call(centreAdmin, 'createMember', {
    orgId: org.orgId, role: 'teacher', centreIds: [accra], displayName: 'Ms Adjoa', email: 'adjoa@sunrise.test',
  })).uid;
  const cls = await w.call(teacher, 'createClass', { orgId: org.orgId, centreId: accra, name: 'JHS1 Bluebirds', level: 'JHS1', subjects: ['Maths', 'Business'] });
  const learners: string[] = [];
  for (const [i, name] of ['Kofi', 'Ama', 'Yaw'].entries()) {
    const r = await w.call(teacher, 'createMember', {
      orgId: org.orgId, role: 'student', centreIds: [accra], displayName: name, username: `${name.toLowerCase()}${i}`,
      learner: { birthYear: 2015, level: 'JHS1' },
    });
    learners.push(r.uid);
    await w.call(r.uid, 'joinClass', { code: cls.joinCode });
  }
  return { ...w, owner, orgId: org.orgId, accra, kumasi, centreAdmin, teacher, cls, learners };
}

describe('M1 done-when: organisations and accounts', () => {
  it('lets a new org sign up with two centres, add staff and learners', async () => {
    const t = await setupOrg();
    expect(await t.store.list(`orgs/${t.orgId}/centres`)).toHaveLength(2);
    expect(t.auth.users[t.teacher]!.claims).toEqual({ orgId: t.orgId, role: 'teacher', centreIds: [t.accra] });
    expect(await t.store.list(`orgs/${t.orgId}/classes/${t.cls.classId}/enrolments`)).toHaveLength(3);
  });

  it("refuses another organisation's admin all of its data", async () => {
    const t = await setupOrg();
    const rival = await t.auth.createUser({ displayName: 'Rival', email: 'rival@other.test', password: 'x' });
    const other = await t.call(rival, 'signupOrg', { orgName: 'Other School', country: 'GH', centres: [{ name: 'Main', region: 'Volta' }], adminDisplayName: 'Rival', guardianConsent: true });
    await t.pay(rival, other.orgId);
    await expectCode(t.call(rival, 'createMember', { orgId: t.orgId, role: 'teacher', centreIds: [t.accra], displayName: 'Spy' }), 'permission-denied');
    await expectCode(t.call(rival, 'postAnnouncement', { orgId: t.orgId, classId: t.cls.classId, text: 'hi' }), 'permission-denied');
    await expectCode(t.call(rival, 'createBizChallenge', { orgId: t.orgId, classId: t.cls.classId }), 'permission-denied');
  });

  it('adds a student by name alone and makes a unique username', async () => {
    const t = await setupOrg();
    const a = await t.call(t.teacher, 'createMember', { orgId: t.orgId, role: 'student', centreIds: [t.accra], displayName: 'Esi Mensah' });
    const b = await t.call(t.teacher, 'createMember', { orgId: t.orgId, role: 'student', centreIds: [t.accra], displayName: 'Esi Owusu' });
    expect([a.username, b.username]).toEqual(['esi', 'esi2']);
    const tch = await t.call(t.owner, 'createMember', { orgId: t.orgId, role: 'teacher', centreIds: [t.accra], displayName: 'Mr Boateng', phone: '024 111 2222' });
    expect(tch.username).toBe('mrboateng');
  });

  it('asks a school to confirm parental permission at sign-up', async () => {
    const w = world();
    const owner = await w.auth.createUser({ displayName: 'Head', email: 'h@x.test', password: 'x' });
    await expectCode(w.call(owner, 'signupOrg', { orgName: 'No Consent', country: 'GH', centres: [{ name: 'Main', region: 'Volta' }], adminDisplayName: 'Head' }), 'failed-precondition');
  });

  it("lets a school's boss view classes but leaves students and classes to teachers", async () => {
    const t = await setupOrg();
    await expectCode(t.call(t.owner, 'createMember', { orgId: t.orgId, role: 'student', centreIds: [t.accra], displayName: 'Kwame' }), 'permission-denied');
    await expectCode(t.call(t.owner, 'createClass', { orgId: t.orgId, centreId: t.accra, name: 'X', level: 'P4', subjects: ['Maths'] }), 'permission-denied');
    await expectCode(t.call(t.owner, 'postAnnouncement', { orgId: t.orgId, classId: t.cls.classId, text: 'hi' }), 'permission-denied');
    await t.call(t.teacher, 'postAnnouncement', { orgId: t.orgId, classId: t.cls.classId, text: 'Welcome!' });
  });

  it('only creates accounts downwards and inside your centre', async () => {
    const t = await setupOrg();
    await expectCode(t.call(t.teacher, 'createMember', { orgId: t.orgId, role: 'teacher', centreIds: [t.accra], displayName: 'X' }), 'permission-denied');
    await expectCode(t.call(t.centreAdmin, 'createMember', { orgId: t.orgId, role: 'teacher', centreIds: [t.kumasi], displayName: 'X' }), 'permission-denied');
  });
});

describe('paying for FuNPath', () => {
  it('keeps an unpaid school closed to everyone but its admin, then opens it on payment', async () => {
    const w = world();
    const owner = await w.auth.createUser({ displayName: 'Head', email: 'head@hill.test', password: 'x' });
    const org = await w.call(owner, 'signupOrg', { orgName: 'Hilltop Academy', country: 'GH', centres: [{ name: 'Main', region: 'Volta' }], adminDisplayName: 'Head', guardianConsent: true });
    await expectCode(
      w.call(owner, 'createMember', { orgId: org.orgId, role: 'teacher', centreIds: org.centreIds, displayName: 'T' }),
      'failed-precondition',
    );
    // A family plan is not for schools.
    await expectCode(w.call(owner, 'startCheckout', { orgId: org.orgId, planId: 'family', callbackUrl: 'https://x.test/' }), 'invalid-argument');
    const res = await w.pay(owner, org.orgId);
    expect(res.status).toBe('paid');
    const doc = (await w.store.get<OrgDoc>(`orgs/${org.orgId}`))!;
    expect(doc.billing.seats).toBe(100);
    expect(doc.billing.paidUntil).toBeGreaterThan(w.now() + 100 * 86_400_000);
    const teacher = await w.call(owner, 'createMember', { orgId: org.orgId, role: 'teacher', centreIds: org.centreIds, displayName: 'T' });
    const cls = await w.call(teacher.uid, 'createClass', { orgId: org.orgId, centreId: org.centreIds[0], name: 'IT class', level: 'JHS1', subjects: ['ICT'] });
    const kid = await w.call(teacher.uid, 'createMember', {
      orgId: org.orgId, role: 'student', centreIds: org.centreIds, displayName: 'Akua', username: 'akua',
    });
    expect(kid.username).toBe('akua');
    await w.call(kid.uid, 'joinClass', { code: cls.joinCode });

    // Confirming the same payment again changes nothing.
    const until = doc.billing.paidUntil;
    const payments = await w.store.list<{ status: string }>(`orgs/${org.orgId}/payments`);
    await w.call(owner, 'confirmPayment', { orgId: org.orgId, reference: payments[0]!.id });
    expect((await w.store.get<OrgDoc>(`orgs/${org.orgId}`))!.billing.paidUntil).toBe(until);

    // When the term runs out, teachers and learners are shut out again.
    w.tick(200 * 86_400_000);
    await expectCode(w.call(kid.uid, 'startQuiz', { orgId: org.orgId, quizId: CATALOG_QUIZ.id }), 'failed-precondition');
    await expectCode(w.call(teacher.uid, 'postAnnouncement', { orgId: org.orgId, classId: cls.classId, text: 'hi' }), 'failed-precondition');
  });

  it('gives a family a home class, children only, and a seat limit', async () => {
    const w = world();
    const mum = await w.auth.createUser({ displayName: 'Mrs Boateng', email: 'mum@home.test', password: 'x' });
    const fam = await w.call(mum, 'signupOrg', { kind: 'family', orgName: 'Boateng Family', country: 'GH', adminDisplayName: 'Mrs Boateng' });
    await w.pay(mum, fam.orgId, 'family');
    const org = (await w.store.get<OrgDoc>(`orgs/${fam.orgId}`))!;
    expect(org.kind).toBe('family');
    expect(org.homeClassId).toBeTruthy();
    await expectCode(
      w.call(mum, 'createMember', { orgId: fam.orgId, role: 'teacher', centreIds: fam.centreIds, displayName: 'T' }),
      'permission-denied',
    );
    const kid = (n: string) =>
      w.call(mum, 'createMember', {
        orgId: fam.orgId, role: 'student', centreIds: fam.centreIds, displayName: n, username: n.toLowerCase(),
      });
    const first = await kid('Nana');
    expect(await w.store.get(`orgs/${fam.orgId}/classes/${org.homeClassId}/enrolments/${first.uid}`)).toBeTruthy();
    await kid('Esi');
    await kid('Yaw');
    await kid('Ama');
    await expectCode(kid('Kojo'), 'resource-exhausted');
  });

  it('signs teachers and students in with a code and their name', async () => {
    const w = world();
    const owner = await w.auth.createUser({ displayName: 'Head', email: 'head@code.test', password: 'x' });
    const org = await w.call(owner, 'signupOrg', { orgName: 'The Bright Stars School', country: 'GH', centres: [{ name: 'Main', region: 'Volta' }], adminDisplayName: 'Head', guardianConsent: true });
    expect(org.studentCode).toMatch(/^BRIGHT-[A-Z2-9]{6}$/);
    expect(org.staffCode).toMatch(/^BRIGHT-[A-Z2-9]{6}$/);
    expect(org.staffCode).not.toBe(org.studentCode);
    await w.pay(owner, org.orgId);
    const teacher = await w.call(owner, 'createMember', { orgId: org.orgId, role: 'teacher', centreIds: org.centreIds, displayName: 'Ms Adjoa' });
    const kid = await w.call(teacher.uid, 'createMember', { orgId: org.orgId, role: 'student', centreIds: org.centreIds, displayName: 'Kofi Mensah' });

    // Student: student code + username, or full name; spacing and case don't matter.
    const s1 = await w.call(null, 'codeSignIn', { code: org.studentCode.toLowerCase().replace('-', ' '), username: 'Kofi' });
    expect(s1.uid).toBe(kid.uid);
    expect(s1.token).toBe(`memory-token:${kid.uid}`);
    expect((await w.call(null, 'codeSignIn', { code: org.studentCode, username: 'kofi mensah' })).uid).toBe(kid.uid);
    // Teacher: teacher code + name.
    expect((await w.call(null, 'codeSignIn', { code: org.staffCode!, username: 'Ms Adjoa' })).uid).toBe(teacher.uid);
    // A student cannot use the student code to become their teacher, and wrong codes fail.
    await expectCode(w.call(null, 'codeSignIn', { code: org.studentCode, username: 'Ms Adjoa' }), 'not-found');
    await expectCode(w.call(null, 'codeSignIn', { code: org.staffCode!, username: 'kofi' }), 'not-found');
    await expectCode(w.call(null, 'codeSignIn', { code: 'NOPE-123456', username: 'kofi' }), 'not-found');

    // The boss makes a new student code: the old one stops working.
    await expectCode(w.call(teacher.uid, 'rotateCode', { orgId: org.orgId, which: 'student' }), 'permission-denied');
    const fresh = await w.call(owner, 'rotateCode', { orgId: org.orgId, which: 'student' });
    await expectCode(w.call(null, 'codeSignIn', { code: org.studentCode, username: 'kofi' }), 'not-found');
    expect((await w.call(null, 'codeSignIn', { code: fresh.code, username: 'kofi' })).uid).toBe(kid.uid);

    // When the term runs out the code stops working.
    w.tick(200 * 86_400_000);
    await expectCode(w.call(null, 'codeSignIn', { code: fresh.code, username: 'kofi' }), 'failed-precondition');
  });

  it('refuses code sign-in before an organisation pays', async () => {
    const w = world();
    const mum = await w.auth.createUser({ displayName: 'Mum', email: 'mum@x.test', password: 'x' });
    const fam = await w.call(mum, 'signupOrg', { kind: 'family', orgName: 'Owusu Family', country: 'GH', adminDisplayName: 'Mum' });
    expect(fam.staffCode).toBeNull();
    await w.pay(mum, fam.orgId, 'family');
    await w.call(mum, 'createMember', { orgId: fam.orgId, role: 'student', centreIds: fam.centreIds, displayName: 'Abena' });
    w.tick(200 * 86_400_000);
    await expectCode(w.call(null, 'codeSignIn', { code: fam.studentCode, username: 'abena' }), 'failed-precondition');
  });

  it('lets FuNPath staff grant access after a cash payment, and nobody else', async () => {
    const w = world();
    const owner = await w.auth.createUser({ displayName: 'Head', email: 'head@x.test', password: 'x' });
    const org = await w.call(owner, 'signupOrg', { orgName: 'Cash School', country: 'GH', centres: [{ name: 'Main', region: 'Volta' }], adminDisplayName: 'Head', guardianConsent: true });
    await expectCode(w.call(owner, 'grantAccess', { orgId: org.orgId, planId: 'school', months: 12 }), 'permission-denied');
    const stranger = await w.auth.createUser({ displayName: 'S', email: 'someone@x.test', password: 'x' });
    await expectCode(w.call(stranger, 'claimPlatformAdmin', {}), 'permission-denied');
    const team = await w.auth.createUser({ displayName: 'Team', email: 'team@funpath.test', password: 'x' });
    await w.call(team, 'claimPlatformAdmin', {});
    expect(w.auth.users[team]!.claims!.role).toBe('superAdmin');
    await w.call(team, 'grantAccess', { orgId: org.orgId, planId: 'school', months: 12, note: 'Paid cash at the office' });
    const doc = (await w.store.get<OrgDoc>(`orgs/${org.orgId}`))!;
    expect(doc.billing.seats).toBe(500);
    await w.call(owner, 'createMember', { orgId: org.orgId, role: 'teacher', centreIds: org.centreIds, displayName: 'T' });
  });
});

describe('M2: classes and announcements', () => {
  it('stops learners posting announcements', async () => {
    const t = await setupOrg();
    await expectCode(t.call(t.learners[0]!, 'postAnnouncement', { orgId: t.orgId, classId: t.cls.classId, text: 'hi' }), 'permission-denied');
    await t.call(t.teacher, 'postAnnouncement', { orgId: t.orgId, classId: t.cls.classId, text: 'Welcome!' });
    expect(await t.store.list(`orgs/${t.orgId}/classes/${t.cls.classId}/announcements`)).toHaveLength(1);
  });
  it('rejects a wrong join code', async () => {
    const t = await setupOrg();
    await expectCode(t.call(t.learners[0]!, 'joinClass', { code: 'ZZZZZZ' }), 'not-found');
  });
});

describe('M4 done-when: server-graded quiz', () => {
  it('grades on the server and refuses a tampered or repeated submission', async () => {
    const t = await setupOrg();
    const kofi = t.learners[0]!;
    const start = await t.call(kofi, 'startQuiz', { orgId: t.orgId, quizId: CATALOG_QUIZ.id, classId: t.cls.classId });
    t.tick(60_000);
    await expectCode(t.call(kofi, 'submitQuiz', { orgId: t.orgId, quizId: CATALOG_QUIZ.id, attemptId: start.attemptId, answers: { q1: '15', percent: 100 } }), 'invalid-argument');
    // Firebase delivers missing fields as null: practice mode must still work.
    const again = await t.call(kofi, 'startQuiz', { orgId: t.orgId, quizId: CATALOG_QUIZ.id, classId: null });
    t.tick(30_000);
    const r = await t.call(kofi, 'submitQuiz', { orgId: t.orgId, quizId: CATALOG_QUIZ.id, attemptId: again.attemptId, answers: { q1: '15', q6: 12, q9: 15 } });
    expect(r.score).toBe(3);
    expect(r.xp).toBeGreaterThan(0);
    // Practice attempts still reach the class report, without answers.
    const results = await t.store.list<{ uid: string; percent: number; detail?: unknown }>(`orgs/${t.orgId}/classes/${t.cls.classId}/results`);
    expect(results.some((x) => x.id === again.attemptId && x.data.uid === kofi && x.data.detail === undefined)).toBe(true);
    await expectCode(t.call(kofi, 'submitQuiz', { orgId: t.orgId, quizId: CATALOG_QUIZ.id, attemptId: again.attemptId, answers: {} }), 'failed-precondition');
    await expectCode(t.call(t.learners[1]!, 'submitQuiz', { orgId: t.orgId, quizId: CATALOG_QUIZ.id, attemptId: again.attemptId, answers: {} }), 'not-found');
  });
  it('serves a lesson quiz to an org that signed up before it existed', async () => {
    const t = await setupOrg();
    const kofi = t.learners[0]!;
    const { CATALOG_QUIZZES } = await import('@funpath/shared');
    const lq = CATALOG_QUIZZES.find((q) => q.quiz.id === 'lq-fractions-market')!;
    await t.store.delete(`orgs/${t.orgId}/quizzes/${lq.quiz.id}`);
    await t.store.delete(`orgs/${t.orgId}/quizzes/${lq.quiz.id}/keys/answers`);
    const s = await t.call(kofi, 'startQuiz', { orgId: t.orgId, quizId: lq.quiz.id });
    t.tick(20_000);
    const answers = Object.fromEntries(Object.entries(lq.keys).map(([k, v]) => [k, v.answer as string]));
    const r = await t.call(kofi, 'submitQuiz', { orgId: t.orgId, quizId: lq.quiz.id, attemptId: s.attemptId, answers });
    expect(r.percent).toBe(100);
  });
});

describe('M5: game scores are replayed on the server', () => {
  it('accepts honest moves and rejects a bot', async () => {
    const t = await setupOrg();
    const kofi = t.learners[0]!;
    const s = await t.call(kofi, 'startGame', { orgId: t.orgId, gameId: 'math-race', level: 2 });
    const problems = mathRaceProblems(s.seed, 2);
    t.tick(30_000);
    const moves = problems.slice(0, 12).map((p, i) => ({ i, value: p.answer, t: (i + 1) * 2000 }));
    const r = await t.call(kofi, 'submitGame', { orgId: t.orgId, gameId: 'math-race', sessionId: s.sessionId, level: 2, moves });
    expect(r.correct).toBe(12);

    const s2 = await t.call(kofi, 'startGame', { orgId: t.orgId, gameId: 'math-race', level: 2 });
    t.tick(5_000);
    const fake = mathRaceProblems(s2.seed, 2).map((p, i) => ({ i, value: p.answer, t: (i + 1) * 1400 }));
    await expectCode(t.call(kofi, 'submitGame', { orgId: t.orgId, gameId: 'math-race', sessionId: s2.sessionId, level: 2, moves: fake }), 'invalid-argument');
  });
});

describe('M6 done-when: Business World through the server', () => {
  it('plays a full challenge, reconciles every ledger and refuses forged decisions', async () => {
    const t = await setupOrg();
    const ch = await t.call(t.teacher, 'createBizChallenge', { orgId: t.orgId, classId: t.cls.classId, seed: 'bluebirds', rounds: 6 });
    await expectCode(t.call(t.learners[0]!, 'submitDecision', {
      orgId: t.orgId, challengeId: ch.challengeId, round: 1,
      decision: { supplierId: 'akumadan', buyQty: 10, marketId: 'makola', sellPrice: 700, storage: 'gold-vault' },
    }), 'invalid-argument');
    await expectCode(t.call(t.learners[0]!, 'advanceRound', { orgId: t.orgId, challengeId: ch.challengeId, expectedRound: 1 }), 'permission-denied');

    for (let round = 1; round <= 6; round++) {
      for (const [i, uid] of t.learners.entries()) {
        if (i === 2 && round % 2 === 0) continue; // Yaw is sometimes late.
        await t.call(uid, 'submitDecision', {
          orgId: t.orgId, challengeId: ch.challengeId, round,
          decision: { supplierId: 'akumadan', buyQty: 8 + i * 4, marketId: i === 1 ? 'kaneshie' : 'makola', sellPrice: 650 + i * 50, storage: 'basic' },
        });
      }
      await t.call(t.teacher, 'advanceRound', { orgId: t.orgId, challengeId: ch.challengeId, expectedRound: round });
      // A double click is harmless.
      const dup = await t.call(t.teacher, 'advanceRound', { orgId: t.orgId, challengeId: ch.challengeId, expectedRound: round });
      expect(dup.alreadyDone).toBe(true);
    }
    const audit = await t.call(t.teacher, 'auditVentures', { orgId: t.orgId, challengeId: ch.challengeId });
    expect(audit.ok).toBe(true);
    const doc = await t.store.get<{ status: string; leaderboard: unknown[] }>(`orgs/${t.orgId}/bizChallenges/${ch.challengeId}`);
    expect(doc!.status).toBe('finished');
    expect(doc!.leaderboard).toHaveLength(3);
  });
});

describe('M7: projects reach the gallery only after approval', () => {
  it('lets a website hold up to 3 small gallery photos and nothing else', async () => {
    const t = await setupOrg();
    const kofi = t.learners[0]!;
    const photo = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
    const page = (photos: unknown[]) => ({ version: 1, theme: 'sunset', sections: photos.map((p) => ({ type: 'image', emoji: '🦒', caption: 'Me', photo: p })) });
    const save = (photos: unknown[]) => t.call(kofi, 'saveProject', { orgId: t.orgId, classId: t.cls.classId, type: 'website', title: 'My page', data: page(photos) });
    await save([photo, photo, photo]);
    await expectCode(save([photo, photo, photo, photo]), 'invalid-argument');
    await expectCode(save(['https://example.com/tracker.png']), 'invalid-argument');
    await expectCode(save(['data:image/svg+xml;base64,PHN2Zz4=']), 'invalid-argument');
    await expectCode(save(['data:image/jpeg;base64,' + 'A'.repeat(70_000)]), 'invalid-argument');
  });
  it('lets a teacher remove one photo from a page and from its gallery copy', async () => {
    const t = await setupOrg();
    const kofi = t.learners[0]!;
    const photo = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
    const data = { version: 1, theme: 'sunset', sections: [{ type: 'image', emoji: '🦒', caption: 'A', photo }, { type: 'image', emoji: '🐘', caption: 'B', photo }] };
    const p = await t.call(kofi, 'saveProject', { orgId: t.orgId, classId: t.cls.classId, type: 'website', title: 'My page', data });
    await t.call(kofi, 'submitProject', { orgId: t.orgId, projectId: p.projectId });
    await t.call(t.teacher, 'reviewProject', { orgId: t.orgId, projectId: p.projectId, approve: true });
    await expectCode(t.call(kofi, 'removeProjectPhoto', { orgId: t.orgId, projectId: p.projectId, section: 0 }), 'permission-denied');
    await t.call(t.teacher, 'removeProjectPhoto', { orgId: t.orgId, projectId: p.projectId, section: 0 });
    type Site = { sections: { photo?: string; caption: string }[] };
    const doc = await t.store.get<{ data: Site; feedback: string; status: string }>(`orgs/${t.orgId}/projects/${p.projectId}`);
    expect(doc!.data.sections[0]!.photo).toBeUndefined();
    expect(doc!.data.sections[0]!.caption).toBe('A');
    expect(doc!.data.sections[1]!.photo).toBe(photo);
    expect(doc!.feedback).toMatch(/removed a photo/);
    expect(doc!.status).toBe('approved');
    const g = await t.store.get<{ data: Site }>(`gallery/${t.orgId}_${p.projectId}`);
    expect(g!.data.sections[0]!.photo).toBeUndefined();
    expect(g!.data.sections[1]!.photo).toBe(photo);
    await expectCode(t.call(t.teacher, 'removeProjectPhoto', { orgId: t.orgId, projectId: p.projectId, section: 0 }), 'not-found');
  });
  it('publishes a pseudonym, never the name', async () => {
    const t = await setupOrg();
    const kofi = t.learners[0]!;
    const p = await t.call(kofi, 'saveProject', { orgId: t.orgId, classId: t.cls.classId, type: 'game', title: 'Mango Catcher', data: { blocks: [] } });
    await expectCode(t.call(kofi, 'reviewProject', { orgId: t.orgId, projectId: p.projectId, approve: true }), 'permission-denied');
    await t.call(kofi, 'submitProject', { orgId: t.orgId, projectId: p.projectId });
    await expectCode(t.call(kofi, 'reviewProject', { orgId: t.orgId, projectId: p.projectId, approve: true }), 'permission-denied');
    await t.call(t.teacher, 'reviewProject', { orgId: t.orgId, projectId: p.projectId, approve: true });
    const items = await t.store.list<{ pseudonym: string; title: string }>('gallery');
    expect(items).toHaveLength(1);
    expect(items[0]!.data.pseudonym).not.toContain('Kofi');
    await t.call(t.learners[1]!, 'react', { orgId: t.orgId, itemId: items[0]!.id, emoji: '🤩' });
    await expectCode(t.call(t.learners[1]!, 'react', { orgId: t.orgId, itemId: items[0]!.id, emoji: '🤩' }), 'already-exists');
  });
});

describe('Fun layer: pets, the daily challenge and the class team goal', () => {
  it('lets a learner name a pet but only dress it in things they have unlocked', async () => {
    const t = await setupOrg();
    const kofi = t.learners[0]!;
    const r = await t.call(kofi, 'setPet', { orgId: t.orgId, pet: { kind: 'goat', name: 'Bobo', wear: [] } });
    expect(r.pet).toEqual({ kind: 'goat', name: 'Bobo', wear: [] });
    // A crown needs 1000 XP.
    await expectCode(t.call(kofi, 'setPet', { orgId: t.orgId, pet: { kind: 'goat', name: 'Bobo', wear: ['crown'] } }), 'invalid-argument');
    // Finishing a lesson unlocks the cap.
    await t.call(kofi, 'completeLesson', { orgId: t.orgId, lessonId: 'fractions-market', checkAnswers: {} });
    await t.call(kofi, 'setPet', { orgId: t.orgId, pet: { kind: 'goat', name: 'Bobo', wear: ['cap'] } });
    const p = await t.store.get<{ pet: unknown }>(`orgs/${t.orgId}/progress/${kofi}`);
    expect(p?.pet).toEqual({ kind: 'goat', name: 'Bobo', wear: ['cap'] });
    // Teachers have no pet.
    await expectCode(t.call(t.teacher, 'setPet', { orgId: t.orgId, pet: { kind: 'goat', name: 'X', wear: [] } }), 'permission-denied');
  });

  it('grades the daily challenge on the server, spins the wheel once a day', async () => {
    const t = await setupOrg();
    const ama = t.learners[1]!;
    const { dailyQuestions, dailyXp } = await import('@funpath/shared');
    const { dayKey } = await import('../src');
    const qs = dailyQuestions('JHS1', dayKey(t.now()));
    expect(qs).toHaveLength(5);
    const answers = qs.map((q, i) => (i < 4 ? q.answer : 'wrong'));
    const r = await t.call(ama, 'submitDaily', { orgId: t.orgId, level: 'JHS1', answers });
    expect(r.correct).toBe(4);
    expect(r.right).toEqual([true, true, true, true, false]);
    expect(r.xp).toBe(dailyXp(4) + r.wheel.xp);
    await expectCode(t.call(ama, 'submitDaily', { orgId: t.orgId, level: 'JHS1', answers }), 'failed-precondition');
    const p = await t.store.get<{ daily: { count: number }; stickers?: string[]; streak: { days: number } }>(`orgs/${t.orgId}/progress/${ama}`);
    expect(p?.daily.count).toBe(1);
    expect(p?.streak.days).toBe(1);
    if (r.wheel.sticker) expect(p?.stickers).toEqual([r.wheel.sticker]);
    // Tomorrow there is a new one, and the streak grows.
    t.tick(86_400_000);
    const qs2 = dailyQuestions('JHS1', dayKey(t.now()));
    const r2 = await t.call(ama, 'submitDaily', { orgId: t.orgId, level: 'JHS1', answers: qs2.map((q) => q.answer) });
    expect(r2.correct).toBe(5);
    expect(r2.streak).toBe(2);
  });

  it('adds every learner’s XP to the class team goal, which only staff can change', async () => {
    const t = await setupOrg();
    await expectCode(t.call(t.learners[0]!, 'setTeamGoal', { orgId: t.orgId, classId: t.cls.classId, goal: 100, reward: 'Party' }), 'permission-denied');
    await t.call(t.teacher, 'setTeamGoal', { orgId: t.orgId, classId: t.cls.classId, goal: 50, reward: 'Football on Friday' });
    for (const uid of t.learners) await t.call(uid, 'completeLesson', { orgId: t.orgId, lessonId: 'fractions-market', checkAnswers: {} });
    const mid = await t.store.get<{ team: { xp: number; reachedAt?: number } }>(`orgs/${t.orgId}/classes/${t.cls.classId}`);
    expect(mid?.team.xp).toBe(45);
    expect(mid?.team.reachedAt).toBeUndefined();
    const { dailyQuestions } = await import('@funpath/shared');
    const { dayKey } = await import('../src');
    await t.call(t.learners[0]!, 'submitDaily', { orgId: t.orgId, level: 'JHS1', answers: dailyQuestions('JHS1', dayKey(t.now())).map((q) => q.answer) });
    const cls = await t.store.get<{ team: { xp: number; goal: number; reward: string; reachedAt?: number } }>(`orgs/${t.orgId}/classes/${t.cls.classId}`);
    expect(cls?.team.xp).toBeGreaterThanOrEqual(50);
    expect(cls?.team.reward).toBe('Football on Friday');
    expect(cls?.team.reachedAt).toBeDefined();
  });
});
