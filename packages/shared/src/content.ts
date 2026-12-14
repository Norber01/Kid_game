/**
 * Starter catalog content for the pilot. Lessons live in catalog/lessons.ts,
 * quizzes (with their keys kept apart) in catalog/quizzes.ts.
 */
import { EARLY_LESSONS } from './catalog/lessons-early';
import { LESSONS } from './catalog/lessons';
import { MIDDLE_LESSONS } from './catalog/lessons-middle';
import { SHS_LESSONS } from './catalog/lessons-shs';
import { STORY_LESSONS } from './catalog/lessons-stories';
import { P4_LESSONS } from './catalog/lessons-p4';
import { P5_LESSONS } from './catalog/lessons-p5';
import { P6_LESSONS } from './catalog/lessons-p6';
import { QUIZ_BANK } from './catalog/quizzes';

export const CATALOG_LESSONS = [...EARLY_LESSONS, ...LESSONS, ...MIDDLE_LESSONS, ...SHS_LESSONS, ...STORY_LESSONS, ...P4_LESSONS, ...P5_LESSONS, ...P6_LESSONS];
/** The flagship 10-question timed exam used by the M4 checks. */
export const CATALOG_QUIZ = QUIZ_BANK.find((q) => q.quiz.id === 'jhs1-maths-mix')!.quiz;
export const CATALOG_QUIZ_KEYS = QUIZ_BANK.find((q) => q.quiz.id === 'jhs1-maths-mix')!.keys;
