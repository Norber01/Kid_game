/**
 * Quiz Arena grading. Questions ship to the browser without answers; the
 * answer key lives in a staff-only document and only the server grades.
 */

export type QuestionType = 'single' | 'multi' | 'trueFalse' | 'number' | 'short';

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options?: string[];
  points: number;
}

export interface QuizKey {
  /** single/trueFalse/short: one string; multi: list; number: numeric. */
  answer: string | string[] | number;
  /** For short answers: other accepted spellings. */
  accept?: string[];
  /** For numbers: allowed absolute error. */
  tolerance?: number;
  explain: string;
}

export interface Quiz {
  id: string;
  title: string;
  subject: string;
  level: string;
  emoji: string;
  mode: 'practice' | 'exam';
  /** Seconds; 0 = untimed. */
  timeLimit: number;
  questions: QuizQuestion[];
}

export type QuizAnswers = Record<string, string | number | string[]>;

export interface GradedQuestion {
  id: string;
  correct: boolean;
  earned: number;
  points: number;
  given: string | number | string[] | null;
  answer: string | string[] | number;
  explain: string;
}

export interface QuizResult {
  score: number;
  maxScore: number;
  percent: number;
  late: boolean;
  questions: GradedQuestion[];
}

export class GradingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GradingError';
  }
}

const normalise = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Grace for network delay before a timed submission counts as late. */
export const LATE_GRACE_SECONDS = 10;

export function gradeQuiz(
  quiz: Quiz,
  keys: Record<string, QuizKey>,
  answers: QuizAnswers,
  timing?: { startedAt: number; submittedAt: number },
): QuizResult {
  const known = new Set(quiz.questions.map((q) => q.id));
  for (const id of Object.keys(answers)) {
    if (!known.has(id)) throw new GradingError(`Unknown question "${id}" in submission.`);
  }
  const late =
    !!timing && quiz.timeLimit > 0 && (timing.submittedAt - timing.startedAt) / 1000 > quiz.timeLimit + LATE_GRACE_SECONDS;

  const questions = quiz.questions.map((q): GradedQuestion => {
    const key = keys[q.id];
    if (!key) throw new GradingError(`Missing answer key for "${q.id}".`);
    const given = answers[q.id] ?? null;
    let correct = false;
    if (given !== null && !late) {
      switch (q.type) {
        case 'single':
        case 'trueFalse':
          correct = typeof given === 'string' && given === key.answer;
          break;
        case 'multi': {
          const want = new Set(key.answer as string[]);
          const got = Array.isArray(given) ? new Set(given) : new Set<string>();
          correct = want.size === got.size && [...want].every((a) => got.has(a));
          break;
        }
        case 'number': {
          const n = typeof given === 'number' ? given : Number(String(given).replace(/,/g, ''));
          correct = Number.isFinite(n) && Math.abs(n - Number(key.answer)) <= (key.tolerance ?? 0);
          break;
        }
        case 'short': {
          const accepted = [key.answer as string, ...(key.accept ?? [])].map(normalise);
          correct = typeof given === 'string' && accepted.includes(normalise(given));
          break;
        }
      }
    }
    return { id: q.id, correct, earned: correct ? q.points : 0, points: q.points, given, answer: key.answer, explain: key.explain };
  });

  const score = questions.reduce((s, q) => s + q.earned, 0);
  const maxScore = questions.reduce((s, q) => s + q.points, 0);
  return { score, maxScore, percent: maxScore ? Math.round((score / maxScore) * 100) : 0, late, questions };
}
