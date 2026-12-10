/**
 * Builds the demo world by calling the real server handlers, exactly as the
 * app would: an org with two branches, staff, classes, learners, and a few
 * days of activity, so every dashboard has something to show.
 */
import { handlers, testGateway, type Ctx, type HandlerName, type MemoryAuth, type MemoryStore } from '@funpath/core';
import { CATALOG_LESSONS, CATALOG_QUIZZES, mathRaceProblems, typingWords } from '@funpath/shared';
import { createRng, roundView, type Decision } from '@funpath/sim';
import type { Persona } from './backend';

export const DEMO_PASSWORD = 'funpath123';
export const DEMO_STAFF_EMAIL = 'team@funpath.demo';

export async function seedDemoWorld(store: MemoryStore, auth: MemoryAuth) {
  const rng = createRng('sunrise-demo-world');
  let now = Date.now() - 4 * 86_400_000;
  const ctx = (uid: string | null): Ctx => ({
    uid,
    claims: uid ? auth.users[uid]?.claims ?? null : null,
    now,
    store,
    auth,
    random: rng,
    email: uid ? auth.users[uid]?.email : undefined,
    emailVerified: true,
    platformAdmins: [DEMO_STAFF_EMAIL],
    payments: testGateway('/pay/'),
  });
  const call = <N extends HandlerName>(uid: string, name: N, input: unknown) =>
    handlers[name](ctx(uid), input) as ReturnType<(typeof handlers)[N]>;
  const tick = (ms: number) => (now += ms);
  const setPassword = (uid: string) => (auth.users[uid]!.password = DEMO_PASSWORD);
  const pay = async (admin: string, orgId: string, planId: string) => {
    const c = await call(admin, 'startCheckout', { orgId, planId, callbackUrl: 'https://demo.funpath.app/admin/billing/' });
    await call(admin, 'confirmPayment', { orgId, reference: c.reference });
  };

  // --- Organisation and staff ---
  const owner = await auth.createUser({ displayName: 'Mr Kwame Mensah', email: 'kwame@sunrise.demo', password: DEMO_PASSWORD });
  const org = await call(owner, 'signupOrg', {
    orgName: 'Sunrise Learning Hub',
    centreWord: 'branch',
    country: 'GH',
    centres: [
      { name: 'Accra Central', region: 'Greater Accra' },
      { name: 'Kumasi North', region: 'Ashanti' },
    ],
    adminDisplayName: 'Mr Kwame Mensah',
  });
  const { orgId } = org;
  const [accra, kumasi] = org.centreIds as [string, string];
  await pay(owner, orgId, 'school');

  const centreAdmin = (await call(owner, 'createMember', { orgId, role: 'centreAdmin', centreIds: [accra], displayName: 'Mrs Abena Owusu', email: 'abena@sunrise.demo' })).uid;
  const adjoa = (await call(centreAdmin, 'createMember', { orgId, role: 'teacher', centreIds: [accra], displayName: 'Ms Adjoa Boateng', email: 'adjoa@sunrise.demo' })).uid;
  const darko = (await call(owner, 'createMember', { orgId, role: 'teacher', centreIds: [kumasi], displayName: 'Mr Yaw Darko', email: 'darko@sunrise.demo' })).uid;
  [owner, centreAdmin, adjoa, darko].forEach(setPassword);

  // --- Classes and learners ---
  const bluebirds = await call(adjoa, 'createClass', { orgId, centreId: accra, name: 'JHS1 Bluebirds', level: 'JHS1', subjects: ['Maths', 'English', 'ICT', 'Business'] });
  const eagles = await call(darko, 'createClass', { orgId, centreId: kumasi, name: 'JHS2 Eagles', level: 'JHS2', subjects: ['Maths', 'Science', 'Business'] });

  const addLearners = async (teacher: string, centreId: string, code: string, names: string[], birthYear: number) => {
    const uids: string[] = [];
    for (const name of names) {
      const r = await call(teacher, 'createMember', {
        orgId,
        role: 'student',
        centreIds: [centreId],
        displayName: name,
        username: name.toLowerCase().replace(/[^a-z]/g, ''),
        learner: {
          legalName: `${name} ${['Asante', 'Owusu', 'Addo', 'Ofori', 'Quaye', 'Tetteh', 'Agyei', 'Boakye'][uids.length % 8]}`,
          birthYear,
          level: 'JHS1',
          guardianContact: `024 ${String(1000000 + Math.floor(rng() * 8999999)).slice(0, 3)} ${String(Math.floor(rng() * 9000) + 1000)}`,
          consentRecorded: true,
        },
      });
      setPassword(r.uid);
      await call(r.uid, 'joinClass', { code });
      uids.push(r.uid);
    }
    return uids;
  };
  const bb = await addLearners(adjoa, accra, bluebirds.joinCode, ['Kofi', 'Ama', 'Yaw', 'Esi', 'Kwabena', 'Akosua', 'Nana', 'Efua'], 2013);
  const eg = await addLearners(darko, kumasi, eagles.joinCode, ['Kojo', 'Adwoa', 'Fiifi', 'Abena', 'Kweku'], 2012);
  const kofi = bb[0]!;

  // --- Announcements and assignments ---
  await call(adjoa, 'postAnnouncement', { orgId, classId: bluebirds.classId, text: 'Welcome to FuNPath, Bluebirds! 🎉 Start with "Fractions at the Market", then try the Maths Mix quiz.' });
  tick(3600_000);
  const day = 86_400_000;
  const assign = (classId: string, teacher: string, type: string, refId: string, title: string, emoji: string, dueIn: number) =>
    call(teacher, 'createAssignment', { orgId, classId, type, refId, title, emoji, dueAt: now + dueIn * day });
  await assign(bluebirds.classId, adjoa, 'lesson', 'fractions-market', 'Fractions at the Market', '🍊', 3);
  await assign(bluebirds.classId, adjoa, 'quiz', 'jhs1-maths-mix', 'JHS1 Maths Mix (timed)', '🧮', 5);
  await assign(bluebirds.classId, adjoa, 'game', 'math-race', 'Beat 120 in Math Race', '🏎️', 6);
  await assign(eagles.classId, darko, 'lesson', 'water-cycle', 'The Water Cycle', '🌧️', 4);

  // --- A few days of learning ---
  const lessons = CATALOG_LESSONS;
  const skill = (uid: string) => 0.45 + ((uid.charCodeAt(4) + uid.charCodeAt(6)) % 50) / 100;
  for (let d = 0; d < 3; d++) {
    for (const [i, uid] of [...bb, ...eg].entries()) {
      if (rng() < 0.25 && uid !== kofi) continue;
      const classId = bb.includes(uid) ? bluebirds.classId : eagles.classId;
      const lesson = lessons[(i + d * 3) % lessons.length]!;
      const checks = Object.fromEntries(lesson.blocks.filter((b) => b.type === 'check').map((b) => [b.id, rng() < skill(uid) ? b.answer : 'x']));
      await call(uid, 'completeLesson', { orgId, lessonId: lesson.id, classId, checkAnswers: checks });

      const { quiz, keys } = CATALOG_QUIZZES[(i + d) % CATALOG_QUIZZES.length]!;
      const started = await call(uid, 'startQuiz', { orgId, quizId: quiz.id, classId });
      tick(90_000);
      const answers = Object.fromEntries(quiz.questions.map((q) => [q.id, rng() < skill(uid) ? keys[q.id]!.answer : q.options?.[0] ?? '0']));
      await call(uid, 'submitQuiz', { orgId, quizId: quiz.id, attemptId: started.attemptId, answers });

      if (rng() < 0.7) {
        const game = await call(uid, 'startGame', { orgId, gameId: 'math-race', level: 2, classId });
        const problems = mathRaceProblems(game.seed, 2);
        const n = 6 + Math.floor(rng() * 12);
        tick(62_000);
        const moves = problems.slice(0, n).map((p, k) => ({ i: k, value: rng() < skill(uid) + 0.2 ? p.answer : p.answer + 1, t: (k + 1) * Math.floor(60_000 / (n + 1)) }));
        await call(uid, 'submitGame', { orgId, gameId: 'math-race', sessionId: game.sessionId, level: 2, moves });
      }
      if (rng() < 0.4) {
        const game = await call(uid, 'startGame', { orgId, gameId: 'typing-ninja', level: 2, classId });
        const words = typingWords(game.seed, 2);
        tick(62_000);
        const moves = words.slice(0, 10).map((w, k) => ({ i: k, typed: rng() < skill(uid) + 0.2 ? w : `${w}x`, t: (k + 1) * 5000 }));
        await call(uid, 'submitGame', { orgId, gameId: 'typing-ninja', sessionId: game.sessionId, level: 2, moves });
      }
      tick(600_000);
    }
    tick(day - 3 * 3600_000 * 3);
  }

  // --- Business World: three weeks already played ---
  const ch = await call(adjoa, 'createBizChallenge', { orgId, classId: bluebirds.classId, title: 'Tomato Traders of Accra', seed: 'bluebirds-term1', rounds: 8 });
  const config = (await store.get<{ config: Parameters<typeof roundView>[0] }>(`orgs/${orgId}/bizChallenges/${ch.challengeId}`))!.config;
  for (let round = 1; round <= 3; round++) {
    const view = roundView(config, round);
    for (const [i, uid] of bb.entries()) {
      if (i === 6 && round === 2) continue; // Nana missed a week.
      const marketId = i % 3 === 1 ? 'kaneshie' : 'makola';
      const m = view.markets[marketId]!;
      const decision: Decision = {
        supplierId: i % 2 ? 'techiman' : 'akumadan',
        buyQty: Math.max(4, m.expectedDemand + ((i * 3) % 9) - 4),
        marketId,
        sellPrice: Math.round(m.refPrice * (0.9 + ((i * 7) % 5) * 0.06)),
        storage: view.events.some((e) => e.spoilBonusPct) || i % 4 === 0 ? 'cool' : 'basic',
      };
      await call(uid, 'submitDecision', { orgId, challengeId: ch.challengeId, round, decision });
    }
    tick(3600_000);
    await call(adjoa, 'advanceRound', { orgId, challengeId: ch.challengeId, expectedRound: round });
  }
  // Classmates have already submitted for week 4; Kofi has not.
  const view4 = roundView(config, 4);
  for (const [i, uid] of bb.entries()) {
    if (i === 0 || i === 6) continue;
    const m = view4.markets.makola!;
    await call(uid, 'submitDecision', { orgId, challengeId: ch.challengeId, round: 4, decision: { supplierId: 'akumadan', buyQty: m.expectedDemand, marketId: 'makola', sellPrice: m.refPrice, storage: 'basic' } });
  }

  // --- Create Studio and gallery ---
  const amaGame = await call(bb[1]!, 'saveProject', { orgId, classId: bluebirds.classId, type: 'game', title: 'Mango Catcher', data: SAMPLE_GAME });
  await call(bb[1]!, 'submitProject', { orgId, projectId: amaGame.projectId });
  await call(adjoa, 'reviewProject', { orgId, projectId: amaGame.projectId, approve: true, feedback: 'Brilliant! I love the falling mangoes.' });
  const esiSite = await call(bb[3]!, 'saveProject', { orgId, classId: bluebirds.classId, type: 'website', title: 'Save Our Lake Volta', data: SAMPLE_SITE });
  await call(bb[3]!, 'submitProject', { orgId, projectId: esiSite.projectId });
  await call(adjoa, 'reviewProject', { orgId, projectId: esiSite.projectId, approve: true, feedback: 'A powerful message, Esi.' });
  const yawSite = await call(bb[2]!, 'saveProject', { orgId, classId: bluebirds.classId, type: 'website', title: 'Bluebirds Football Club', data: SAMPLE_SITE_2 });
  await call(bb[2]!, 'submitProject', { orgId, projectId: yawSite.projectId });
  const gallery = await store.list('gallery');
  for (const [i, uid] of [...bb.slice(2), ...eg].entries()) {
    const item = gallery[i % gallery.length]!;
    await call(uid, 'react', { orgId, itemId: item.id, emoji: ['👏', '😍', '🤩', '🔥', '💡'][i % 5] }).catch(() => undefined);
  }

  await handlers.refreshRollup(ctx(owner), { orgId });

  // --- A family: a parent paid for two children at home ---
  const mum = await auth.createUser({ displayName: 'Mrs Efua Asante', email: 'efua@family.demo', password: DEMO_PASSWORD });
  const fam = await call(mum, 'signupOrg', { kind: 'family', orgName: 'Asante Family', country: 'GH', adminDisplayName: 'Mrs Efua Asante' });
  await pay(mum, fam.orgId, 'family');
  const kids: string[] = [];
  for (const [name, year] of [['Nhyira', 2016], ['Kobby', 2018]] as const) {
    const r = await call(mum, 'createMember', {
      orgId: fam.orgId, role: 'student', centreIds: fam.centreIds, displayName: name, username: name.toLowerCase(),
      learner: { legalName: `${name} Asante`, birthYear: year, level: 'P4', guardianContact: 'Mrs Efua Asante', consentRecorded: true },
    });
    setPassword(r.uid);
    kids.push(r.uid);
  }
  const lesson = CATALOG_LESSONS[0]!;
  await call(kids[0]!, 'completeLesson', {
    orgId: fam.orgId, lessonId: lesson.id,
    checkAnswers: Object.fromEntries(lesson.blocks.filter((b) => b.type === 'check').map((b) => [b.id, b.answer])),
  });

  // --- A school that signed up but has not paid: everyone but the head is locked out ---
  const head = await auth.createUser({ displayName: 'Mr Elikem Agbo', email: 'head@hilltop.demo', password: DEMO_PASSWORD });
  const hill = await call(head, 'signupOrg', { orgName: 'Hilltop Academy', country: 'GH', centres: [{ name: 'Main campus', region: 'Volta' }], adminDisplayName: 'Mr Elikem Agbo' });

  // --- The FuNPath team, who can open a school after a cash payment ---
  const team = await auth.createUser({ displayName: 'FuNPath Team', email: DEMO_STAFF_EMAIL, password: DEMO_PASSWORD });
  await call(team, 'claimPlatformAdmin', {});

  const personas: Persona[] = [
    { uid: kofi, displayName: 'Kofi', role: 'Student · JHS1 Bluebirds', emoji: '🧒🏾', blurb: 'Lessons, quizzes, games and his tomato business.' },
    { uid: adjoa, displayName: 'Ms Adjoa Boateng', role: 'Teacher · Accra Central', emoji: '👩🏾‍🏫', blurb: 'Runs the class, Business World and project reviews.' },
    { uid: centreAdmin, displayName: 'Mrs Abena Owusu', role: 'Branch admin · Accra Central', emoji: '👩🏾‍💼', blurb: 'Adds teachers and learners at her branch.' },
    { uid: owner, displayName: 'Mr Kwame Mensah', role: 'Org admin · Sunrise Learning Hub', emoji: '👨🏾‍💼', blurb: 'Compares branches and manages the whole organisation.' },
  ];
  const orgSlug = (await store.get<{ slug: string }>(`orgs/${orgId}`))!.slug;
  personas.forEach((p) => (p.orgSlug = orgSlug));
  personas.push(
    { uid: mum, displayName: 'Mrs Efua Asante', role: 'Parent · Asante Family', emoji: '👩🏾‍👧🏾', blurb: 'Paid the family plan and added her two children.', orgSlug: fam.slug },
    { uid: kids[0]!, displayName: 'Nhyira', role: 'Child · Asante Family', emoji: '👧🏾', blurb: 'Learns at home with the family code.', orgSlug: fam.slug },
    { uid: head, displayName: 'Mr Elikem Agbo', role: 'Head · Hilltop Academy (not paid)', emoji: '🔒', blurb: 'Signed up but has not paid: only the billing page opens.', orgSlug: hill.slug },
    { uid: team, displayName: 'FuNPath Team', role: 'Platform staff', emoji: '🛡️', blurb: 'Sees every school and opens one after a cash payment.' },
  );
  return { personas, orgSlug, orgId };
}

