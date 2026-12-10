/**
 * More Game Zone games. Same fair-play rule as the first three: content comes
 * from the server's seed, the client sends its moves, the server replays them.
 */
import { createRng, shuffle } from '@funpath/sim';
import { GameRejected } from './games';

const rngFor = (seed: string, game: string, level: number) => createRng(`${seed}:${game}:${level}`);

// ---------------- Pizza Fractions (Maths) ----------------

export const PIZZA_SECONDS = 90;

export interface PizzaOrder {
  /** The pizza is cut into this many equal slices. */
  slices: number;
  /** The customer wants num/den of a pizza. */
  num: number;
  den: number;
  customer: string;
  topping: string;
}

const CUSTOMERS = ['🐵', '🦁', '🐘', '🦒', '🐢', '🦜', '🐼', '🐸', '🐰', '🦊'];
const TOPPINGS = ['🍅', '🫑', '🍄', '🌽', '🧅', '🫒'];

export function pizzaOrders(seed: string, level: number, count = 30): PizzaOrder[] {
  const rng = rngFor(seed, 'pizza', level);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rng() * xs.length)]!;
  return Array.from({ length: count }, () => {
    // Level 1-2: the order uses the same number of slices the pizza has (3/8 of an 8-slice pizza).
    // Level 3+: equivalent fractions (1/2 of an 8-slice pizza = 4 slices).
    const slices = level <= 1 ? pick([2, 3, 4]) : level === 2 ? pick([4, 6, 8]) : pick([4, 6, 8, 12]);
    let den = slices;
    if (level >= 3 && rng() < 0.7) {
      const divisors = [2, 3, 4, 6].filter((d) => slices % d === 0 && d < slices);
      if (divisors.length) den = pick(divisors);
    }
    const num = 1 + Math.floor(rng() * (den - (level >= 4 ? 0 : 1)));
    return { slices, num, den, customer: pick(CUSTOMERS), topping: pick(TOPPINGS) };
  });
}

export interface PizzaMove {
  i: number;
  /** How many slices the learner topped and served. */
  served: number;
  t: number;
}

export function scorePizza(seed: string, level: number, moves: PizzaMove[]) {
  const orders = pizzaOrders(seed, level);
  let score = 0;
  let correct = 0;
  let streak = 0;
  let lastT = 0;
  moves.forEach((m, idx) => {
    const o = orders[m.i];
    if (m.i !== idx || !o) throw new GameRejected('Orders are out of order.');
    if (m.t - lastT < 600) throw new GameRejected('Pizzas served faster than a person can tap.');
    if (m.t > (PIZZA_SECONDS + 2) * 1000) throw new GameRejected('Served after closing time.');
    if (!Number.isInteger(m.served) || m.served < 0 || m.served > o.slices) throw new GameRejected('Impossible number of slices.');
    lastT = m.t;
    if (m.served * o.den === o.num * o.slices) {
      correct++;
      streak++;
      score += 10 + Math.min(streak - 1, 5) * 2;
    } else streak = 0;
  });
  return { score, correct, answered: moves.length };
}

// ---------------- Word Builder (English) ----------------

export const WORD_BUILDER_SECONDS = 90;

const PICTURE_WORDS: [string, string][] = [
  ['cat', '🐱'], ['dog', '🐶'], ['sun', '☀️'], ['bus', '🚌'], ['egg', '🥚'], ['hat', '🎩'], ['pen', '🖊️'], ['cup', '☕'],
  ['fish', '🐟'], ['cake', '🎂'], ['drum', '🥁'], ['star', '⭐'], ['moon', '🌙'], ['tree', '🌳'], ['book', '📖'], ['frog', '🐸'],
  ['ball', '⚽'], ['goat', '🐐'], ['rain', '🌧️'], ['ship', '🚢'], ['mango', '🥭'], ['lemon', '🍋'], ['snake', '🐍'], ['house', '🏠'],
  ['chair', '🪑'], ['bread', '🍞'], ['tiger', '🐯'], ['plane', '✈️'], ['zebra', '🦓'], ['clock', '⏰'], ['rocket', '🚀'], ['banana', '🍌'],
  ['turtle', '🐢'], ['pencil', '✏️'], ['flower', '🌸'], ['monkey', '🐵'], ['rabbit', '🐰'], ['school', '🏫'], ['guitar', '🎸'], ['tomato', '🍅'],
  ['elephant', '🐘'], ['computer', '💻'], ['butterfly', '🦋'], ['pineapple', '🍍'], ['umbrella', '☂️'], ['giraffe', '🦒'],
];

