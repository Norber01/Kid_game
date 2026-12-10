import { describe, expect, it } from 'vitest';
import {
  GameRejected,
  memoryDeck,
  pizzaOrders,
  robotPuzzles,
  runRobot,
  scoreMemory,
  scorePizza,
  scoreRobot,
  scoreWordBuilder,
  wordBuilderRounds,
  type RobotBlock,
  type RobotPuzzle,
} from '../src';

/** The program the puzzle was built from, found by a small search, so tests can play honestly. */
function solve(p: RobotPuzzle): RobotBlock[] {
  const ops: RobotBlock[] = [{ op: 'forward', n: 1 }, { op: 'forward', n: 2 }, { op: 'forward', n: 3 }, { op: 'left' }, { op: 'right' }];
  let frontier: RobotBlock[][] = [[]];
  for (let depth = 0; depth < 10; depth++) {
    const next: RobotBlock[][] = [];
    for (const prog of frontier)
      for (const op of ops) {
        const cand = [...prog, op];
        const r = runRobot(p, cand);
        if (r.outcome === 'goal') return cand;
        if (r.outcome === 'lost') next.push(cand);
      }
    frontier = next.slice(0, 4000);
  }
  throw new Error('unsolvable');
}

describe('Pizza Fractions', () => {
  it('scores honest serving, including equivalent fractions', () => {
    const orders = pizzaOrders('s1', 4);
    const moves = orders.slice(0, 10).map((o, i) => ({ i, served: (o.num * o.slices) / o.den, t: (i + 1) * 2000 }));
    expect(moves.every((m) => Number.isInteger(m.served))).toBe(true);
    expect(scorePizza('s1', 4, moves).correct).toBe(10);
  });
  it('rejects robot-speed serving and impossible slices', () => {
    expect(() => scorePizza('s1', 1, [{ i: 0, served: 1, t: 100 }])).toThrow(GameRejected);
    expect(() => scorePizza('s1', 1, [{ i: 0, served: 99, t: 2000 }])).toThrow(GameRejected);
  });
});

describe('Word Builder', () => {
  it('scores words built from the tiles and rejects letters that were not offered', () => {
    const rounds = wordBuilderRounds('s2', 3);
    const moves = rounds.slice(0, 5).map((r, i) => ({ i, built: r.word, t: (i + 1) * 4000 }));
    expect(scoreWordBuilder('s2', 3, moves).correct).toBe(5);
    const bad = rounds[0]!.word.replace(/./, 'q');
    if (!rounds[0]!.tiles.includes('q')) expect(() => scoreWordBuilder('s2', 3, [{ i: 0, built: bad, t: 4000 }])).toThrow(GameRejected);
  });
});

describe('Code the Robot', () => {
  it('makes solvable puzzles and scores a solved program', () => {
    for (const level of [1, 3, 5]) {
      const puzzles = robotPuzzles('s3', level);
      expect(puzzles).toHaveLength(8);
      const moves = puzzles.slice(0, 3).map((p, i) => ({ i, program: solve(p), t: (i + 1) * 5000 }));
      expect(scoreRobot('s3', level, moves).correct).toBe(3);
    }
  });
  it('a crash scores nothing and broken blocks are rejected', () => {
    const p = robotPuzzles('s3', 1)[0]!;
    expect(runRobot(p, []).outcome).toBe('lost');
    expect(runRobot({ ...p, rocks: [[p.start[0] + [0, 1, 0, -1][p.dir]!, p.start[1] + [1, 0, -1, 0][p.dir]!]] }, [{ op: 'forward', n: 1 }]).outcome).toBe('crash');
    expect(scoreRobot('s3', 1, [{ i: 0, program: [], t: 3000 }]).score).toBe(0);
    expect(() => scoreRobot('s3', 1, [{ i: 0, program: [{ op: 'jump' } as never], t: 3000 }])).toThrow(GameRejected);
    expect(() => scoreRobot('s3', 1, [{ i: 5, program: [], t: 3000 }])).toThrow(GameRejected);
  });
});

describe('Memory Match', () => {
  it('scores a perfect game and rejects re-using matched cards', () => {
    const { cards } = memoryDeck('s4', 2);
    const byPair = new Map<number, number[]>();
    cards.forEach((c, i) => byPair.set(c.pair, [...(byPair.get(c.pair) ?? []), i]));
    const moves = [...byPair.values()].map(([a, b], k) => ({ a: a!, b: b!, t: (k + 1) * 1500 }));
    const r = scoreMemory('s4', 2, moves);
    expect(r.correct).toBe(cards.length / 2);
    expect(r.score).toBeGreaterThan(cards.length * 10);
    expect(() => scoreMemory('s4', 2, [moves[0]!, { ...moves[0]!, t: 5000 }])).toThrow(GameRejected);
  });
});
