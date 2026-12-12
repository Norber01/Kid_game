'use client';

import {
  memoryDeck,
  MEMORY_SECONDS,
  MEMORY_TOPICS,
  PIZZA_SECONDS,
  pizzaOrders,
  ROBOT_GRID,
  ROBOT_SECONDS,
  robotPuzzles,
  runRobot,
  WORD_BUILDER_SECONDS,
  wordBuilderRounds,
  type MemoryMove,
  type PizzaMove,
  type RobotBlock,
  type RobotMove,
  type WordMove,
} from '@funpath/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { play } from '@/lib/fun';

export type GameSession = { sessionId: string; seed: string; level: number };

function useCountdown(seconds: number, onEnd: () => void) {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const started = Date.now();
    const t = setInterval(() => {
      const l = Math.max(0, seconds - Math.floor((Date.now() - started) / 1000));
      setLeft(l);
      if (l === 0) {
        clearInterval(t);
        end.current();
      }
    }, 250);
    return () => clearInterval(t);
  }, [seconds]);
  return left;
}

/** Shared game plumbing: a clock that starts with the round, a move list, and finishing once. */
export function useRound<M extends { t: number }>(seconds: number, onFinish: (m: M[]) => void, minGap: number) {
  const t0 = useRef(Date.now());
  const moves = useRef<M[]>([]);
  const done = useRef(false);
  const end = () => {
    if (done.current) return;
    done.current = true;
    onFinish(moves.current);
  };
  const left = useCountdown(seconds, end);
  /** Time for the next move, never closer than the server allows to the last one. */
  const now = () => Math.max(Date.now() - t0.current, (moves.current.at(-1)?.t ?? 0) + minGap);
  return { moves, end, left, now, done };
}

export function TimerBar({ left, total, children }: { left: number; total: number; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-4 flex-1 overflow-hidden rounded-full border-2 border-ink bg-white">
        <div className={`h-full transition-all duration-300 ${left < 10 ? 'bg-tomato' : 'bg-teal'}`} style={{ width: `${(left / total) * 100}%` }} />
      </div>
      <span className="w-14 text-right font-display text-2xl font-bold tabular-nums">{left}s</span>
      {children}
    </div>
  );
}

function Frac({ n, d, className = '' }: { n: number; d: number; className?: string }) {
  return (
    <span className={`inline-flex flex-col items-center align-middle leading-none ${className}`}>
      <span>{n}</span>
      <span className="my-0.5 h-[3px] w-full min-w-6 rounded bg-current" />
      <span>{d}</span>
    </span>
  );
}

// ======================= Pizza Fractions =======================