export interface WordRound {
  word: string;
  emoji: string;
  /** Letter tiles: the word's letters plus a few extra ones to make it harder. */
  tiles: string[];
}

export function wordBuilderRounds(seed: string, level: number, count = 20): WordRound[] {
  const rng = rngFor(seed, 'wordbuild', level);
  const maxLen = level <= 1 ? 3 : level === 2 ? 4 : level === 3 ? 5 : level === 4 ? 6 : 9;
  const minLen = level <= 2 ? 3 : level - 1;
  const pool = PICTURE_WORDS.filter(([w]) => w.length <= maxLen && w.length >= Math.min(minLen, maxLen));
  const abc = 'abcdefghijklmnoprstuwy';
  return Array.from({ length: count }, (_, k) => {
    const [word, emoji] = shuffle(pool, rng)[k % pool.length]!;
    const extras = Array.from({ length: Math.min(level, 4) }, () => abc[Math.floor(rng() * abc.length)]!);
    return { word, emoji, tiles: shuffle([...word, ...extras], rng) };
  });
}

export interface WordMove {
  i: number;
  built: string;
  t: number;
}

export function scoreWordBuilder(seed: string, level: number, moves: WordMove[]) {
  const rounds = wordBuilderRounds(seed, level);
  let score = 0;
  let correct = 0;
  let lastT = 0;
  moves.forEach((m, idx) => {
    const r = rounds[m.i];
    if (m.i !== idx || !r) throw new GameRejected('Words are out of order.');
    if (typeof m.built !== 'string' || m.built.length > 12) throw new GameRejected('That is not a word.');
    if (m.t - lastT < m.built.length * 200) throw new GameRejected('Letters placed faster than a person can tap.');
    if (m.t > (WORD_BUILDER_SECONDS + 2) * 1000) throw new GameRejected('Built after the timer ended.');
    // Only the tiles that were offered may be used.
    const left = [...r.tiles];
    for (const ch of m.built) {
      const at = left.indexOf(ch);
      if (at < 0) throw new GameRejected('Used a letter that was not on the board.');
      left.splice(at, 1);
    }
    lastT = m.t;
    if (m.built === r.word) {
      correct++;
      score += r.word.length * 5;
    }
  });
  return { score, correct, answered: moves.length };
}

// ---------------- Code the Robot (ICT) ----------------

export const ROBOT_SECONDS = 240;
export const ROBOT_GRID = 6;

export type Dir = 0 | 1 | 2 | 3; // 0 = east, 1 = south, 2 = west, 3 = north
export interface RobotPuzzle {
  start: [number, number];
  dir: Dir;
  goal: [number, number];
  rocks: [number, number][];
  /** Blocks in the shortest program we know: match it for a gold star. */
  par: number;
}
export type RobotBlock = { op: 'forward'; n: number } | { op: 'left' } | { op: 'right' };

const STEP: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

