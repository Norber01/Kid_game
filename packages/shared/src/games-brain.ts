/**
 * Brain games for the Game Zone: patterns, memory, sorting ideas and logic.
 * Not tied to one lesson, but each one trains thinking. Same fair-play rule
 * as the others: the seed makes the puzzles, the client sends its moves, and
 * the server replays them to work out the score.
 */
import { createRng, shuffle } from '@funpath/sim';
import { GameRejected } from './games';

const rngFor = (seed: string, game: string, level: number) => createRng(`${seed}:${game}:${level}`);

/** A question with one right option, shared by Pattern Power and Odd One Out. */
export interface ChoicePuzzle {
  /** What the learner looks at: a row of tiles. */
  tiles: string[];
  options: string[];
  answer: string;
  /** Shown after answering, so every round teaches something. */
  why: string;
}

export interface ChoiceMove {
  i: number;
  pick: string;
  t: number;
}

/** Score a run of choice puzzles: in order, at human speed, inside the timer. */
function scoreChoices(puzzles: ChoicePuzzle[], moves: ChoiceMove[], seconds: number, minMs: number) {
  let score = 0;
  let correct = 0;
  let streak = 0;
  let lastT = 0;
  moves.forEach((m, idx) => {
    const p = puzzles[m.i];
    if (m.i !== idx || !p) throw new GameRejected('Puzzles are out of order.');
    if (!p.options.includes(m.pick)) throw new GameRejected('That answer was not an option.');
    if (m.t - lastT < minMs) throw new GameRejected('Answered faster than a person can read.');
    if (m.t > (seconds + 2) * 1000) throw new GameRejected('Answered after the timer ended.');
    lastT = m.t;
    if (m.pick === p.answer) {
      correct++;
      streak++;
      score += 10 + Math.min(streak, 5) * 2;
    } else streak = 0;
  });
  return { score, correct, answered: moves.length };
}

// ---------------- Pattern Power (logic) ----------------

export const PATTERN_SECONDS = 90;

const PATTERN_EMOJI = ['🔴', '🔵', '🟡', '🟢', '⭐', '🌙', '🍊', '🥁', '🐟', '🦋'];

export function patternPuzzles(seed: string, level: number, count = 30): ChoicePuzzle[] {
  const rng = rngFor(seed, 'pattern', level);
  const int = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const out: ChoicePuzzle[] = [];
  for (let k = 0; k < count; k++) {
    const kinds = level <= 1 ? ['ab', 'abc'] : level <= 3 ? ['ab', 'abc', 'aabb', 'add'] : level <= 5 ? ['abc', 'aabb', 'add', 'sub', 'double'] : ['add', 'sub', 'double', 'square', 'abcb'];
    const kind = kinds[Math.floor(rng() * kinds.length)]!;
    if (kind === 'ab' || kind === 'abc' || kind === 'aabb' || kind === 'abcb') {
      const syms = shuffle(PATTERN_EMOJI, rng).slice(0, 4);
      const unit = kind === 'ab' ? [0, 1] : kind === 'abc' ? [0, 1, 2] : kind === 'aabb' ? [0, 0, 1, 1] : [0, 1, 2, 1];
      const len = int(5, 7);
      const seq = Array.from({ length: len + 1 }, (_, n) => syms[unit[n % unit.length]!]!);
      const answer = seq.pop()!;
      const options = shuffle([...new Set([answer, ...syms.slice(0, 4)])].slice(0, 4), rng);
      const names = { ab: 'two things', abc: 'three things', aabb: 'pairs', abcb: 'there and back' }[kind];
      out.push({ tiles: seq, options, answer, why: `The pattern repeats ${names}: ${unit.map((u) => syms[u]).join(' ')}.` });
      continue;
    }
    let terms: number[] = [];
    let why = '';
    if (kind === 'add') {
      const d = int(2, level <= 3 ? 5 : 12);
      const a = int(1, 20);
      terms = Array.from({ length: 5 }, (_, n) => a + n * d);
      why = `Add ${d} each time.`;
    } else if (kind === 'sub') {
      const d = int(2, 9);
      const a = int(5 * d, 8 * d);
      terms = Array.from({ length: 5 }, (_, n) => a - n * d);
      why = `Take away ${d} each time.`;
    } else if (kind === 'double') {
      const a = int(1, 5);
      terms = Array.from({ length: 5 }, (_, n) => a * 2 ** n);
      why = 'Double the number each time.';
    } else {
      const a = int(1, 4);
      terms = Array.from({ length: 5 }, (_, n) => (a + n) ** 2);
      why = `Square numbers: ${a}×${a}, ${a + 1}×${a + 1}, ${a + 2}×${a + 2}…`;
    }
    const answer = terms.pop()!;
    const wrong = new Set<number>();
    for (const d of shuffle([1, -1, 2, -2, 3, 5, -5, 10], rng)) {
      if (answer + d >= 0) wrong.add(answer + d);
      if (wrong.size === 3) break;
    }
    out.push({ tiles: terms.map(String), options: shuffle([answer, ...wrong].map(String), rng), answer: String(answer), why });
  }
  return out;
}

