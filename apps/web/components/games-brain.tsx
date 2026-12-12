'use client';

/**
 * Brain games: Pattern Power, Odd One Out, Drum Echo and Mini Sudoku.
 * The puzzles come from the server's seed; the server replays the moves.
 */
import {
  drumBeat,
  DRUM_LIVES,
  DRUM_PADS,
  DRUM_SECONDS,
  DRUM_SHOW_MS,
  ODD_SECONDS,
  oddPuzzles,
  PATTERN_SECONDS,
  patternPuzzles,
  SUDOKU_SECONDS,
  sudokuPuzzles,
  sudokuSolved,
  type ChoiceMove,
  type ChoicePuzzle,
  type DrumMove,
  type SudokuMove,
} from '@funpath/shared';
import { useEffect, useMemo, useState } from 'react';
import { type GameSession, TimerBar, useRound } from '@/components/games-more';
import { Button } from '@/components/ui';
import { play } from '@/lib/fun';

// ---------------------------------------------------------------- choices

function ChoiceGame({
  s,
  onFinish,
  puzzles,
  seconds,
  ask,
  tileClass,
}: {
  s: GameSession;
  onFinish: (m: ChoiceMove[]) => void;
  puzzles: ChoicePuzzle[];
  seconds: number;
  ask: string;
  tileClass: string;
}) {
  const { moves, end, left, now, done } = useRound<ChoiceMove>(seconds, onFinish, 750);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const p = puzzles[i];
  void s;

  const pick = (o: string) => {
    if (!p || picked || done.current) return;
    moves.current.push({ i, pick: o, t: now() });
    setPicked(o);
    const right = o === p.answer;
    play(right ? 'right' : 'wrong');
    setStreak(right ? streak + 1 : 0);
    if (right) setScore(score + 10 + Math.min(streak + 1, 5) * 2);
    setTimeout(
      () => {
        setPicked(null);
        if (i + 1 >= puzzles.length) end();
        else setI(i + 1);
      },
      right ? 900 : 2200,
    );
  };

  if (!p) return null;
  const right = picked === p.answer;
  return (
    <div>
      <TimerBar left={left} total={seconds}>
        <span className="rounded-full border-2 border-ink bg-sun px-3 py-1 font-bold">⭐ {score}</span>
      </TimerBar>
      <div className="mt-2 text-center text-sm font-bold text-muted">
        Puzzle {i + 1} {streak >= 2 ? <span className="text-orange">· 🔥 ×{streak}</span> : null}
      </div>
      <h2 className="mt-2 text-center font-display text-2xl font-bold">{ask}</h2>
      <div key={i} className="animate-pop mt-4 flex flex-wrap items-center justify-center gap-2 rounded-[26px] border-2 border-ink bg-white p-4" data-testid="brain-tiles">
        {p.tiles.map((t, k) => (
          <span key={k} className={`grid min-w-14 place-items-center rounded-2xl border-2 border-ink/15 bg-paper px-3 py-2 text-center font-display font-bold ${tileClass}`}>
            {t}
          </span>
        ))}
        {tileClass.includes('pattern') ? <span className="grid min-w-14 place-items-center rounded-2xl border-2 border-dashed border-ink bg-sun-soft px-3 py-2 font-display text-3xl font-bold">?</span> : null}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {p.options.map((o) => (
          <button
            key={o}
            onClick={() => pick(o)}
            disabled={!!picked}
            className={`btn-pop rounded-2xl border-2 border-ink px-4 py-4 font-display text-xl font-bold shadow-[0_4px_0_0_#142050] transition ${
              picked && o === p.answer ? 'bg-leaf text-white' : picked === o ? 'animate-shake bg-tomato text-white' : 'bg-white hover:bg-sun-soft'
            }`}
          >
            {o}
          </button>
        ))}
      </div>
      {picked ? (
        <p className={`animate-pop mt-4 rounded-2xl px-4 py-3 text-center font-bold ${right ? 'bg-leaf-soft' : 'bg-tomato-soft'}`}>
          {right ? '✅ Yes! ' : `Not quite: it was ${p.answer}. `}
          {p.why}
        </p>
      ) : null}
    </div>
  );
}

export function PatternPower({ s, onFinish }: { s: GameSession; onFinish: (m: ChoiceMove[]) => void }) {
  const puzzles = useMemo(() => patternPuzzles(s.seed, s.level), [s]);
  return <ChoiceGame s={s} onFinish={onFinish} puzzles={puzzles} seconds={PATTERN_SECONDS} ask="What comes next?" tileClass="pattern text-3xl" />;
}