export function robotPuzzles(seed: string, level: number, count = 8): RobotPuzzle[] {
  const rng = rngFor(seed, 'robot', level);
  const int = (n: number) => Math.floor(rng() * n);
  const out: RobotPuzzle[] = [];
  while (out.length < count) {
    // Puzzles get more turns as they go, and more with the level.
    const turns = Math.min(4, Math.floor(out.length / 3) + Math.floor((level - 1) / 2));
    const start: [number, number] = [int(ROBOT_GRID), int(ROBOT_GRID)];
    let dir = int(4) as Dir;
    const startDir = dir;
    let [r, c] = start;
    const path = new Set([`${r},${c}`]);
    let ok = true;
    let blocks = 0;
    for (let seg = 0; seg <= turns && ok; seg++) {
      const len = 1 + int(3);
      for (let k = 0; k < len; k++) {
        r += STEP[dir]![0];
        c += STEP[dir]![1];
        if (r < 0 || c < 0 || r >= ROBOT_GRID || c >= ROBOT_GRID || path.has(`${r},${c}`)) ok = false;
        path.add(`${r},${c}`);
      }
      blocks++;
      if (seg < turns) {
        dir = ((dir + (rng() < 0.5 ? 1 : 3)) % 4) as Dir;
        blocks++;
      }
    }
    if (!ok) continue;
    const rocks: [number, number][] = [];
    const want = 3 + level + int(3);
    for (let tries = 0; rocks.length < want && tries < 60; tries++) {
      const cell: [number, number] = [int(ROBOT_GRID), int(ROBOT_GRID)];
      const key = `${cell[0]},${cell[1]}`;
      if (!path.has(key) && !rocks.some(([a, b]) => a === cell[0] && b === cell[1])) rocks.push(cell);
    }
    out.push({ start, dir: startDir, goal: [r, c], rocks, par: blocks });
  }
  return out;
}

export type RobotOutcome = 'goal' | 'crash' | 'lost';

/** Run a program. Returns every cell visited, so the client animates the same thing the server checks. */
export function runRobot(p: RobotPuzzle, program: RobotBlock[]) {
  let [r, c] = p.start;
  let dir = p.dir;
  const trail: { r: number; c: number; dir: Dir }[] = [{ r, c, dir }];
  for (const b of program) {
    if (b.op === 'left') dir = ((dir + 3) % 4) as Dir;
    else if (b.op === 'right') dir = ((dir + 1) % 4) as Dir;
    else {
      for (let k = 0; k < b.n; k++) {
        r += STEP[dir]![0];
        c += STEP[dir]![1];
        trail.push({ r, c, dir });
        if (r < 0 || c < 0 || r >= ROBOT_GRID || c >= ROBOT_GRID || p.rocks.some(([a, b2]) => a === r && b2 === c))
          return { outcome: 'crash' as RobotOutcome, trail };
        if (r === p.goal[0] && c === p.goal[1]) return { outcome: 'goal' as RobotOutcome, trail };
      }
      continue;
    }
    trail.push({ r, c, dir });
  }
  return { outcome: 'lost' as RobotOutcome, trail };
}

export interface RobotMove {
  /** Puzzle number. A learner may try a puzzle several times before moving on. */
  i: number;
  program: RobotBlock[];
  t: number;
}

function validBlock(b: unknown): b is RobotBlock {
  const x = b as RobotBlock;
  return !!x && (x.op === 'left' || x.op === 'right' || (x.op === 'forward' && Number.isInteger(x.n) && x.n >= 1 && x.n <= ROBOT_GRID));
}

export function scoreRobot(seed: string, level: number, moves: RobotMove[]) {
  const puzzles = robotPuzzles(seed, level);
  const solved = new Map<number, { blocks: number; tries: number }>();
  const tries = new Map<number, number>();
  let lastT = 0;
  let current = 0;
  for (const m of moves) {
    const p = puzzles[m.i];
    if (!p || m.i < current || m.i > current + 1) throw new GameRejected('Puzzles are out of order.');
    if (!Array.isArray(m.program) || m.program.length > 20 || !m.program.every(validBlock)) throw new GameRejected('That program has broken blocks.');
    if (m.t - lastT < 1000) throw new GameRejected('Programs built faster than a person can drag blocks.');
    if (m.t > (ROBOT_SECONDS + 2) * 1000) throw new GameRejected('Ran after the timer ended.');
    lastT = m.t;
    current = m.i;
    if (solved.has(m.i)) continue;
    tries.set(m.i, (tries.get(m.i) ?? 0) + 1);
    if (runRobot(p, m.program).outcome === 'goal') solved.set(m.i, { blocks: m.program.length, tries: tries.get(m.i)! });
  }
  let score = 0;
  let gold = 0;
  for (const [i, s] of solved) {
    const star = s.blocks <= puzzles[i]!.par;
    if (star) gold++;
    score += 30 + (star ? 20 : 0) + (s.tries === 1 ? 10 : 0);
  }
  return { score, correct: solved.size, answered: moves.length, gold };
}

