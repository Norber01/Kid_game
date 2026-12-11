/**
 * Every lesson gets its own quiz, made from the lesson's checks, pairs,
 * sorting and fill-ins. Together with the hand-written quiz bank, every class
 * from KG1 to SHS3 has quizzes that match what it learns.
 */
import { QUIZ_BANK } from './catalog/quizzes';
import { CATALOG_LESSONS } from './content';
import { lessonGameQuestions } from './lesson-flow';
import type { Quiz, QuizKey } from './quiz';

const YOUNG = new Set(['KG1', 'KG2', 'P1', 'P2', 'P3']);

export const lessonQuizId = (lessonId: string) => `lq-${lessonId}`;

export const LESSON_QUIZZES: { quiz: Quiz; keys: Record<string, QuizKey> }[] = CATALOG_LESSONS.map((l) => {
  const qs = lessonGameQuestions(l, `quiz:${l.id}`).slice(0, 8);
  const quiz: Quiz = {
    id: lessonQuizId(l.id),
    title: `${l.title} Quiz`,
    subject: l.subject,
    level: l.level,
    emoji: l.emoji,
    mode: 'practice',
    // Young children take their time; older classes race a gentle clock.
    timeLimit: YOUNG.has(l.level) ? 0 : 60 + qs.length * 20,
    questions: qs.map((q, k) => ({ id: `q${k + 1}`, type: 'single', prompt: q.prompt, options: q.options, points: 1 })),
  };
  const keys = Object.fromEntries(qs.map((q, k) => [`q${k + 1}`, { answer: q.answer, explain: `From the lesson “${l.title}”.` }]));
  return { quiz, keys };
});

/** The starter quizzes: the hand-written bank plus one quiz per lesson. */
export const CATALOG_QUIZZES = [...QUIZ_BANK, ...LESSON_QUIZZES];

/** A starter quiz by id, for orgs that signed up before it was added. */
export const catalogQuiz = (id: string) => CATALOG_QUIZZES.find((q) => q.quiz.id === id);