export function OddOneOut({ s, onFinish }: { s: GameSession; onFinish: (m: ChoiceMove[]) => void }) {
  const puzzles = useMemo(() => oddPuzzles(s.seed, s.level), [s]);
  return <ChoiceGame s={s} onFinish={onFinish} puzzles={puzzles} seconds={ODD_SECONDS} ask="Which one does not belong?" tileClass="text-lg" />;
}

// ---------------------------------------------------------------- drums

const PADS = [
  { emoji: '🔴', cls: 'bg-tomato', lit: 'bg-tomato-soft', hz: 196 },
  { emoji: '🔵', cls: 'bg-sky', lit: 'bg-sky-soft', hz: 262 },
  { emoji: '🟡', cls: 'bg-sun', lit: 'bg-sun-soft', hz: 330 },
  { emoji: '🟢', cls: 'bg-leaf', lit: 'bg-leaf-soft', hz: 392 },
];

let audio: AudioContext | null = null;
function thump(hz: number) {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(hz, audio.currentTime);
    o.frequency.exponentialRampToValueAtTime(hz * 0.6, audio.currentTime + 0.25);
    g.gain.setValueAtTime(0.5, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.3);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.3);
  } catch {
    /* no sound: the lights still show the beat */
  }
}

export function DrumEcho({ s, onFinish }: { s: GameSession; onFinish: (m: DrumMove[]) => void }) {
  const { start, beat } = useMemo(() => drumBeat(s.seed, s.level), [s]);
  const { moves, end, left, now, done } = useRound<DrumMove>(DRUM_SECONDS, onFinish, 0);
  const [round, setRound] = useState(0);
  const [lives, setLives] = useState(DRUM_LIVES);
  const [phase, setPhase] = useState<'show' | 'tap' | 'right' | 'wrong'>('show');
  const [lit, setLit] = useState<number | null>(null);
  const [taps, setTaps] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const len = start + round;

  // Play the beat for this round, then hand over to the learner.
  useEffect(() => {
    if (phase !== 'show') return;
    let k = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const tick = () => {
      if (k >= len) {
        setLit(null);
        setPhase('tap');
        return;
      }
      const pad = beat[k]!;
      setLit(pad);
      thump(PADS[pad]!.hz);
      timers.push(setTimeout(() => setLit(null), DRUM_SHOW_MS - 180));
      k++;
      timers.push(setTimeout(tick, DRUM_SHOW_MS));
    };
    timers.push(setTimeout(tick, 500));
    return () => timers.forEach(clearTimeout);
  }, [phase, len, beat]);

  // Real times only: the beat takes len × DRUM_SHOW_MS to play before tapping starts.
  const send = (t: number[]) => moves.current.push({ r: round, taps: t, t: now() });

  const tap = (pad: number) => {
    if (phase !== 'tap' || done.current) return;
    thump(PADS[pad]!.hz);
    setLit(pad);
    setTimeout(() => setLit(null), 150);
    const next = [...taps, pad];
    if (pad !== beat[next.length - 1]) {
      send(next);
      setTaps([]);
      const l = lives - 1;
      setLives(l);
      setPhase('wrong');
      if (l === 0) setTimeout(end, 1200);
      else setTimeout(() => setPhase('show'), 1400);
      return;
    }
    if (next.length < len) return setTaps(next);
    send(next);
    setTaps([]);
    setScore(score + len * 10);
    setPhase('right');
    setTimeout(() => {
      setRound(round + 1);
      setPhase('show');
    }, 900);
  };

  return (
    <div>
      <TimerBar left={left} total={DRUM_SECONDS}>
        <span className="rounded-full border-2 border-ink bg-sun px-3 py-1 font-bold">⭐ {score}</span>
      </TimerBar>
      <div className="mt-3 flex items-center justify-between font-bold">
        <span>{'❤️'.repeat(lives)}{'🤍'.repeat(DRUM_LIVES - lives)}</span>
        <span>Beat length: {len}</span>
      </div>
      <p className="mt-2 min-h-8 text-center font-display text-2xl font-bold" data-testid="drum-phase">
        {phase === 'show' ? '👂🏾 Listen and watch…' : phase === 'tap' ? `Your turn! ${taps.length}/${len}` : phase === 'right' ? '✅ Perfect! One more drum…' : '❌ Oops! Listen again.'}
      </p>
      <div className="mx-auto mt-4 grid max-w-md grid-cols-2 gap-4">
        {PADS.slice(0, DRUM_PADS).map((p, k) => (
          <button
            key={k}
            aria-label={`Drum ${k + 1}`}
            onClick={() => tap(k)}
            className={`grid aspect-square place-items-center rounded-full border-4 border-ink text-6xl shadow-[0_6px_0_0_#142050] transition ${lit === k ? `${p.lit} scale-95` : p.cls} ${phase === 'tap' ? 'cursor-pointer' : 'cursor-default'}`}
          >
            🪘
          </button>
        ))}
      </div>
      <p className="mt-4 text-center text-sm text-muted">Turn your sound on. Each round adds one more drum to remember.</p>
    </div>
  );
}

