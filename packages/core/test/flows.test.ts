import { describe, expect, it } from 'vitest';
import { CATALOG_QUIZ, mathRaceProblems } from '@funpath/shared';
import { createRng } from '@funpath/sim';
import { CoreError, MemoryAuth, MemoryStore, handlers, type Ctx, type HandlerName } from '../src';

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
  });
  const call = <N extends HandlerName>(uid: string | null, name: N, input: unknown) =>
    handlers[name](ctxFor(uid), input) as ReturnType<(typeof handlers)[N]>;
  const tick = (ms: number) => (now += ms);
  return { store, auth, call, tick };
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
  });
  const [accra, kumasi] = org.centreIds as [string, string];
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
      learner: { legalName: `${name} Test`, birthYear: 2015, level: 'JHS1', guardianContact: '024 000 0000', consentRecorded: true },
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
    await t.call(rival, 'signupOrg', { orgName: 'Other School', country: 'GH', centres: [{ name: 'Main', region: 'Volta' }], adminDisplayName: 'Rival' });
    await expectCode(t.call(rival, 'createMember', { orgId: t.orgId, role: 'teacher', centreIds: [t.accra], displayName: 'Spy', email: 's@x.test' }), 'permission-denied');
    await expectCode(t.call(rival, 'postAnnouncement', { orgId: t.orgId, classId: t.cls.classId, text: 'hi' }), 'permission-denied');
    await expectCode(t.call(rival, 'createBizChallenge', { orgId: t.orgId, classId: t.cls.classId }), 'permission-denied');
  });

  it('refuses an under-13 account without consent', async () => {
    const t = await setupOrg();
    await expectCode(t.call(t.teacher, 'createMember', {
      orgId: t.orgId, role: 'student', centreIds: [t.accra], displayName: 'Esi', username: 'esi',
      learner: { legalName: 'Esi T', birthYear: 2018, level: 'P3', guardianContact: '', consentRecorded: false },
    }), 'failed-precondition');
  });

  it('only creates accounts downwards and inside your centre', async () => {
    const t = await setupOrg();
    await expectCode(t.call(t.teacher, 'createMember', { orgId: t.orgId, role: 'teacher', centreIds: [t.accra], displayName: 'X', email: 'x@x.test' }), 'permission-denied');
    await expectCode(t.call(t.centreAdmin, 'createMember', { orgId: t.orgId, role: 'teacher', centreIds: [t.kumasi], displayName: 'X', email: 'x@x.test' }), 'permission-denied');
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
