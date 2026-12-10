/**
 * Firestore rules tests (run against the emulator: `pnpm test:rules` at the root).
 * Includes the negative case required by the plan: org A's admin reading org B's class must fail.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, query, where, setDoc, updateDoc, collection, addDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;

const A = 'orgA';
const B = 'orgB';
const claims = {
  adminA: { orgId: A, role: 'orgAdmin', centreIds: ['ca1', 'ca2'] },
  adminB: { orgId: B, role: 'orgAdmin', centreIds: ['cb1'] },
  teacherA: { orgId: A, role: 'teacher', centreIds: ['ca1'] },
  otherTeacherA: { orgId: A, role: 'teacher', centreIds: ['ca2'] },
  centreAdminA2: { orgId: A, role: 'centreAdmin', centreIds: ['ca2'] },
  kofi: { orgId: A, role: 'student', centreIds: ['ca1'] },
  ama: { orgId: A, role: 'student', centreIds: ['ca1'] },
};
const as = (uid: keyof typeof claims) => env.authenticatedContext(uid, claims[uid]).firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-funpath',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
});
afterAll(async () => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `orgs/${A}`), { name: 'Sunrise' });
    await setDoc(doc(db, `orgs/${B}`), { name: 'Other' });
    await setDoc(doc(db, `orgs/${A}/classes/k1`), { centreId: 'ca1', teacherIds: ['teacherA'], name: 'JHS1', level: 'JHS1', subjects: ['Maths'], joinCode: 'ABC234' });
    await setDoc(doc(db, `orgs/${B}/classes/kb`), { centreId: 'cb1', teacherIds: [], name: 'B class' });
    await setDoc(doc(db, `orgs/${A}/classes/k1/enrolments/kofi`), { displayName: 'Kofi', status: 'active' });
    await setDoc(doc(db, `orgs/${A}/classes/k1/announcements/n1`), { text: 'Hello' });
    await setDoc(doc(db, `orgs/${A}/learnerProfiles/kofi`), { legalName: 'Kofi Mensah', centreId: 'ca1' });
    await setDoc(doc(db, `orgs/${A}/progress/kofi`), { uid: 'kofi', xp: 40, centreIds: ['ca1'] });
    await setDoc(doc(db, `orgs/${A}/quizzes/q1`), { title: 'Quiz' });
    await setDoc(doc(db, `orgs/${A}/quizzes/q1/keys/answers`), { keys: { q1: { answer: '15' } } });
    await setDoc(doc(db, `orgs/${A}/attempts/t1`), { uid: 'kofi', classIds: ['k1'], score: 3 });
    await setDoc(doc(db, `orgs/${A}/bizChallenges/b1`), { classId: 'k1', leaderboard: [] });
    await setDoc(doc(db, `orgs/${A}/bizChallenges/b1/ventures/kofi`), { uid: 'kofi', state: { cash: 10000 } });
    await setDoc(doc(db, `orgs/${A}/bizChallenges/b1/ventures/ama`), { uid: 'ama', state: { cash: 10000 } });
    await setDoc(doc(db, `orgs/${A}/classes/k1/results/t1`), { uid: 'kofi', kind: 'quiz', percent: 60 });
    await setDoc(doc(db, `orgs/${A}/projects/p1`), { ownerUid: 'kofi', classId: 'k1', status: 'submitted', title: 'Site' });
    await setDoc(doc(db, 'joinCodes/ABC234'), { orgId: A, classId: 'k1' });
    await setDoc(doc(db, 'gallery/g1'), { orgId: A, scope: 'org', hidden: false, title: 'Mango Catcher' });
    await setDoc(doc(db, 'gallery/g2'), { orgId: A, scope: 'org', hidden: true, title: 'Taken down' });
  });
});

describe('tenant boundary', () => {
  it("org A's admin can read org A's class", async () => {
    await assertSucceeds(getDoc(doc(as('adminA'), `orgs/${A}/classes/k1`)));
  });
  it("org B's admin cannot read org A's class, learners or progress", async () => {
    const db = as('adminB');
    await assertFails(getDoc(doc(db, `orgs/${A}/classes/k1`)));
    await assertFails(getDoc(doc(db, `orgs/${A}/learnerProfiles/kofi`)));
    await assertFails(getDoc(doc(db, `orgs/${A}/progress/kofi`)));
    await assertFails(getDoc(doc(db, `orgs/${A}`)));
  });
  it('an unauthenticated visitor reads nothing', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), `orgs/${A}/classes/k1`)));
  });
});

describe('roles inside one org', () => {
  it('a teacher sees their own class but not its join code index', async () => {
    await assertSucceeds(getDoc(doc(as('teacherA'), `orgs/${A}/classes/k1/enrolments/kofi`)));
    await assertFails(getDoc(doc(as('teacherA'), 'joinCodes/ABC234')));
  });
  it("another centre's teacher cannot see the roster or learner identity", async () => {
    await assertFails(getDoc(doc(as('otherTeacherA'), `orgs/${A}/classes/k1/enrolments/kofi`)));
    await assertFails(getDoc(doc(as('otherTeacherA'), `orgs/${A}/learnerProfiles/kofi`)));
    await assertFails(getDoc(doc(as('centreAdminA2'), `orgs/${A}/learnerProfiles/kofi`)));
  });
  it('a learner reads their own profile and class, never answer keys', async () => {
    await assertSucceeds(getDoc(doc(as('kofi'), `orgs/${A}/learnerProfiles/kofi`)));
    await assertSucceeds(getDoc(doc(as('kofi'), `orgs/${A}/classes/k1/announcements/n1`)));
    await assertSucceeds(getDoc(doc(as('kofi'), `orgs/${A}/quizzes/q1`)));
    await assertFails(getDoc(doc(as('kofi'), `orgs/${A}/quizzes/q1/keys/answers`)));
    await assertSucceeds(getDoc(doc(as('teacherA'), `orgs/${A}/quizzes/q1/keys/answers`)));
  });
  it("a learner cannot see a classmate's profile or business", async () => {
    await assertFails(getDoc(doc(as('ama'), `orgs/${A}/learnerProfiles/kofi`)));
    await assertFails(getDoc(doc(as('kofi'), `orgs/${A}/bizChallenges/b1/ventures/ama`)));
    await assertSucceeds(getDoc(doc(as('kofi'), `orgs/${A}/bizChallenges/b1/ventures/kofi`)));
  });
  it('a learner who is not enrolled cannot read the class', async () => {
    await assertFails(getDoc(doc(as('ama'), `orgs/${A}/classes/k1/announcements/n1`)));
  });
});

describe('scores, coins and XP are function-only', () => {
  it('a learner cannot edit their score, XP or coins', async () => {
    const db = as('kofi');
    await assertFails(updateDoc(doc(db, `orgs/${A}/attempts/t1`), { score: 100 }));
    await assertFails(setDoc(doc(db, `orgs/${A}/progress/kofi`), { uid: 'kofi', xp: 99999, centreIds: ['ca1'] }));
    await assertFails(updateDoc(doc(db, `orgs/${A}/bizChallenges/b1/ventures/kofi`), { 'state.cash': 9999999 }));
    await assertFails(setDoc(doc(db, `orgs/${A}/bizChallenges/b1/ventures/kofi/ledger/x`), { amount: 100000 }));
    await assertFails(addDoc(collection(db, `orgs/${A}/xpLedger`), { uid: 'kofi', amount: 500 }));
  });
  it('nobody can write their own membership or role', async () => {
    await assertFails(setDoc(doc(as('kofi'), `orgs/${A}/members/kofi`), { role: 'orgAdmin' }));
    await assertFails(setDoc(doc(as('teacherA'), `orgs/${A}/members/teacherA`), { role: 'orgAdmin' }));
  });
  it('learners cannot post announcements', async () => {
    await assertFails(addDoc(collection(as('kofi'), `orgs/${A}/classes/k1/announcements`), { text: 'hi' }));
  });
});

describe('gallery and reports', () => {
  it('shows visible items to the same org only', async () => {
    await assertSucceeds(getDoc(doc(as('ama'), 'gallery/g1')));
    await assertFails(getDoc(doc(as('ama'), 'gallery/g2')));
    await assertFails(getDoc(doc(as('adminB'), 'gallery/g1')));
  });
  it('anyone signed in can file a report as themselves', async () => {
    await assertSucceeds(setDoc(doc(as('ama'), 'reports/r1'), { itemId: 'g1', orgId: A, reason: 'unkind', by: 'ama', at: 1, status: 'open' }));
    await assertFails(setDoc(doc(as('ama'), 'reports/r2'), { itemId: 'g1', orgId: A, reason: 'unkind', by: 'kofi', at: 1, status: 'open' }));
  });
});

describe('teacher reports (list queries, as the dashboards run them)', () => {
  it("lets a class's teacher list its results and review queue", async () => {
    const db = as('teacherA');
    await assertSucceeds(getDocs(collection(db, `orgs/${A}/classes/k1/results`)));
    await assertSucceeds(getDocs(query(collection(db, `orgs/${A}/projects`), where('classId', '==', 'k1'))));
  });
  it('refuses other teachers and learners', async () => {
    await assertFails(getDocs(collection(as('otherTeacherA'), `orgs/${A}/classes/k1/results`)));
    await assertFails(getDocs(collection(as('kofi'), `orgs/${A}/classes/k1/results`)));
    await assertFails(getDocs(query(collection(as('otherTeacherA'), `orgs/${A}/projects`), where('classId', '==', 'k1'))));
  });
});