export function PizzaFractions({ s, onFinish }: { s: GameSession; onFinish: (m: PizzaMove[]) => void }) {
  const orders = useMemo(() => pizzaOrders(s.seed, s.level), [s]);
  const { moves, end, left, now, done } = useRound<PizzaMove>(PIZZA_SECONDS, onFinish, 650);
  const [i, setI] = useState(0);
  const [on, setOn] = useState<Set<number>>(new Set());
  const [served, setServed] = useState(0);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);
  const o = orders[i]!;

  const serve = () => {
    if (done.current) return;
    const ok = on.size * o.den === o.num * o.slices;
    play(ok ? 'right' : 'wrong');
    moves.current.push({ i, served: on.size, t: now() });
    setFlash(ok ? 'ok' : 'bad');
    if (ok) setServed((x) => x + 1);
    setTimeout(() => {
      setFlash(null);
      setOn(new Set());
      if (i + 1 >= orders.length) end();
      else setI(i + 1);
    }, 700);
  };

  const R = 120;
  const wedge = (k: number) => {
    const a0 = (k / o.slices) * 2 * Math.PI - Math.PI / 2;
    const a1 = ((k + 1) / o.slices) * 2 * Math.PI - Math.PI / 2;
    const p = (a: number) => `${R + R * Math.cos(a)},${R + R * Math.sin(a)}`;
    return `M${R},${R} L${p(a0)} A${R},${R} 0 ${o.slices === 1 ? 1 : 0} 1 ${p(a1)} Z`;
  };
  const mid = (k: number, f = 0.6) => {
    const a = ((k + 0.5) / o.slices) * 2 * Math.PI - Math.PI / 2;
    return { x: R + R * f * Math.cos(a), y: R + R * f * Math.sin(a) };
  };

  return (
    <div>
      <TimerBar left={left} total={PIZZA_SECONDS}>
        <span className="rounded-full border-2 border-ink bg-sun px-3 py-1 font-bold">🍕 {served}</span>
      </TimerBar>
      <div className="mt-4 grid items-center gap-5 md:grid-cols-[1fr_300px]">
        <div className="rounded-[28px] border-2 border-ink bg-white p-5 shadow-[0_5px_0_0_#142050]">
          <div className="flex items-center gap-3">
            <span className="animate-float text-6xl">{o.customer}</span>
            <div className="relative flex-1 rounded-2xl border-2 border-ink bg-sun-soft p-3 font-bold">
              Order {i + 1}: I want <Frac n={o.num} d={o.den} className="mx-1 text-2xl text-orange" /> of a pizza, with {o.topping} please!
            </div>
          </div>
          <p className="mt-4 text-sm text-muted">
            This pizza is cut into <b>{o.slices}</b> equal slices. Tap slices to add {o.topping}, then serve.
            {o.den !== o.slices ? ' Tip: think how many slices make one piece the customer asked for.' : ''}
          </p>
          <div className="mt-4 flex items-center gap-3">
            <div className="font-display text-4xl font-extrabold tabular-nums">
              <Frac n={on.size} d={o.slices} />
            </div>
            <Button tone="leaf" size="lg" className="flex-1" disabled={!!flash} onClick={serve}>
              Serve 🛎️
            </Button>
          </div>
        </div>
        <div className={`mx-auto ${flash === 'bad' ? 'animate-shake' : ''}`}>
          <svg viewBox={`-6 -6 ${R * 2 + 12} ${R * 2 + 12}`} className="h-72 w-72 drop-shadow-[0_5px_0_#142050]">
            <circle cx={R} cy={R} r={R + 5} fill="#E8A35C" stroke="#142050" strokeWidth="3" />
            {Array.from({ length: o.slices }, (_, k) => (
              <g key={k} onClick={() => !flash && setOn((prev) => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n; })} className="cursor-pointer">
                <path d={wedge(k)} fill={on.has(k) ? '#FF7A1A' : '#FFD98A'} stroke="#C47A2C" strokeWidth="3" />
                {on.has(k) ? (
                  <text x={mid(k).x} y={mid(k).y} fontSize={o.slices > 8 ? 18 : 26} textAnchor="middle" dominantBaseline="central">
                    {o.topping}
                  </text>
                ) : null}
              </g>
            ))}
          </svg>
          {flash ? <div className="animate-pop mt-2 text-center font-display text-2xl font-bold">{flash === 'ok' ? '😋 Order served!' : '🤔 Not quite'}</div> : null}
        </div>
      </div>
    </div>
  );
}

// ======================= Word Builder =======================

function speak(word: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(word);
  u.rate = 0.8;
  u.lang = 'en-GB';
  window.speechSynthesis.speak(u);
}

