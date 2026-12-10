// Whole-journey test of the real Firebase mode, run against the local emulators:
// a school signs up (email, password, confirm), is locked until it pays (test checkout), adds a teacher by name,
// the teacher signs in with the teacher code + name, makes a class, adds a learner by name and starts Business World;
// the learner signs in with the student code + name
// signs in, takes a quiz and submits a plan, and the teacher closes the week.
//
// Run from the repo root:  pnpm test:e2e

const { chromium } = require('playwright');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4321';
const AUTH = 'http://127.0.0.1:9099';
const SHOTS = require('path').join(__dirname, 'screenshots');
require('fs').mkdirSync(SHOTS, { recursive: true });

const log = (...a) => console.log('▶', ...a);

(async () => {
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const errors = [];
  const fresh = async (name) => {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`[${name}] pageerror ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*404/.test(m.text()) && errors.push(`[${name}] ${m.text().slice(0, 300)}`));
    return page;
  };
  await fetch(`${AUTH}/emulator/v1/projects/demo-funpath/accounts`, { method: 'DELETE' });
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-funpath/databases/(default)/documents', { method: 'DELETE' });
  let step = 'start';
  let page;
  try {
    // 1. Owner creates the organisation.
    step = 'signup';
    page = await fresh('owner');
    await page.goto(BASE + '/signup/');
    await page.getByLabel('Your name').first().fill('Monica Owner');
    await page.getByLabel('Email').fill('owner@test.org');
    await page.getByLabel(/^Password/).fill('owner-pass-123');
    await page.getByLabel('Confirm password').fill('owner-pass-123');
    await page.getByLabel('School or organisation name').fill('Test Academy');
    await page.getByPlaceholder(/name$/).first().fill('Accra Main');
    await page.getByText('permission').click();
    await page.getByRole('button', { name: /Create Test Academy/ }).click();
    await page.getByText('is ready!').waitFor({ timeout: 30000 });
    const studentCode = (await page.getByTestId('new-student-code').textContent()).trim();
    const staffCode = (await page.getByTestId('new-staff-code').textContent()).trim();
    log('org created, student code', studentCode, 'teacher code', staffCode);
    await page.screenshot({ path: `${SHOTS}/0-codes.png` });

    // 2. Nothing opens until the school pays: the admin only reaches billing.
    step = 'pay';
    await page.getByRole('button', { name: /Choose a plan/ }).click();
    await page.waitForURL(/\/admin\/billing\//);
    await page.getByText('is not open yet').waitFor({ timeout: 20000 });
    await page.goto(BASE + '/admin/people/');
    await page.waitForURL(/\/admin\/billing\//, { timeout: 20000 });
    log('unpaid admin is kept on the billing page');
    await page.getByRole('button', { name: /Pay GHS 500/ }).click();
    await page.waitForURL(/\/pay\//, { timeout: 20000 });
    await page.getByRole('button', { name: /Pay with/ }).click();
    await page.getByText('Payment received').waitFor({ timeout: 30000 });
    log('school paid (test checkout) and is open');

    // 3. Owner adds a teacher: a name is enough.
    step = 'add-teacher';
    await page.goto(BASE + '/admin/people/');
    await page.getByTestId('staff-code').waitFor({ timeout: 20000 });
    await page.getByRole('button', { name: /Add teacher/ }).click();
    await page.getByPlaceholder('Mr Yaw Darko').fill('Ms Test Teacher');
    await page.getByRole('button', { name: /^➕ Add/ }).click();
    await page.getByText('can sign in now').waitFor({ timeout: 20000 });
    const teacherName = (await page.getByTestId('login-username').textContent()).trim();
    log('teacher added by name; signs in as', teacherName);
    await page.screenshot({ path: `${SHOTS}/1-owner.png`, fullPage: true });
    await page.context().close();

    // 4. Teacher creates a class and a learner.
    step = 'teacher';
    page = await fresh('teacher');
    await page.goto(BASE + '/signin/');
    await page.getByRole('button', { name: /Teacher$/ }).click();
    await page.getByLabel('Teacher code').fill(staffCode.toLowerCase());
    await page.getByLabel('Your name').fill('Ms Test Teacher');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/teach\//, { timeout: 20000 });
    await page.getByRole('button', { name: /New class/ }).click();
    await page.getByLabel('Class name').fill('JHS1 Test');
    await page.getByRole('button', { name: 'Create class' }).click();
    await page.getByText(/Join code:/).waitFor({ timeout: 20000 });
    await page.getByText('JHS1 Test').first().click();
    await page.waitForURL(/\/teach\/class\//);
    await page.getByRole('button', { name: /Add learner/ }).click();
    await page.getByLabel('Student’s name').fill('Kojo Asante');
    await page.getByRole('button', { name: /^➕ Add/ }).click();
    await page.getByText('can sign in now').waitFor({ timeout: 20000 });
    const kidName = (await page.getByTestId('login-username').textContent()).trim();
    const shownCode = (await page.getByTestId('login-code').textContent()).trim();
    if (shownCode !== studentCode) throw new Error(`teacher sees ${shownCode}, expected ${studentCode}`);
    log('learner added by name; signs in as', kidName);
    await page.getByRole('button', { name: /Business World/ }).click();
    await page.getByRole('button', { name: /Start challenge/ }).click();
    await page.getByText(/Week 1 of/).waitFor({ timeout: 30000 });
    log('business challenge started');
    await page.screenshot({ path: `${SHOTS}/2-teacher.png`, fullPage: true });
    const teacherPage = page;

    // 5. Learner signs in, takes a quiz, submits a business plan.
    step = 'learner';
    page = await fresh('learner');
    await page.goto(BASE + '/signin/');
    // A student cannot use the student code to sign in as their teacher.
    await page.getByLabel('Student code').fill(studentCode);
    await page.getByLabel('Your name').fill('Ms Test Teacher');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByText('do not match').waitFor({ timeout: 20000 });
    log('student code refused for a teacher name');
    await page.getByLabel('Your name').fill(kidName);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/learn\//, { timeout: 20000 });
    await page.getByText(/Kojo/).first().waitFor();
    log('learner signed in');
    await page.goto(BASE + '/learn/quiz/?id=jhs1-maths-mix');
    await page.getByRole('button', { name: /Start quiz/ }).click();
    for (let i = 0; i < 30; i++) {
      const submit = page.getByRole('button', { name: /^Submit \(/ });
      if (await submit.count()) { await submit.click(); break; }
      await page.getByRole('button', { name: /Next →/ }).click();
    }
    await page.getByText(/of \d+ points/).waitFor({ timeout: 20000 });
    log('quiz graded by server:', (await page.getByText(/of \d+ points/).textContent()).trim());
    await page.goto(BASE + '/learn/business/');
    await page.getByRole('button', { name: /Submit my plan for week 1/ }).click();
    await page.getByText(/Plan submitted/).waitFor({ timeout: 20000 });
    log('business plan submitted');
    await page.screenshot({ path: `${SHOTS}/3-learner.png`, fullPage: true });

    // 6. Teacher closes the week; results show up.
    step = 'close-week';
    await teacherPage.reload();
    await teacherPage.getByRole('button', { name: /Business World/ }).click();
    await teacherPage.getByText('1/1').or(teacherPage.getByText(/^1$/)).first().waitFor({ timeout: 20000 }).catch(() => {});
    await teacherPage.getByRole('button', { name: /Close week 1/ }).click();
    await teacherPage.getByText(/Week 2 of/).waitFor({ timeout: 30000 });
    log('week 1 closed by server');
    await teacherPage.getByRole('button', { name: /Check every ledger/ }).click();
    await teacherPage.getByText('All ledgers add up').waitFor({ timeout: 20000 });
    log('ledger audit ok');
    await teacherPage.getByRole('button', { name: /Results/ }).click();
    await teacherPage.getByText('Latest activity').waitFor({ timeout: 20000 });
    log('teacher sees results');
    await teacherPage.screenshot({ path: `${SHOTS}/4-results.png`, fullPage: true });
    log('ALL STEPS PASSED');
  } catch (e) {
    process.exitCode = 1;
    console.log('✗ FAILED at', step, '-', e.message.split('\n')[0]);
    if (page) await page.screenshot({ path: `${SHOTS}/fail-${step}.png`, fullPage: true }).catch(() => {});
  }
  if (errors.length) console.log('CONSOLE ERRORS:\n' + [...new Set(errors)].slice(0, 15).join('\n'));
  await browser.close();
})();