export function scorePattern(seed: string, level: number, moves: ChoiceMove[]) {
  return scoreChoices(patternPuzzles(seed, level), moves, PATTERN_SECONDS, 700);
}

// ---------------- Odd One Out (thinking and words) ----------------

export const ODD_SECONDS = 90;

/** Groups of things that belong together. Two lists per group: easy and harder. */
const ODD_GROUPS: { name: string; items: string[]; hard?: boolean }[] = [
  { name: 'fruits', items: ['🍌 banana', '🥭 mango', '🍍 pineapple', '🍊 orange', '🍉 watermelon', '🥥 coconut'] },
  { name: 'animals', items: ['🐐 goat', '🐄 cow', '🐔 hen', '🐖 pig', '🐕 dog', '🐑 sheep'] },
  { name: 'things that fly', items: ['🦅 eagle', '✈️ aeroplane', '🦋 butterfly', '🐝 bee', '🚁 helicopter', '🪁 kite'] },
  { name: 'colours', items: ['red', 'blue', 'green', 'yellow', 'purple', 'orange'] },
  { name: 'shapes', items: ['🔺 triangle', '⬛ square', '⚪ circle', '🔷 diamond', '⭐ star', '⬟ pentagon'] },
  { name: 'things in a classroom', items: ['✏️ pencil', '📏 ruler', '📚 book', '🧽 duster', '🎒 bag', '🖍️ crayon'] },
  { name: 'things that live in water', items: ['🐟 tilapia', '🦀 crab', '🐙 octopus', '🐬 dolphin', '🦈 shark', '🐢 turtle'] },
  { name: 'vegetables', items: ['🍅 tomato', '🧅 onion', '🥕 carrot', '🌶️ pepper', '🍆 garden egg', '🥬 kontomire'] },
  { name: 'even numbers', items: ['2', '4', '6', '8', '10', '12', '14', '16', '18', '20'], hard: true },
  { name: 'odd numbers', items: ['1', '3', '5', '7', '9', '11', '13', '15', '17', '19'], hard: true },
  { name: 'regions of Ghana', items: ['Ashanti', 'Volta', 'Bono', 'Oti', 'Savannah', 'Western', 'Central', 'Eastern'], hard: true },
  { name: 'planets', items: ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'], hard: true },
  { name: 'verbs (doing words)', items: ['run', 'jump', 'write', 'cook', 'sing', 'swim', 'dance', 'read'], hard: true },
  { name: 'input devices', items: ['keyboard', 'mouse', 'microphone', 'scanner', 'webcam', 'touchpad'], hard: true },
  { name: 'musical instruments', items: ['🥁 drum', '🎸 guitar', '🎹 piano', '🎺 trumpet', '🎻 violin', '🪇 rattle'] },
  { name: 'body parts', items: ['👀 eyes', '👂 ears', '👃 nose', '✋ hand', '🦶 foot', '🦷 teeth'] },
  { name: 'multiples of 5', items: ['5', '10', '15', '20', '25', '30', '35', '40'], hard: true },
  { name: 'liquids', items: ['💧 water', '🥛 milk', '🧃 juice', '🍵 tea', '🛢️ oil', '🍯 honey'] },
  { name: 'things that give light', items: ['☀️ sun', '💡 bulb', '🔦 torch', '🕯️ candle', '🔥 fire', '⭐ star'] },
];

/** Groups that overlap in meaning (a fish is an animal; a star is a shape and gives light) are never mixed. */
const ODD_CLASH = [
  ['animals', 'things that live in water'],
  ['animals', 'things that fly'],
  ['shapes', 'things that give light'],
  ['fruits', 'vegetables'],
  ['fruits', 'colours'],
  ['even numbers', 'multiples of 5'],
  ['odd numbers', 'multiples of 5'],
];
const clash = (a: string, b: string) => ODD_CLASH.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

export function oddPuzzles(seed: string, level: number, count = 30): ChoicePuzzle[] {
  const rng = rngFor(seed, 'odd', level);
  const groups = ODD_GROUPS.filter((g) => level >= 3 || !g.hard);
  const out: ChoicePuzzle[] = [];
  for (let k = 0; k < count; k++) {
    const [g, ...rest] = shuffle(groups, rng) as [(typeof groups)[number], ...(typeof groups)[number][]];
    const other = rest.find((o) => !clash(g.name, o.name))!;
    const odd = other.items.find((x) => !g.items.includes(x)) ?? other.items[0]!;
    const same = shuffle(g.items, rng).slice(0, 3);
    const tiles = shuffle([...same, odd], rng);
    out.push({ tiles, options: tiles, answer: odd, why: `The others are all ${g.name}.` });
  }
  return out;
}

export function scoreOdd(seed: string, level: number, moves: ChoiceMove[]) {
  return scoreChoices(oddPuzzles(seed, level), moves, ODD_SECONDS, 700);
}

// ---------------- Drum Echo (working memory) ----------------

export const DRUM_SECONDS = 150;
export const DRUM_PADS = 4;
/** How long each drum lights up when the beat is shown. */
export const DRUM_SHOW_MS = 600;

export function drumBeat(seed: string, level: number): { start: number; beat: number[] } {
  const rng = rngFor(seed, 'drum', level);
  const beat = Array.from({ length: 30 }, () => Math.floor(rng() * DRUM_PADS));
  return { start: level <= 2 ? 2 : level <= 5 ? 3 : 4, beat };
}

export interface DrumMove {
  /** Round number, from 0. Round r asks for start + r beats. */
  r: number;
  taps: number[];
  t: number;
}

export const DRUM_LIVES = 3;

export function scoreDrum(seed: string, level: number, moves: DrumMove[]) {
  const { start, beat } = drumBeat(seed, level);
  let round = 0;
  let lives = DRUM_LIVES;
  let score = 0;
  let correct = 0;
  let lastT = 0;
  for (const m of moves) {
    if (lives === 0) throw new GameRejected('The game was already over.');
    if (m.r !== round) throw new GameRejected('Rounds are out of order.');
    const len = start + round;
    if (!Array.isArray(m.taps) || m.taps.length > len || !m.taps.every((x) => Number.isInteger(x) && x >= 0 && x < DRUM_PADS))
      throw new GameRejected('Those drums are not on the table.');
    // The whole beat is played before the learner can tap.
    if (m.t - lastT < len * DRUM_SHOW_MS) throw new GameRejected('Tapped before the beat finished playing.');
    if (m.t > (DRUM_SECONDS + 2) * 1000) throw new GameRejected('Tapped after the timer ended.');
    lastT = m.t;
    const right = m.taps.length === len && m.taps.every((x, k) => x === beat[k]);
    if (right) {
      correct++;
      score += len * 10;
      round++;
      if (start + round > beat.length) break;
    } else lives--;
  }
  return { score, correct, answered: moves.length, longest: correct ? start + correct - 1 : 0 };
}

// ---------------- Mini Sudoku (logic) ----------------

export const SUDOKU_SECONDS = 240;

/** A 4×4 sudoku: every row, column and 2×2 box holds 1, 2, 3 and 4. 0 means empty. */
export interface Sudoku {
  givens: number[];
}

export function sudokuPuzzles(seed: string, level: number, count = 12): Sudoku[] {
  const rng = rngFor(seed, 'sudoku', level);
  const base = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];
  return Array.from({ length: count }, () => {
    // Shuffle without breaking the rules: relabel digits, swap rows in a band,
    // swap the bands, swap columns in a stack, swap the stacks.
    const digits = shuffle([1, 2, 3, 4], rng);
    const flip = () => rng() < 0.5;
    const bands = flip() ? [1, 0] : [0, 1];
    const stacks = flip() ? [1, 0] : [0, 1];
    const rowIn = [flip() ? [1, 0] : [0, 1], flip() ? [1, 0] : [0, 1]];
    const colIn = [flip() ? [1, 0] : [0, 1], flip() ? [1, 0] : [0, 1]];
    const rows = bands.flatMap((b) => rowIn[b]!.map((x) => b * 2 + x));
    const cols = stacks.flatMap((s) => colIn[s]!.map((x) => s * 2 + x));
    const grid = rows.flatMap((r) => cols.map((c) => digits[base[r * 4 + c]! - 1]!));
    const blanks = Math.min(11, 5 + level);
    const hide = new Set(shuffle([...Array(16).keys()], rng).slice(0, blanks));
    return { givens: grid.map((v, k) => (hide.has(k) ? 0 : v)) };
  });
}

