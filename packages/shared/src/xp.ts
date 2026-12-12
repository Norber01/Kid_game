/**
 * XP is kept in its own append-only ledger, never exchangeable for
 * Business World coins. Daily caps per activity stop farming.
 */

export type XpSource = 'lesson' | 'quiz' | 'game' | 'business' | 'project' | 'streak' | 'daily';

export const DAILY_XP_CAP: Record<XpSource, number> = {
  lesson: 100,
  quiz: 120,
  game: 90,
  business: 80,
  project: 60,
  streak: 20,
  // the daily challenge: 4 per right answer plus the prize wheel
  daily: 40,
};

export function xpForLesson(checksCorrect: number, checksTotal: number): number {
  return 15 + (checksTotal ? Math.round((checksCorrect / checksTotal) * 10) : 10);
}

export function xpForQuiz(percent: number): number {
  return Math.round(percent / 5) + (percent === 100 ? 10 : 0);
}

export function xpForGame(score: number): number {
  return Math.min(30, Math.floor(score / 10));
}

/** Apply the daily cap: returns what may actually be awarded. */
export function capXp(source: XpSource, earnedToday: number, amount: number): number {
  return Math.max(0, Math.min(amount, DAILY_XP_CAP[source] - earnedToday));
}

/** Level n needs 50·n² XP in total: early levels arrive quickly. */
export function levelFor(xp: number): { level: number; into: number; needed: number } {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
  const floor = 50 * (level - 1) ** 2;
  const next = 50 * level ** 2;
  return { level, into: xp - floor, needed: next - floor };
}

export const BADGES = [
  { id: 'first-lesson', emoji: '📘', name: 'First Steps', hint: 'Finish your first lesson' },
  { id: 'quiz-ace', emoji: '🎯', name: 'Quiz Ace', hint: 'Score 100% on a quiz' },
  { id: 'speedy', emoji: '⚡', name: 'Speedy Sums', hint: 'Score 150+ in Math Race' },
  { id: 'trader', emoji: '🍅', name: 'Tomato Tycoon', hint: 'Finish a Business World challenge in profit' },
  { id: 'streak-3', emoji: '🔥', name: 'On Fire', hint: 'Learn three days in a row' },
  { id: 'maker', emoji: '🛠️', name: 'Maker', hint: 'Submit a Create Studio project' },
] as const;
