/**
 * How a lesson is played: one step per screen, then a game built from the
 * lesson's own content, so every lesson (old or new) gets a game for free.
 * Also which lessons a learner sees: their class level first, in order.
 */
import { createRng, shuffle } from '@funpath/sim';
import { CATALOG_LESSONS } from './content';
import { GHANA_LEVELS, SUBJECTS, type Lesson, type LessonBlock } from './models';

export type ReadBlock = Extract<LessonBlock, { type: 'heading' | 'text' | 'image' | 'video' | 'tip' }>;
export type ActivityBlock = Exclude<LessonBlock, ReadBlock>;

export type LessonStep = { kind: 'read'; blocks: ReadBlock[] } | { kind: 'activity'; block: ActivityBlock };

const READ = new Set(['heading', 'text', 'image', 'video', 'tip']);

/**
 * Split a lesson into screens. Reading is grouped (a heading starts a new
 * screen, and a screen holds at most 3 blocks so it fits a phone); every
 * activity gets a screen of its own.
 */
export function lessonSteps(lesson: Lesson): LessonStep[] {
  const steps: LessonStep[] = [];
  let reading: ReadBlock[] = [];
  const flush = () => {
    if (reading.length) steps.push({ kind: 'read', blocks: reading });
    reading = [];
  };
  for (const b of lesson.blocks) {
    if (READ.has(b.type)) {
      if ((b.type === 'heading' && reading.length) || reading.length >= 3) flush();
      reading.push(b as ReadBlock);
    } else {
      flush();
      steps.push({ kind: 'activity', block: b as ActivityBlock });
    }
  }
  flush();
  return steps;
}

export interface GameQuestion {
  prompt: string;
  options: string[];
  answer: string;
}

/** Pick `n` wrong answers from a pool, never the right one. */
function distractors(pool: string[], answer: string, n: number, rng: () => number): string[] {
  return shuffle([...new Set(pool.filter((p) => p !== answer))], rng).slice(0, n);
}

/** Near-miss numbers for a numeric answer, so a fill-in becomes a quick choice. */
function numberNeighbours(answer: string, rng: () => number): string[] {
  const n = Number(answer);
  if (!Number.isFinite(n)) return [];
  const out = new Set<string>();
  for (const d of shuffle([1, -1, 2, -2, 10, -10, 3], rng)) {
    const v = n + d;
    if (v >= 0 && v !== n) out.add(String(v));
    if (out.size === 3) break;
  }
  return [...out];
}

/**
 * Quick-fire questions made from the lesson itself: its checks, matching pairs,
 * sorting, ordering, flashcards and fill-ins. Same seed, same game.
 */
export function lessonGameQuestions(lesson: Lesson, seed = lesson.id): GameQuestion[] {
  const rng = createRng(`lesson-game:${seed}`);
  const qs: GameQuestion[] = [];
  const add = (prompt: string, answer: string, wrong: string[]) => {
    const options = shuffle([answer, ...wrong.slice(0, 3)], rng);
    if (options.length >= 2) qs.push({ prompt, answer, options });
  };
  for (const b of lesson.blocks) {
    switch (b.type) {
      case 'check':
        add(b.prompt, b.answer, b.options.filter((o) => o !== b.answer));
        break;
      case 'match': {
        const rights = b.pairs.map((p) => p[1]);
        for (const [left, right] of b.pairs) add(`${left} → ?`, right, distractors(rights, right, 3, rng));
        break;
      }
      case 'sort':
        for (const it of b.items) add(`Where does “${it.text}” go?`, b.bins[it.bin], [b.bins[it.bin === 0 ? 1 : 0]]);
        break;
      case 'order': {
        if (b.items.length >= 2) {
          add(`${b.prompt} Which comes first?`, b.items[0]!, distractors(b.items, b.items[0]!, 3, rng));
          add(`${b.prompt} Which comes last?`, b.items[b.items.length - 1]!, distractors(b.items, b.items[b.items.length - 1]!, 3, rng));
        }
        break;
      }
      case 'flashcards': {
        const backs = b.cards.map((c) => c.back);
        for (const c of b.cards) add(`${c.front} = ?`, c.back, distractors(backs, c.back, 3, rng));
        break;
      }
      case 'fill': {
        const wrong = numberNeighbours(b.answer, rng);
        if (wrong.length) add(b.prompt, b.answer, wrong);
        break;
      }
    }
  }
  // Shuffle the order; keep it short enough for one round.
  return shuffle(qs, rng).slice(0, 10);
}

/** Stars for a lesson game: 3 for 90%+, 2 for 60%+, 1 for finishing. */
export function lessonGameStars(correct: number, total: number): 0 | 1 | 2 | 3 {
  if (!total) return 0;
  const p = correct / total;
  return p >= 0.9 ? 3 : p >= 0.6 ? 2 : 1;
}

const levelIndex = (l: string) => {
  const i = (GHANA_LEVELS as readonly string[]).indexOf(l);
  return i < 0 ? 99 : i;
};

/**
 * The lesson path for a class level: that level's lessons first, then (so a
 * class is never left with only one or two) the nearest levels, closest first.
 * Within a level, subjects take turns in the order of SUBJECTS.
 */
export function lessonPath(level: string | undefined, min = 6, lessons: Lesson[] = CATALOG_LESSONS): { main: Lesson[]; extra: Lesson[] } {
  const bySubject = (a: Lesson, b: Lesson) => SUBJECTS.indexOf(a.subject) - SUBJECTS.indexOf(b.subject);
  if (!level) return { main: [...lessons].sort((a, b) => levelIndex(a.level) - levelIndex(b.level) || bySubject(a, b)), extra: [] };
  const target = levelIndex(level);
  // Take subjects in turn (a Maths, an English, a Science…, then the next
  // Maths), so a class with many lessons gets a mixed path.
  const own = lessons.filter((l) => l.level === level);
  const turn = new Map<string, number>();
  const count: Record<string, number> = {};
  for (const l of own) turn.set(l.id, (count[l.subject] = (count[l.subject] ?? 0) + 1));
  const main = own.sort((a, b) => turn.get(a.id)! - turn.get(b.id)! || bySubject(a, b));
  const rest = lessons
    .filter((l) => l.level !== level)
    .sort((a, b) => Math.abs(levelIndex(a.level) - target) - Math.abs(levelIndex(b.level) - target) || levelIndex(a.level) - levelIndex(b.level) || bySubject(a, b));
  const extra = main.length >= min ? [] : rest.slice(0, min - main.length);
  return { main, extra };
}
