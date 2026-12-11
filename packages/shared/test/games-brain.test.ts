import { describe, expect, it } from 'vitest';
import {
  drumBeat,
  GameRejected,
  oddPuzzles,
  patternPuzzles,
  scoreDrum,
  scoreGame,
  scoreOdd,
  scorePattern,
  scoreSudoku,
  sudokuPuzzles,
  sudokuSolved,
  DRUM_SHOW_MS,
  GAMES,
} from '../src';

describe('Pattern Power and Odd One Out', () => {
  it('always has one right answer among unique options', () => {
    for (let level = 1; level <= 10; level++) {
      for (const p of [...patternPuzzles('p', level), ...oddPuzzles('o', level)]) {
        expect(p.options).toContain(p.answer);
        expect(new Set(p.options).size).toBe(p.options.length);
        expect(p.options.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
  it('scores honest play and rejects a bot or an invented answer', () => {
    const ps = patternPuzzles('s', 3);
    const moves = ps.slice(0, 8).map((p, i) => ({ i, pick: p.answer, t: (i + 1) * 2000 }));
    expect(scorePattern('s', 3, moves).correct).toBe(8);
    expect(() => scorePattern('s', 3, [{ i: 0, pick: ps[0]!.answer, t: 100 }])).toThrow(GameRejected);
    expect(() => scorePattern('s', 3, [{ i: 0, pick: 'nope', t: 2000 }])).toThrow(GameRejected);
    const os = oddPuzzles('s', 4);
    expect(scoreOdd('s', 4, [{ i: 0, pick: os[0]!.answer, t: 1500 }]).correct).toBe(1);
  });
});

describe('Drum Echo', () => {
  it('grows the beat, takes lives, and refuses superhuman taps', () => {
    const { start, beat } = drumBeat('d', 2);
    let t = 0;
    const moves = [0, 1, 2].map((r) => {
      const len = start + r;
      t += len * DRUM_SHOW_MS + len * 400;
      return { r, taps: beat.slice(0, len), t };
    });
    const ok = scoreDrum('d', 2, moves);
    expect(ok.correct).toBe(3);
    const wrong = { r: 3, taps: [9], t: t + 10000 };
    expect(() => scoreDrum('d', 2, [...moves, wrong])).toThrow(GameRejected);
    const miss = (k: number) => ({ r: 3, taps: [(beat[0]! + 1) % 4], t: t + 10000 * k });
    expect(scoreDrum('d', 2, [...moves, miss(1), miss(2), miss(3)]).correct).toBe(3);
    expect(() => scoreDrum('d', 2, [...moves, miss(1), miss(2), miss(3), miss(4)])).toThrow(GameRejected);
    expect(() => scoreDrum('d', 2, [{ r: 0, taps: beat.slice(0, start), t: 50 }])).toThrow(GameRejected);
  });
});

describe('Mini Sudoku', () => {
  it('makes valid puzzles and only accepts real solutions', () => {
    const solve = (g: number[]): number[] | null => {
      const k = g.indexOf(0);
      if (k < 0) return g;
      for (let v = 1; v <= 4; v++) {
        const next = [...g];
        next[k] = v;
        const partial = next.map((x) => x || 0);
        const r = Math.floor(k / 4), c = k % 4, br = r - (r % 2), bc = c - (c % 2);
        const peers = [0, 1, 2, 3].flatMap((i) => [r * 4 + i, i * 4 + c]).concat([br * 4 + bc, br * 4 + bc + 1, (br + 1) * 4 + bc, (br + 1) * 4 + bc + 1]);
        if (peers.some((p) => p !== k && partial[p] === v)) continue;
        const s = solve(next);
        if (s) return s;
      }
      return null;
    };
    for (let level = 1; level <= 10; level++) {
      for (const p of sudokuPuzzles('z', level)) {
        const s = solve(p.givens);
        expect(s).not.toBeNull();
        expect(sudokuSolved(p, s!)).toBe(true);
      }
    }
    const p = sudokuPuzzles('z', 2)[0]!;
    const good = solve(p.givens)!;
    expect(scoreSudoku('z', 2, [{ i: 0, grid: good, t: 20000 }]).correct).toBe(1);
    expect(scoreSudoku('z', 2, [{ i: 0, grid: good.map(() => 1), t: 20000 }]).correct).toBe(0);
    expect(() => scoreSudoku('z', 2, [{ i: 0, grid: good, t: 500 }])).toThrow(GameRejected);
  });
  it('is wired into the Game Zone', () => {
    for (const id of ['pattern-power', 'drum-echo', 'odd-one-out', 'mini-sudoku'] as const) {
      expect(GAMES.some((g) => g.id === id)).toBe(true);
      expect(scoreGame(id, 'w', 2, []).score).toBe(0);
    }
  });
});
