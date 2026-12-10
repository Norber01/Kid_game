/**
 * Starter catalog content for the pilot. Lessons live in catalog/lessons.ts,
 * quizzes (with their keys kept apart) in catalog/quizzes.ts.
 */
import { LESSONS } from './catalog/lessons';
import { QUIZ_BANK } from './catalog/quizzes';

export const CATALOG_LESSONS = LESSONS;
export const CATALOG_QUIZZES = QUIZ_BANK;
/** The flagship 10-question timed exam used by the M4 checks. */
export const CATALOG_QUIZ = QUIZ_BANK.find((q) => q.quiz.id === 'jhs1-maths-mix')!.quiz;
export const CATALOG_QUIZ_KEYS = QUIZ_BANK.find((q) => q.quiz.id === 'jhs1-maths-mix')!.keys;