export const SAMPLE_GAME = {
  version: 1,
  program: {
    background: '#BDE7FF',
    player: '🧺',
    playerSpeed: 6,
    lives: 3,
    timer: 45,
    spawns: [
      { emoji: '🥭', every: 0.9, speed: 3, effect: 'score', amount: 1 },
      { emoji: '🍌', every: 2.5, speed: 4, effect: 'score', amount: 3 },
      { emoji: '🪨', every: 2, speed: 5, effect: 'life', amount: -1 },
    ],
    winScore: 30,
    message: 'Catch the mangoes, dodge the stones!',
  },
};

export const SAMPLE_SITE = {
  version: 1,
  theme: 'ocean',
  sections: [
    { type: 'hero', heading: 'Save Our Lake Volta 🌊', text: 'Lake Volta gives us fish, water and electricity. Let us keep it clean!', emoji: '🐟' },
    { type: 'text', heading: 'Why it matters', text: 'Plastic bags and bottles end up in the lake and hurt the fish. Fishermen catch fewer fish every year.' },
    { type: 'list', heading: 'What you can do', items: ['Use a reusable bag at the market', 'Never throw rubbish in gutters', 'Join a clean-up day with your class'] },
    { type: 'button', text: 'I promise to help! 💙' },
  ],
};

export const SAMPLE_SITE_2 = {
  version: 1,
  theme: 'sunset',
  sections: [
    { type: 'hero', heading: 'Bluebirds FC ⚽', text: 'The best football club in JHS1!', emoji: '🏆' },
    { type: 'list', heading: 'Our players', items: ['Yaw – striker', 'Kwabena – goalkeeper', 'Nana – defender'] },
    { type: 'button', text: 'Join the team!' },
  ],
};
