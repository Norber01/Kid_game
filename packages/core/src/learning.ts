import {
  CATALOG_QUIZZES,
  catalogQuiz,
  CATALOG_LESSONS,
  GAME_IDS,
  GameRejected,
  scoreGame,
  GradingError,
  SubmitGameInput,
  SubmitQuizInput,
  capXp,
  gradeQuiz,
  paths,
  scoreMathRace,
  scoreTypingNinja,
  scoreWordHunter,
  xpForGame,
  xpForLesson,
  xpForQuiz,
  type HuntMove,
  type Lesson,
  type MathMove,
  type Quiz,
  type QuizKey,
  type TypingMove,
  type XpSource,
} from '@funpath/shared';
import { z } from 'zod';
import { emptyProgress } from './accounts';
import { dayKey, newId, parse, requireMember } from './guards';
import { CoreError, docId, type Ctx } from './store';
import { addTeamXp } from './fun';
import type { AttemptDoc, EnrolmentDoc, MemberDoc, ProgressDoc, XpEntryDoc } from './types';

async function loadProgress(ctx: Ctx, orgId: string, uid: string): Promise<ProgressDoc> {
  const p = await ctx.store.get<ProgressDoc>(paths.progress(orgId, uid));
  if (p) return p;
  const m = await ctx.store.get<MemberDoc>(paths.member(orgId, uid));
  return emptyProgress(uid, m?.displayName ?? 'Learner', m?.centreIds ?? [], ctx.now);
}

async function requireEnrolled(ctx: Ctx, orgId: string, classId: string | undefined, uid: string): Promise<string[]> {
  if (!classId) {
    // Practice: report to every class the learner is in, so their teachers see it.
    const m = await ctx.store.get<MemberDoc>(paths.member(orgId, uid));
    return m?.classIds ?? [];
  }
  const e = await ctx.store.get<EnrolmentDoc>(paths.enrolment(orgId, classId, uid));
  if (!e || e.status !== 'active') throw new CoreError('permission-denied', 'You are not in that class.');
  return [classId];
}

/**
 * Award XP through the append-only ledger, applying daily caps, streaks and badges.
 * `key` makes the award idempotent: the same key never pays twice.
 */
export async function awardXp(
  ctx: Ctx,
  orgId: string,
  uid: string,
  source: XpSource,
  amount: number,
  key: string,
  memo: string,
  mutate?: (p: ProgressDoc) => void,
): Promise<{ awarded: number; progress: ProgressDoc; newBadges: string[] }> {
  const progress = await loadProgress(ctx, orgId, uid);
  const today = dayKey(ctx.now);
  if (progress.xpToday.day !== today) progress.xpToday = { day: today, bySource: {} };
  const awarded = capXp(source, progress.xpToday.bySource[source] ?? 0, amount);

  const ledgerPath = paths.xp(orgId, docId(`${uid}_${key}`));
  let paid = 0;
  if (awarded > 0 && !(await ctx.store.get(ledgerPath))) {
    const entry: XpEntryDoc = { uid, source, amount: awarded, refId: key, at: ctx.now, memo };
    await ctx.store.create(ledgerPath, entry);
    paid = awarded;
    progress.xp += paid;
    progress.xpToday.bySource[source] = (progress.xpToday.bySource[source] ?? 0) + paid;
    await addTeamXp(ctx, orgId, uid, paid);
  }

  // Streak: consecutive days with any learning activity.
  if (progress.streak.lastDay !== today) {
    const yesterday = dayKey(ctx.now - 86_400_000);
    progress.streak = { days: progress.streak.lastDay === yesterday ? progress.streak.days + 1 : 1, lastDay: today };
  }

  const before = new Set(progress.badges);
  mutate?.(progress);
  if (progress.lessonsDone.length >= 1 && !progress.badges.includes('first-lesson')) progress.badges.push('first-lesson');
  if (Object.values(progress.quizBest).some((p) => p === 100) && !progress.badges.includes('quiz-ace')) progress.badges.push('quiz-ace');
  if ((progress.gameBest['math-race'] ?? 0) >= 150 && !progress.badges.includes('speedy')) progress.badges.push('speedy');
  if (progress.streak.days >= 3 && !progress.badges.includes('streak-3')) progress.badges.push('streak-3');
  progress.badges = [...new Set(progress.badges)];
  progress.updatedAt = ctx.now;
  await ctx.store.set(paths.progress(orgId, uid), progress);
  return { awarded: paid, progress, newBadges: progress.badges.filter((b) => !before.has(b)) };
}