// ---------------- Memory Match (all subjects) ----------------

export const MEMORY_SECONDS = 120;

const MEMORY_SETS: [string, string][][] = [
  // Maths facts
  [['3 × 4', '12'], ['5 × 5', '25'], ['7 + 8', '15'], ['½ of 10', '5'], ['9 × 3', '27'], ['6 × 7', '42'], ['20 − 7', '13'], ['¼ of 8', '2'], ['8 × 8', '64'], ['100 ÷ 5', '20']],
  // Science
  [['☀️', 'Sun'], ['💧', 'Water'], ['🫁', 'Lungs'], ['❤️', 'Heart'], ['🌱', 'Seed'], ['🧲', 'Magnet'], ['⚡', 'Electricity'], ['🌋', 'Volcano'], ['🦴', 'Bone'], ['🌍', 'Earth']],
  // Computers
  [['⌨️', 'Keyboard'], ['🖱️', 'Mouse'], ['🖥️', 'Monitor'], ['🖨️', 'Printer'], ['🔋', 'Battery'], ['📶', 'Wi-Fi'], ['💾', 'Save'], ['🔒', 'Password'], ['📧', 'Email'], ['🌐', 'Website']],
  // Ghana
  [['🇬🇭', 'Ghana'], ['🥁', 'Drum'], ['🍫', 'Cocoa'], ['🌊', 'Lake Volta'], ['🧵', 'Kente'], ['🏛️', 'Accra'], ['🦅', 'Eagle'], ['🍲', 'Jollof'], ['🌴', 'Palm'], ['⚽', 'Black Stars']],
];

export interface MemoryCard {
  pair: number;
  face: string;
}

export function memoryDeck(seed: string, level: number): { topic: number; cards: MemoryCard[] } {
  const rng = rngFor(seed, 'memory', level);
  const topic = Math.floor(rng() * MEMORY_SETS.length);
  const pairs = shuffle(MEMORY_SETS[topic]!, rng).slice(0, Math.min(10, 4 + level));
  const cards = pairs.flatMap(([a, b], pair) => [
    { pair, face: a },
    { pair, face: b },
  ]);
  return { topic, cards: shuffle(cards, rng) };
}

export const MEMORY_TOPICS = ['Maths facts', 'Science', 'Computers', 'Ghana'];

export interface MemoryMove {
  a: number;
  b: number;
  t: number;
}

export function scoreMemory(seed: string, level: number, moves: MemoryMove[]) {
  const { cards } = memoryDeck(seed, level);
  const matched = new Set<number>();
  let lastT = 0;
  let misses = 0;
  for (const m of moves) {
    if (!Number.isInteger(m.a) || !Number.isInteger(m.b) || m.a === m.b || !cards[m.a] || !cards[m.b])
      throw new GameRejected('Those cards are not on the table.');
    if (matched.has(m.a) || matched.has(m.b)) throw new GameRejected('That card was already matched.');
    if (m.t - lastT < 400) throw new GameRejected('Cards flipped faster than a person can tap.');
    if (m.t > (MEMORY_SECONDS + 2) * 1000) throw new GameRejected('Flipped after the timer ended.');
    lastT = m.t;
    if (cards[m.a]!.pair === cards[m.b]!.pair) {
      matched.add(m.a);
      matched.add(m.b);
    } else misses++;
  }
  const pairs = matched.size / 2;
  const all = matched.size === cards.length;
  const score = Math.max(0, pairs * 20 - misses * 2) + (all ? 40 + Math.max(0, Math.round((MEMORY_SECONDS * 1000 - lastT) / 2000)) : 0);
  return { score, correct: pairs, answered: moves.length };
}
