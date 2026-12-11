/**
 * Game Zone. Each game's content comes from a server-issued seed, and the
 * client submits its moves, not its score. The server replays the moves
 * and computes the score itself, so a tampered score is meaningless.
 */
import { createRng, shuffle } from '@funpath/sim';

export class GameRejected extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameRejected';
  }
}

export const GAME_SECONDS = 60;

// ---------------- Math Race ----------------

export interface MathProblem {
  a: number;
  b: number;
  op: '+' | '−' | '×' | '÷';
  answer: number;
}

export function mathRaceProblems(seed: string, level: number, count = 40): MathProblem[] {
  const rng = createRng(`${seed}:math:${level}`);
  const max = 5 + level * 5;
  const ops: MathProblem['op'][] = level <= 1 ? ['+'] : level === 2 ? ['+', '−'] : level <= 4 ? ['+', '−', '×'] : ['+', '−', '×', '÷'];
  const int = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
  return Array.from({ length: count }, () => {
    const op = ops[Math.floor(rng() * ops.length)]!;
    if (op === '×') {
      const a = int(2, Math.min(12, 2 + level * 2));
      const b = int(2, 10);
      return { a, b, op, answer: a * b };
    }
    if (op === '÷') {
      const b = int(2, 10);
      const answer = int(2, 12);
      return { a: b * answer, b, op, answer };
    }
    const a = int(1, max);
    const b = int(1, max);
    if (op === '−') return { a: Math.max(a, b), b: Math.min(a, b), op, answer: Math.abs(a - b) };
    return { a, b, op, answer: a + b };
  });
}

export interface MathMove {
  i: number;
  value: number;
  /** Milliseconds since the round started. */
  t: number;
}

/** Fastest believable answer from a person, in milliseconds. */
export const MIN_ANSWER_MS = 350;

export function scoreMathRace(seed: string, level: number, moves: MathMove[]) {
  const problems = mathRaceProblems(seed, level);
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let correct = 0;
  let lastT = 0;
  moves.forEach((m, idx) => {
    if (m.i !== idx || !problems[m.i]) throw new GameRejected('Moves are out of order.');
    if (m.t - lastT < MIN_ANSWER_MS) throw new GameRejected('Answers arrived faster than a person can type.');
    if (m.t > (GAME_SECONDS + 2) * 1000) throw new GameRejected('Answer arrived after the timer ended.');
    lastT = m.t;
    if (m.value === problems[m.i]!.answer) {
      correct++;
      streak++;
      bestStreak = Math.max(bestStreak, streak);
      score += 10 + Math.min(streak - 1, 5) * 2;
    } else {
      streak = 0;
    }
  });
  return { score, correct, answered: moves.length, bestStreak };
}

// ---------------- Typing Ninja ----------------

const WORDS = [
  'mango', 'kente', 'drum', 'river', 'school', 'market', 'banku', 'plantain', 'sunrise', 'teacher',
  'rocket', 'garden', 'library', 'friend', 'number', 'planet', 'football', 'coconut', 'laptop', 'village',
  'ocean', 'thunder', 'butterfly', 'science', 'harmattan', 'cassava', 'pencil', 'giraffe', 'jollof', 'rainbow',
];

export function typingWords(seed: string, level: number, count = 50): string[] {
  const rng = createRng(`${seed}:typing:${level}`);
  const pool = WORDS.filter((w) => w.length <= 4 + level * 2);
  return Array.from({ length: count }, () => pool[Math.floor(rng() * pool.length)]!);
}

export interface TypingMove {
  i: number;
  typed: string;
  t: number;
}

/** ~300 words per minute is beyond any child: 40 ms per character. */
export const MIN_MS_PER_CHAR = 40;

export function scoreTypingNinja(seed: string, level: number, moves: TypingMove[]) {
  const words = typingWords(seed, level);
  let lastT = 0;
  let score = 0;
  let correct = 0;
  let chars = 0;
  moves.forEach((m, idx) => {
    const word = words[m.i];
    if (m.i !== idx || !word) throw new GameRejected('Moves are out of order.');
    if (m.t - lastT < m.typed.length * MIN_MS_PER_CHAR) throw new GameRejected('Typed faster than humanly possible.');
    if (m.t > (GAME_SECONDS + 2) * 1000) throw new GameRejected('Typed after the timer ended.');
    lastT = m.t;
    if (m.typed === word) {
      correct++;
      chars += word.length;
      score += word.length * 2;
    }
  });
  const wpm = Math.round(chars / 5 / (Math.max(lastT, 1) / 60000));
  return { score, correct, answered: moves.length, wpm };
}

// ---------------- Word Hunter ----------------

const HUNT_WORDS = ['MATH', 'READ', 'PLAY', 'LEARN', 'SHARE', 'BUILD', 'GHANA', 'CODE', 'GAME', 'STAR', 'FARM', 'SUN', 'TREE', 'BOOK'];

export interface WordGrid {
  size: number;
  letters: string[][];
  words: string[];
}

const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [-1, 1],
];