export function WordBuilder({ s, onFinish }: { s: GameSession; onFinish: (m: WordMove[]) => void }) {
  const rounds = useMemo(() => wordBuilderRounds(s.seed, s.level), [s]);
  const { moves, end, left, now, done } = useRound<WordMove>(WORD_BUILDER_SECONDS, onFinish, 300);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);
  const [score, setScore] = useState(0);
  const r = rounds[i]!;
  const built = picked.map((k) => r.tiles[k]).join('');

  useEffect(() => {
    speak(r.word);
  }, [r.word]);

  const check = (word: string) => {
    if (done.current) return;
    const ok = word === r.word;
    play(ok ? 'right' : 'wrong');
    moves.current.push({ i, built: word, t: Math.max(now(), (moves.current.at(-1)?.t ?? 0) + word.length * 220) });
    setFlash(ok ? 'ok' : 'bad');
    if (ok) {
      setScore((x) => x + r.word.length * 5);
      speak(`${r.word}! Well done`);
    }
    setTimeout(() => {
      setFlash(null);
      setPicked([]);
      if (i + 1 >= rounds.length) end();
      else setI(i + 1);
    }, ok ? 900 : 1300);
  };

  const pick = (k: number) => {
    if (flash || picked.includes(k)) return;
    const next = [...picked, k];
    setPicked(next);
    if (next.length === r.word.length) check(next.map((x) => r.tiles[x]).join(''));
  };

  return (
    <div>
      <TimerBar left={left} total={WORD_BUILDER_SECONDS}>
        <span className="rounded-full border-2 border-ink bg-sun px-3 py-1 font-bold">⭐ {score}</span>
      </TimerBar>
      <div className={`mt-4 rounded-[28px] border-2 border-ink p-6 text-center shadow-[0_5px_0_0_#142050] ${flash === 'ok' ? 'bg-leaf-soft' : flash === 'bad' ? 'animate-shake bg-tomato-soft' : 'bg-white'}`}>
        <div className="flex items-center justify-center gap-4">
          <div className="grid h-36 w-36 place-items-center rounded-3xl border-2 border-ink bg-sun-soft text-8xl">{r.emoji}</div>
          <button onClick={() => speak(r.word)} className="btn-pop grid h-16 w-16 place-items-center rounded-full border-2 border-ink bg-plum text-3xl text-white" aria-label="Hear the word again">
            🔊
          </button>
        </div>
        <p className="mt-3 text-sm font-bold text-muted">Hear it, see it, spell it!</p>
        <div className="mt-4 flex justify-center gap-2">
          {[...r.word].map((_, k) => {
            const ch = built[k];
            return (
              <button
                key={k}
                onClick={() => !flash && setPicked(picked.slice(0, k))}
                className={`grid h-14 w-12 place-items-center rounded-xl border-2 font-display text-3xl font-bold uppercase ${ch ? (flash === 'ok' ? 'border-ink bg-teal text-white' : 'border-ink bg-sun') : 'border-dashed border-ink/30 bg-paper'}`}
              >
                {ch ?? ''}
              </button>
            );
          })}
        </div>
        {flash === 'bad' ? (
          <div className="mt-3 font-bold">
            It is spelled <span className="font-display text-2xl tracking-widest uppercase text-orange">{r.word}</span>
          </div>
        ) : null}
      </div>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {r.tiles.map((ch, k) => (
          <button
            key={k}
            onClick={() => pick(k)}
            disabled={picked.includes(k)}
            className="btn-pop h-16 w-14 rounded-2xl border-2 border-ink bg-white font-display text-3xl font-bold uppercase disabled:opacity-20"
          >
            {ch}
          </button>
        ))}
      </div>
      <div className="mt-4 text-center">
        <button className="text-sm font-bold text-muted underline" onClick={() => !flash && check(built)}>
          Skip this word
        </button>
      </div>
    </div>
  );
}

// ======================= Code the Robot =======================

const ARROW = ['➡️', '⬇️', '⬅️', '⬆️'];