// ---------------------------------------------------------------- sudoku

export function MiniSudoku({ s, onFinish }: { s: GameSession; onFinish: (m: SudokuMove[]) => void }) {
  const puzzles = useMemo(() => sudokuPuzzles(s.seed, s.level), [s]);
  const { moves, end, left, now, done } = useRound<SudokuMove>(SUDOKU_SECONDS, onFinish, 2000);
  const [i, setI] = useState(0);
  const [grid, setGrid] = useState<number[]>(() => [...puzzles[0]!.givens]);
  const [state, setState] = useState<'play' | 'right' | 'wrong'>('play');
  const [solved, setSolved] = useState(0);
  // The server wants 2 seconds between tries; rest the buttons instead of faking the clock.
  const [resting, setResting] = useState(false);
  const rest = () => {
    setResting(true);
    setTimeout(() => setResting(false), 2100);
  };
  const p = puzzles[i]!;

  const next = () => {
    if (i + 1 >= puzzles.length) return end();
    setI(i + 1);
    setGrid([...puzzles[i + 1]!.givens]);
    setState('play');
  };
  const cycle = (k: number) => {
    if (p.givens[k] || state === 'right' || done.current) return;
    const g = [...grid];
    g[k] = (g[k]! + 1) % 5;
    setGrid(g);
    setState('play');
  };
  const check = () => {
    moves.current.push({ i, grid: [...grid], t: now() });
    rest();
    if (sudokuSolved(p, grid)) {
      setSolved(solved + 1);
      setState('right');
      setTimeout(next, 900);
    } else setState('wrong');
  };
  const skip = () => {
    moves.current.push({ i, grid: [...grid], t: now() });
    rest();
    next();
  };

  // Cells that break a rule glow red after a wrong check.
  const clash = (k: number) => {
    const v = grid[k];
    if (!v || state !== 'wrong') return false;
    const r = Math.floor(k / 4), c = k % 4, br = r - (r % 2), bc = c - (c % 2);
    const peers = [0, 1, 2, 3].flatMap((x) => [r * 4 + x, x * 4 + c]).concat([br * 4 + bc, br * 4 + bc + 1, (br + 1) * 4 + bc, (br + 1) * 4 + bc + 1]);
    return peers.some((q) => q !== k && grid[q] === v);
  };
  const full = grid.every((v) => v > 0);

  return (
    <div>
      <TimerBar left={left} total={SUDOKU_SECONDS}>
        <span className="rounded-full border-2 border-ink bg-sun px-3 py-1 font-bold">✅ {solved}</span>
      </TimerBar>
      <p className="mt-3 text-center font-bold">
        Puzzle {i + 1}. Tap a box to change its number. Every row, column and coloured box needs 1, 2, 3 and 4.
      </p>
      <div className={`mx-auto mt-4 grid max-w-xs grid-cols-4 overflow-hidden rounded-2xl border-4 border-ink ${state === 'wrong' ? 'animate-shake' : ''}`} data-testid="sudoku-grid">
        {grid.map((v, k) => {
          const r = Math.floor(k / 4), c = k % 4;
          const box = (r < 2 ? 0 : 2) + (c < 2 ? 0 : 1);
          const given = !!p.givens[k];
          return (
            <button
              key={k}
              aria-label={`Row ${r + 1} column ${c + 1}`}
              onClick={() => cycle(k)}
              className={`grid aspect-square place-items-center border border-ink/20 font-display text-4xl font-extrabold ${
                clash(k) ? 'bg-tomato-soft text-tomato' : state === 'right' ? 'bg-leaf-soft' : box === 0 || box === 3 ? 'bg-sky-soft' : 'bg-sun-soft'
              } ${given ? 'text-ink' : 'text-plum'} ${c === 1 ? 'border-r-4 border-r-ink' : ''} ${r === 1 ? 'border-b-4 border-b-ink' : ''}`}
            >
              {v || ''}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex justify-center gap-3">
        <Button tone="leaf" onClick={check} disabled={!full || state === 'right' || resting}>
          ✔ Check
        </Button>
        <Button tone="white" onClick={skip} disabled={state === 'right' || resting}>
          Skip ⏭
        </Button>
      </div>
      {state === 'wrong' ? <p className="mt-3 text-center font-bold text-tomato">Some numbers repeat (red). Try again!</p> : null}
      {state === 'right' ? <p className="mt-3 text-center font-bold text-leaf">🎉 Solved!</p> : null}
    </div>
  );
}