export function wordHunterGrid(seed: string, level: number): WordGrid {
  const rng = createRng(`${seed}:hunt:${level}`);
  const size = 7 + Math.min(level, 3);
  const letters: string[][] = Array.from({ length: size }, () => Array<string>(size).fill(''));
  const words: string[] = [];
  for (const word of shuffle(HUNT_WORDS, rng)) {
    if (words.length >= 5 + level) break;
    for (let attempt = 0; attempt < 60; attempt++) {
      const dirs = level <= 1 ? DIRS.slice(0, 2) : DIRS;
      const [dr, dc] = dirs[Math.floor(rng() * dirs.length)]!;
      const r0 = Math.floor(rng() * size);
      const c0 = Math.floor(rng() * size);
      const cells = [...word].map((_, k) => [r0 + dr * k, c0 + dc * k] as const);
      const fits = cells.every(
        ([r, c], k) => r >= 0 && r < size && c >= 0 && c < size && (letters[r]![c] === '' || letters[r]![c] === word[k]),
      );
      if (!fits) continue;
      cells.forEach(([r, c], k) => (letters[r]![c] = word[k]!));
      words.push(word);
      break;
    }
  }
  const abc = 'ABCDEFGHIJKLMNOPRSTUWY';
  for (const row of letters) for (let c = 0; c < size; c++) if (!row[c]) row[c] = abc[Math.floor(rng() * abc.length)]!;
  return { size, letters, words };
}

export interface HuntMove {
  cells: [number, number][];
  t: number;
}

export function scoreWordHunter(seed: string, level: number, moves: HuntMove[]) {
  const grid = wordHunterGrid(seed, level);
  const found = new Set<string>();
  let lastT = 0;
  for (const m of moves) {
    if (m.t - lastT < 500) throw new GameRejected('Words found faster than a person can drag.');
    if (m.t > (GAME_SECONDS * 2 + 2) * 1000) throw new GameRejected('Found after the timer ended.');
    lastT = m.t;
    if (m.cells.length < 2) continue;
    const [r0, c0] = m.cells[0]!;
    const [r1, c1] = m.cells[1]!;
    const dr = r1 - r0;
    const dc = c1 - c0;
    const straight =
      Math.abs(dr) <= 1 &&
      Math.abs(dc) <= 1 &&
      (dr || dc) &&
      m.cells.every(([r, c], k) => r === r0 + dr * k && c === c0 + dc * k);
    if (!straight) throw new GameRejected('Letters are not in a straight line.');
    const word = m.cells.map(([r, c]) => grid.letters[r]?.[c] ?? '?').join('');
    const reversed = [...word].reverse().join('');
    const hit = grid.words.find((w) => w === word || w === reversed);
    if (hit) found.add(hit);
  }
  const score = [...found].reduce((s, w) => s + w.length * 10, 0) + (found.size === grid.words.length ? 50 : 0);
  return { score, correct: found.size, answered: moves.length, total: grid.words.length };
}

export const GAMES = [
  { id: 'math-race', name: 'Math Race', emoji: '🏎️', subject: 'Maths', blurb: 'Answer sums to speed your car past the finish line.' },
  { id: 'typing-ninja', name: 'Typing Ninja', emoji: '🥷', subject: 'ICT', blurb: 'Slice falling words by typing them before they land.' },
  { id: 'word-hunter', name: 'Word Hunter', emoji: '🔎', subject: 'English', blurb: 'Find hidden words in the letter grid.' },
  { id: 'pizza-fractions', name: 'Pizza Fractions', emoji: '🍕', subject: 'Maths', blurb: 'Top the right number of slices for each hungry customer.' },
  { id: 'word-builder', name: 'Word Builder', emoji: '🔤', subject: 'English', blurb: 'Hear the word, see the picture, build it letter by letter.' },
  { id: 'robot-coder', name: 'Code the Robot', emoji: '🤖', subject: 'ICT', blurb: 'Snap blocks together to steer the robot to its battery.' },
  { id: 'memory-match', name: 'Memory Match', emoji: '🃏', subject: 'Science', blurb: 'Flip cards to pair pictures, words and facts.' },
  { id: 'pattern-power', name: 'Pattern Power', emoji: '🔮', subject: 'Thinking', blurb: 'Crack the pattern: what comes next?' },
  { id: 'drum-echo', name: 'Drum Echo', emoji: '🪘', subject: 'Memory', blurb: 'Listen to the drums, then play the beat back. It grows every round!' },
  { id: 'odd-one-out', name: 'Odd One Out', emoji: '🧐', subject: 'Thinking', blurb: 'Three belong together. Spot the one that does not.' },
  { id: 'mini-sudoku', name: 'Mini Sudoku', emoji: '🔢', subject: 'Logic', blurb: 'Fill the grid so every row, column and box has 1, 2, 3 and 4.' },
] as const;

export const GAME_IDS = GAMES.map((g) => g.id) as unknown as readonly [GameId, ...GameId[]];

export type GameId = (typeof GAMES)[number]['id'];