/** Is this a correct, complete grid that keeps the puzzle's given numbers? */
export function sudokuSolved(p: Sudoku, grid: number[]): boolean {
  if (!Array.isArray(grid) || grid.length !== 16) return false;
  if (!grid.every((v, k) => Number.isInteger(v) && v >= 1 && v <= 4 && (p.givens[k] === 0 || p.givens[k] === v))) return false;
  const ok = (cells: number[]) => new Set(cells.map((k) => grid[k])).size === 4;
  for (let i = 0; i < 4; i++) {
    if (!ok([0, 1, 2, 3].map((c) => i * 4 + c))) return false;
    if (!ok([0, 1, 2, 3].map((r) => r * 4 + i))) return false;
  }
  for (const [r, c] of [[0, 0], [0, 2], [2, 0], [2, 2]] as const) if (!ok([r * 4 + c, r * 4 + c + 1, (r + 1) * 4 + c, (r + 1) * 4 + c + 1])) return false;
  return true;
}

export interface SudokuMove {
  i: number;
  grid: number[];
  t: number;
}

export function scoreSudoku(seed: string, level: number, moves: SudokuMove[]) {
  const puzzles = sudokuPuzzles(seed, level);
  const solved = new Set<number>();
  const tries = new Map<number, number>();
  let current = 0;
  let lastT = 0;
  for (const m of moves) {
    const p = puzzles[m.i];
    if (!p || m.i < current || m.i > current + 1) throw new GameRejected('Puzzles are out of order.');
    if (m.t - lastT < 2000) throw new GameRejected('Solved faster than a person can think.');
    if (m.t > (SUDOKU_SECONDS + 2) * 1000) throw new GameRejected('Solved after the timer ended.');
    lastT = m.t;
    current = m.i;
    if (solved.has(m.i)) continue;
    tries.set(m.i, (tries.get(m.i) ?? 0) + 1);
    if (sudokuSolved(p, m.grid)) solved.add(m.i);
  }
  let score = 0;
  for (const i of solved) score += 40 + (tries.get(i) === 1 ? 10 : 0);
  return { score, correct: solved.size, answered: moves.length };
}