export async function findLesson(ctx: Ctx, orgId: string, lessonId: string): Promise<Lesson> {
  const own = await ctx.store.get<Lesson>(paths.lesson(orgId, lessonId));
  const lesson = own ?? (await ctx.store.get<Lesson>(`catalog/lessons/items/${lessonId}`)) ?? CATALOG_LESSONS.find((l) => l.id === lessonId);
  if (!lesson) throw new CoreError('not-found', 'Lesson not found.');
  return lesson;
}

/**
 * Teachers read results per class, under the class path, so a Firestore rule can
 * check the class from the path (a query cannot prove which class an attempt is in).
 */
async function mirrorResult(ctx: Ctx, orgId: string, attemptId: string, a: AttemptDoc) {
  const { detail: _detail, seed: _seed, ...summary } = a;
  for (const classId of a.classIds) await ctx.store.set(`${paths.class(orgId, classId)}/results/${attemptId}`, summary);
}

export async function completeLesson(ctx: Ctx, input: unknown) {
  const data = parse(
    z.object({ orgId: z.string(), lessonId: z.string(), classId: z.string().nullish().transform((v) => v ?? undefined), checkAnswers: z.record(z.string(), z.string()) }),
    input,
  );
  const me = requireMember(ctx, data.orgId, ['student']);
  const classIds = await requireEnrolled(ctx, data.orgId, data.classId, me.uid);
  const lesson = await findLesson(ctx, data.orgId, data.lessonId);
  const checks = lesson.blocks.filter((b) => b.type === 'check');
  const correct = checks.filter((c) => data.checkAnswers[c.id] === c.answer).length;

  const attemptId = docId(`${me.uid}_lesson_${data.lessonId}`);
  const member = await ctx.store.get<MemberDoc>(paths.member(data.orgId, me.uid));
  const attempt: AttemptDoc = {
    uid: me.uid,
    displayName: member?.displayName ?? 'Learner',
    classIds,
    kind: 'lesson',
    refId: data.lessonId,
    status: 'graded',
    serverGraded: true,
    startedAt: ctx.now,
    submittedAt: ctx.now,
    score: correct,
    maxScore: checks.length,
    percent: checks.length ? Math.round((correct / checks.length) * 100) : 100,
  };
  await ctx.store.set(paths.attempt(data.orgId, attemptId), attempt);
  await mirrorResult(ctx, data.orgId, attemptId, attempt);
  const xp = await awardXp(ctx, data.orgId, me.uid, 'lesson', xpForLesson(correct, checks.length), `lesson_${data.lessonId}`, `Finished "${lesson.title}"`, (p) => {
    if (!p.lessonsDone.includes(data.lessonId)) p.lessonsDone.push(data.lessonId);
  });
  return { correct, total: checks.length, xp: xp.awarded, newBadges: xp.newBadges };
}

async function loadQuiz(ctx: Ctx, orgId: string, quizId: string): Promise<Quiz> {
  // Starter quizzes added after an org signed up are served from the catalog.
  const quiz = (await ctx.store.get<Quiz>(paths.quiz(orgId, quizId))) ?? catalogQuiz(quizId)?.quiz;
  if (!quiz) throw new CoreError('not-found', 'Quiz not found.');
  return quiz;
}