export function RobotCoder({ s, onFinish }: { s: GameSession; onFinish: (m: RobotMove[]) => void }) {
  const puzzles = useMemo(() => robotPuzzles(s.seed, s.level), [s]);
  const { moves, end, left, now, done } = useRound<RobotMove>(ROBOT_SECONDS, onFinish, 1000);
  const [i, setI] = useState(0);
  const [program, setProgram] = useState<RobotBlock[]>([]);
  const [step, setStep] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [solved, setSolved] = useState(0);
  const [stars, setStars] = useState(0);
  const p = puzzles[i]!;
  const run = useMemo(() => runRobot(p, program), [p, program]);
  const pos = step === null ? { r: p.start[0], c: p.start[1], dir: p.dir } : run.trail[Math.min(step, run.trail.length - 1)]!;
  const visited = new Set(step === null ? [] : run.trail.slice(0, step + 1).map((x) => `${x.r},${x.c}`));

  const add = (b: RobotBlock) => {
    if (step !== null) return;
    setMessage(null);
    const last = program.at(-1);
    // "Move forward" blocks merge, like snapping two together: forward 1 + forward 1 = forward 2.
    if (b.op === 'forward' && last?.op === 'forward' && last.n < ROBOT_GRID) setProgram([...program.slice(0, -1), { op: 'forward', n: last.n + 1 }]);
    else if (program.length < 20) setProgram([...program, b]);
  };

  const next = () => {
    setProgram([]);
    setStep(null);
    setMessage(null);
    if (i + 1 >= puzzles.length) end();
    else setI(i + 1);
  };

  const go = () => {
    if (done.current || step !== null || !program.length) return;
    moves.current.push({ i, program, t: now() });
    let k = 0;
    setStep(0);
    const timer = setInterval(() => {
      k++;
      if (k >= run.trail.length) {
        clearInterval(timer);
        if (run.outcome === 'goal') {
          const gold = program.length <= p.par;
          setSolved((x) => x + 1);
          if (gold) setStars((x) => x + 1);
          setMessage(gold ? `🔋 Charged! ⭐ Gold star: ${program.length} blocks, as short as it gets.` : `🔋 Charged! Can you do it in ${p.par} blocks next time?`);
          setTimeout(next, 1600);
        } else {
          setMessage(run.outcome === 'crash' ? '💥 Bump! Fix your program and run it again.' : '🤔 The robot stopped before the battery. Add more blocks.');
          setTimeout(() => setStep(null), 900);
        }
        return;
      }
      setStep(k);
    }, 320);
  };

  return (
    <div>
      <TimerBar left={left} total={ROBOT_SECONDS}>
        <span className="rounded-full border-2 border-ink bg-sun px-3 py-1 font-bold">
          🔋 {solved} · ⭐ {stars}
        </span>
      </TimerBar>
      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr]">
        <div className="rounded-[24px] border-2 border-ink bg-white p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="font-display text-lg font-bold">
              Puzzle {i + 1} of {puzzles.length}
            </div>
            <span className="text-xs font-bold text-muted">Gold star: {p.par} block{p.par === 1 ? "" : "s"}</span>
          </div>
          <div className="text-xs font-bold tracking-wider text-muted uppercase">Blocks</div>
          <div className="mt-1 grid grid-cols-3 gap-2">
            <button className="btn-pop rounded-xl border-2 border-ink bg-plum px-2 py-2 text-sm font-bold text-white" onClick={() => add({ op: 'forward', n: 1 })}>
              ⬆ Move forward
            </button>
            <button className="btn-pop rounded-xl border-2 border-ink bg-teal px-2 py-2 text-sm font-bold text-white" onClick={() => add({ op: 'left' })}>
              ↺ Turn left
            </button>
            <button className="btn-pop rounded-xl border-2 border-ink bg-teal px-2 py-2 text-sm font-bold text-white" onClick={() => add({ op: 'right' })}>
              ↻ Turn right
            </button>
          </div>
          <div className="mt-4 text-xs font-bold tracking-wider text-muted uppercase">My program</div>
          <div className="mt-1 min-h-40 rounded-2xl border-2 border-dashed border-ink/20 bg-paper p-2">
            <div className="rounded-lg bg-orange px-3 py-1.5 text-sm font-bold text-white">▶ When Run is pressed</div>
            {program.map((b, k) => (
              <div
                key={k}
                className={`mt-1 ml-3 flex items-center justify-between rounded-lg px-3 py-1.5 text-sm font-bold text-white ${b.op === 'forward' ? 'bg-plum' : 'bg-teal'}`}
              >
                <span>{b.op === 'forward' ? `⬆ Move forward ${b.n}` : b.op === 'left' ? '↺ Turn left' : '↻ Turn right'}</span>
                <span className="flex items-center gap-1">
                  {b.op === 'forward' ? (
                    <>
                      <button className="h-6 w-6 rounded bg-white/25" onClick={() => step === null && setProgram(program.map((x, j) => (j === k && x.op === 'forward' ? { op: 'forward', n: Math.max(1, x.n - 1) } : x)))}>
                        −
                      </button>
                      <button className="h-6 w-6 rounded bg-white/25" onClick={() => step === null && setProgram(program.map((x, j) => (j === k && x.op === 'forward' ? { op: 'forward', n: Math.min(ROBOT_GRID, x.n + 1) } : x)))}>
                        +
                      </button>
                    </>
                  ) : null}
                  <button className="h-6 w-6 rounded bg-white/25" aria-label="Remove block" onClick={() => step === null && setProgram(program.filter((_, j) => j !== k))}>
                    ✕
                  </button>
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <Button tone="leaf" className="flex-1" disabled={!program.length || step !== null} onClick={go}>
              ▶ Run
            </Button>
            <Button tone="white" disabled={step !== null} onClick={() => setProgram([])}>
              Clear
            </Button>
          </div>
          {message ? <div className="animate-pop mt-3 rounded-xl bg-sun-soft p-2 text-sm font-bold">{message}</div> : null}
          <button
            className="mt-3 text-xs font-bold text-muted underline"
            disabled={step !== null}
            onClick={() => {
              // Record the skip as an empty try, so the server sees the puzzles in order.
              moves.current.push({ i, program: [], t: now() });
              next();
            }}
          >
            Skip this puzzle
          </button>
        </div>
        <div className="rounded-[24px] border-2 border-ink bg-sky-soft p-3">
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${ROBOT_GRID}, minmax(0, 1fr))` }}>
            {Array.from({ length: ROBOT_GRID * ROBOT_GRID }, (_, n) => {
              const r = Math.floor(n / ROBOT_GRID);
              const c = n % ROBOT_GRID;
              const here = pos.r === r && pos.c === c;
              const rock = p.rocks.some(([a, b]) => a === r && b === c);
              const goal = p.goal[0] === r && p.goal[1] === c;
              return (
                <div key={n} className={`relative grid aspect-square place-items-center rounded-lg text-2xl md:text-3xl ${visited.has(`${r},${c}`) ? 'bg-sun-soft' : 'bg-white/80'}`}>
                  {rock ? '🪨' : goal && !here ? '🔋' : ''}
                  {here ? (
                    <span className="relative">
                      🤖<span className="absolute -right-3 -bottom-2 text-sm">{ARROW[pos.dir]}</span>
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-center text-xs text-muted">The arrow shows which way the robot faces.</p>
        </div>
      </div>
    </div>
  );
}

// ======================= Memory Match =======================

export function MemoryMatch({ s, onFinish }: { s: GameSession; onFinish: (m: MemoryMove[]) => void }) {
  const deck = useMemo(() => memoryDeck(s.seed, s.level), [s]);
  const { moves, end, left, now, done } = useRound<MemoryMove>(MEMORY_SECONDS, onFinish, 450);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  const flip = (k: number) => {
    if (busy || done.current || matched.has(k) || open.includes(k)) return;
    const next = [...open, k];
    setOpen(next);
    if (next.length < 2) return;
    const [a, b] = next as [number, number];
    moves.current.push({ a, b, t: now() });
    setBusy(true);
    const hit = deck.cards[a]!.pair === deck.cards[b]!.pair;
    setTimeout(
      () => {
        if (hit) {
          const m = new Set(matched).add(a).add(b);
          setMatched(m);
          if (m.size === deck.cards.length) setTimeout(end, 500);
        }
        setOpen([]);
        setBusy(false);
      },
      hit ? 350 : 900,
    );
  };

  const cols = deck.cards.length > 16 ? 5 : 4;
  return (
    <div>
      <TimerBar left={left} total={MEMORY_SECONDS}>
        <span className="rounded-full border-2 border-ink bg-sun px-3 py-1 font-bold">🃏 {matched.size / 2}</span>
      </TimerBar>
      <p className="mt-3 text-center font-bold">
        Topic: {MEMORY_TOPICS[deck.topic]}. Flip two cards that belong together.
      </p>
      <div className="mx-auto mt-3 grid max-w-2xl gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {deck.cards.map((card, k) => {
          const up = open.includes(k) || matched.has(k);
          return (
            <button
              key={k}
              onClick={() => flip(k)}
              className={`btn-pop grid aspect-[4/3] place-items-center rounded-2xl border-2 border-ink p-1 text-center font-display font-bold transition ${
                matched.has(k) ? 'bg-leaf-soft opacity-70' : up ? 'bg-white' : 'bg-gradient-to-br from-orange to-sun'
              } ${card.face.length <= 2 ? 'text-4xl' : 'text-base md:text-lg'}`}
            >
              {up ? card.face : <span className="text-3xl text-white">?</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