/** Start the clock on the server; the client's own clock is never trusted. */
export async function startQuiz(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), quizId: z.string(), classId: z.string().nullish().transform((v) => v ?? undefined) }), input);
  const me = requireMember(ctx, data.orgId, ['student']);
  const classIds = await requireEnrolled(ctx, data.orgId, data.classId, me.uid);
  const quiz = await loadQuiz(ctx, data.orgId, data.quizId);
  const member = await ctx.store.get<MemberDoc>(paths.member(data.orgId, me.uid));
  const attemptId = newId(ctx, 't_');
  const attempt: AttemptDoc = {
    uid: me.uid,
    displayName: member?.displayName ?? 'Learner',
    classIds,
    kind: 'quiz',
    refId: data.quizId,
    status: 'started',
    serverGraded: true,
    startedAt: ctx.now,
  };
  await ctx.store.create(paths.attempt(data.orgId, attemptId), attempt);
  return { attemptId, startedAt: ctx.now, timeLimit: quiz.timeLimit };
}

export async function submitQuiz(ctx: Ctx, input: unknown) {
  const data = parse(SubmitQuizInput, input);
  const me = requireMember(ctx, data.orgId, ['student']);
  const path = paths.attempt(data.orgId, data.attemptId);
  const attempt = await ctx.store.get<AttemptDoc>(path);
  if (!attempt || attempt.uid !== me.uid || attempt.kind !== 'quiz' || attempt.refId !== data.quizId)
    throw new CoreError('not-found', 'Attempt not found.');
  if (attempt.status !== 'started') throw new CoreError('failed-precondition', 'This attempt was already submitted.');

  const quiz = await loadQuiz(ctx, data.orgId, data.quizId);
  const keyDoc =
    (await ctx.store.get<{ keys: Record<string, QuizKey> }>(paths.quizKeys(data.orgId, data.quizId))) ??
    (catalogQuiz(data.quizId) ? { keys: catalogQuiz(data.quizId)!.keys } : null);
  if (!keyDoc) throw new CoreError('failed-precondition', 'This quiz has no answer key yet.');

  let result;
  try {
    result = gradeQuiz(quiz, keyDoc.keys, data.answers, { startedAt: attempt.startedAt, submittedAt: ctx.now });
  } catch (e) {
    if (e instanceof GradingError) {
      await ctx.store.set(path, { ...attempt, status: 'rejected', submittedAt: ctx.now, detail: { reason: e.message } });
      throw new CoreError('invalid-argument', e.message);
    }
    throw e;
  }
  const graded: AttemptDoc = {
    ...attempt,
    status: 'graded',
    submittedAt: ctx.now,
    score: result.score,
    maxScore: result.maxScore,
    percent: result.percent,
    detail: { late: result.late, correct: result.questions.map((q) => q.correct) },
  };
  await ctx.store.set(path, graded);
  await mirrorResult(ctx, data.orgId, data.attemptId, graded);
  const xp = await awardXp(ctx, data.orgId, me.uid, 'quiz', xpForQuiz(result.percent), `quiz_${data.attemptId}`, `Quiz "${quiz.title}": ${result.percent}%`, (p) => {
    p.quizBest[data.quizId] = Math.max(p.quizBest[data.quizId] ?? 0, result.percent);
  });
  // Answers are revealed only now, after submission.
  return { ...result, xp: xp.awarded, newBadges: xp.newBadges };
}

export async function startGame(ctx: Ctx, input: unknown) {
  const data = parse(
    z.object({ orgId: z.string(), gameId: z.enum(GAME_IDS), level: z.number().int().min(1).max(10), classId: z.string().nullish().transform((v) => v ?? undefined) }),
    input,
  );
  const me = requireMember(ctx, data.orgId, ['student']);
  const classIds = await requireEnrolled(ctx, data.orgId, data.classId, me.uid);
  const member = await ctx.store.get<MemberDoc>(paths.member(data.orgId, me.uid));
  const sessionId = newId(ctx, 'g_');
  const seed = newId(ctx);
  const attempt: AttemptDoc = {
    uid: me.uid,
    displayName: member?.displayName ?? 'Learner',
    classIds,
    kind: 'game',
    refId: data.gameId,
    status: 'started',
    serverGraded: true,
    startedAt: ctx.now,
    seed,
    level: data.level,
  };
  await ctx.store.create(paths.attempt(data.orgId, sessionId), attempt);
  return { sessionId, seed, level: data.level };
}

export async function submitGame(ctx: Ctx, input: unknown) {
  const data = parse(SubmitGameInput, input);
  const me = requireMember(ctx, data.orgId, ['student']);
  const path = paths.attempt(data.orgId, data.sessionId);
  const s = await ctx.store.get<AttemptDoc>(path);
  if (!s || s.uid !== me.uid || s.kind !== 'game' || s.refId !== data.gameId || !s.seed)
    throw new CoreError('not-found', 'Game session not found.');
  if (s.status !== 'started') throw new CoreError('failed-precondition', 'This game was already submitted.');
  if (s.level !== data.level) throw new CoreError('invalid-argument', 'Level does not match the session.');

  let result: { score: number; correct: number; answered: number };
  try {
    const moves = data.moves as never[];
    const lastT = Math.max(0, ...moves.map((m: { t?: number }) => m.t ?? 0));
    // The real elapsed time on the server must cover the claimed move times.
    if (lastT > ctx.now - s.startedAt + 3000) throw new GameRejected('Move times do not match the session clock.');
    result = scoreGame(data.gameId, s.seed, s.level, moves);
  } catch (e) {
    if (e instanceof GameRejected || e instanceof TypeError) {
      await ctx.store.set(path, { ...s, status: 'rejected', submittedAt: ctx.now, detail: { reason: (e as Error).message } });
      throw new CoreError('invalid-argument', `Score rejected: ${(e as Error).message}`);
    }
    throw e;
  }
  const graded: AttemptDoc = { ...s, status: 'graded', submittedAt: ctx.now, score: result.score, detail: result };
  await ctx.store.set(path, graded);
  await mirrorResult(ctx, data.orgId, data.sessionId, graded);
  const xp = await awardXp(ctx, data.orgId, me.uid, 'game', xpForGame(result.score), `game_${data.sessionId}`, `${data.gameId}: ${result.score} points`, (p) => {
    p.gameBest[data.gameId] = Math.max(p.gameBest[data.gameId] ?? 0, result.score);
  });
  return { ...result, xp: xp.awarded, newBadges: xp.newBadges };
}

/** Teachers publish their own quiz: questions are public to the org, keys are staff-only. */
export async function saveQuiz(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), quiz: z.any(), keys: z.record(z.string(), z.any()) }), input);
  requireMember(ctx, data.orgId, ['teacher', 'centreAdmin', 'orgAdmin']);
  const quiz = data.quiz as Quiz;
  if (!quiz?.id || !Array.isArray(quiz.questions)) throw new CoreError('invalid-argument', 'Quiz is incomplete.');
  if (CATALOG_QUIZZES.some((q) => q.quiz.id === quiz.id)) throw new CoreError('permission-denied', 'Starter quizzes cannot be changed. Save a copy with a new id.');
  if (!/^[a-z0-9-]{3,64}$/.test(quiz.id) || quiz.questions.length < 1 || quiz.questions.length > 50) throw new CoreError('invalid-argument', 'Quiz needs a simple id and 1–50 questions.');
  for (const q of quiz.questions) if (!data.keys[q.id]) throw new CoreError('invalid-argument', `Question ${q.id} has no answer.`);
  await ctx.store.set(paths.quiz(data.orgId, quiz.id), quiz);
  await ctx.store.set(paths.quizKeys(data.orgId, quiz.id), { keys: data.keys });
  return { ok: true };
}

