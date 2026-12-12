'use client';

import {
  DRUM_SECONDS,
  GAME_SECONDS,
  ODD_SECONDS,
  PATTERN_SECONDS,
  SUDOKU_SECONDS,
  GAMES,
  MEMORY_SECONDS,
  PIZZA_SECONDS,
  ROBOT_SECONDS,
  WORD_BUILDER_SECONDS,
  mathRaceProblems,
  typingWords,
  wordHunterGrid,
  type HuntMove,
  type MathMove,
  type TypingMove,
} from '@funpath/shared';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DrumEcho, MiniSudoku, OddOneOut, PatternPower } from '@/components/games-brain';
import { MemoryMatch, PizzaFractions, RobotCoder, WordBuilder } from '@/components/games-more';
import { LearnerShell } from '@/components/shell';
import { Button, Confetti, ErrorNote, LinkButton } from '@/components/ui';
import { useLearner } from '@/lib/learner';
import { useParam, useSession } from '@/lib/session';
import { play } from '@/lib/fun';

const SECONDS: Record<string, number> = {
  'word-hunter': GAME_SECONDS * 2,
  'pizza-fractions': PIZZA_SECONDS,
  'word-builder': WORD_BUILDER_SECONDS,
  'robot-coder': ROBOT_SECONDS,
  'memory-match': MEMORY_SECONDS,
  'pattern-power': PATTERN_SECONDS,
  'drum-echo': DRUM_SECONDS,
  'odd-one-out': ODD_SECONDS,
  'mini-sudoku': SUDOKU_SECONDS,
};

function levelForClass(cls: string | undefined): number {
  if (!cls) return 2;
  if (/^KG|^P[12]$/.test(cls)) return 1;
  if (/^P3$/.test(cls)) return 2;
  if (/^P[4-6]$/.test(cls)) return 3;
  if (/^JHS/.test(cls)) return 4;
  return 5;
}

type Session = { sessionId: string; seed: string; level: number };
type Result = { score: number; correct: number; answered: number; xp: number; newBadges: string[] };

export default function PlayPage() {
  return (
    <LearnerShell>
      <Play />
    </LearnerShell>
  );
}

function useCountdown(active: boolean, seconds: number, onEnd: () => void) {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (!active) return;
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
  }, [active, seconds]);
  return left;
}

function Play() {
  const id = useParam('id');
  const classId = useParam('class');
  const me = useLearner();
  const { backend } = useSession();
  const game = GAMES.find((g) => g.id === id);
  // Start at a level that suits the child's class; they can still pick any level.
  const [picked, setLevel] = useState<number | null>(null);
  const level = picked ?? levelForClass(me?.level);
  const [session, setSession] = useState<Session | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!game || !me) return null;

  const start = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setSession(await backend!.call('startGame', { orgId: me.orgId, gameId: game.id, level, classId: classId ?? undefined }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const finish = async (moves: unknown[]) => {
    if (!session) return;
    setBusy(true);
    try {
      const r = await backend!.call('submitGame', { orgId: me.orgId, gameId: game.id, sessionId: session.sessionId, level: session.level, moves });
      setResult(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSession(null);
      setBusy(false);
    }
  };

  if (session) {
    return (
      <div className="mx-auto max-w-3xl">
        {game.id === 'math-race' ? <MathRace s={session} onFinish={finish} /> : null}
        {game.id === 'typing-ninja' ? <TypingNinja s={session} onFinish={finish} /> : null}
        {game.id === 'word-hunter' ? <WordHunter s={session} onFinish={finish} /> : null}
        {game.id === 'pizza-fractions' ? <PizzaFractions s={session} onFinish={finish} /> : null}
        {game.id === 'word-builder' ? <WordBuilder s={session} onFinish={finish} /> : null}
        {game.id === 'robot-coder' ? <RobotCoder s={session} onFinish={finish} /> : null}
        {game.id === 'memory-match' ? <MemoryMatch s={session} onFinish={finish} /> : null}
        {game.id === 'pattern-power' ? <PatternPower s={session} onFinish={finish} /> : null}
        {game.id === 'drum-echo' ? <DrumEcho s={session} onFinish={finish} /> : null}
        {game.id === 'odd-one-out' ? <OddOneOut s={session} onFinish={finish} /> : null}
        {game.id === 'mini-sudoku' ? <MiniSudoku s={session} onFinish={finish} /> : null}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl pt-4 text-center">
      <Confetti show={!!result && result.score > 0} />
      <Link href="/learn/games/" className="text-sm font-bold text-muted underline">
        ← Game Zone
      </Link>
      <div className="animate-float mt-4 text-8xl">{game.emoji}</div>
      <h1 className="mt-3 text-4xl font-extrabold">{game.name}</h1>
      <p className="mt-1 text-muted">{game.blurb}</p>
      {result ? (
        <div className="animate-pop mt-6 rounded-[28px] border-2 border-ink bg-ink p-6 text-white">
          <div className="text-sm font-bold text-sun">SCORE CHECKED BY THE SERVER</div>
          <div className="font-display text-6xl font-extrabold">{result.score}</div>
          <div className="mt-1 text-white/80">
            {result.correct} correct · +{result.xp} XP
            {result.newBadges.length ? ` · New badge: ${result.newBadges.join(', ')} 🏅` : ''}
          </div>
          {(me.progress?.gameBest[game.id] ?? 0) <= result.score ? <div className="mt-2 font-bold text-sun">🏆 New personal best!</div> : null}
        </div>
      ) : null}
      <div className="mt-6">
        <div className="mb-2 text-sm font-bold">Choose your level</div>
        <div className="flex justify-center gap-2">
          {[1, 2, 3, 4, 5].map((l) => (
            <button key={l} onClick={() => setLevel(l)} className={`h-12 w-12 rounded-2xl border-2 font-display text-xl font-bold ${level === l ? 'border-ink bg-sun shadow-[0_3px_0_0_#142050]' : 'border-ink/20 bg-white'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <ErrorNote error={error} />
      <div className="mt-6 flex justify-center gap-3">
        <Button size="lg" busy={busy} onClick={start}>
          {result ? 'Play again ↻' : 'Start ▶'}
        </Button>
        {result ? (
          <LinkButton href="/learn/games/" size="lg" tone="white">
            Other games
          </LinkButton>
        ) : null}
      </div>
      <p className="mt-4 text-sm text-muted">⏱ {SECONDS[game.id] ?? GAME_SECONDS} seconds per round.</p>
    </div>
  );
}

function TimerBar({ left, total }: { left: number; total: number }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-4 flex-1 overflow-hidden rounded-full border-2 border-ink bg-white">
        <div className={`h-full transition-all duration-300 ${left < 10 ? 'bg-tomato' : 'bg-teal'}`} style={{ width: `${(left / total) * 100}%` }} />
      </div>
      <span className="w-14 text-right font-display text-2xl font-bold tabular-nums">{left}s</span>
    </div>
  );
}

// ---------------- Math Race ----------------
function MathRace({ s, onFinish }: { s: Session; onFinish: (m: MathMove[]) => void }) {
  const problems = useMemo(() => mathRaceProblems(s.seed, s.level), [s]);
  const t0 = useRef(Date.now());
  const moves = useRef<MathMove[]>([]);
  const [i, setI] = useState(0);
  const [input, setInput] = useState('');
  const [correct, setCorrect] = useState(0);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);
  const done = useRef(false);
  const end = () => {
    if (done.current) return;
    done.current = true;
    onFinish(moves.current);
  };
  const left = useCountdown(true, GAME_SECONDS, end);
  const p = problems[i]!;
  const target = 20;

  const answer = (value: string) => {
    if (!value || done.current) return;
    const t = Date.now() - t0.current;
    const last = moves.current.at(-1)?.t ?? 0;
    if (t - last < 400) return; // stay human-paced
    moves.current.push({ i, value: Number(value), t });
    const ok = Number(value) === p.answer;
    play(ok ? 'right' : 'wrong');
    if (ok) setCorrect((c) => c + 1);
    setFlash(ok ? 'ok' : 'bad');
    setTimeout(() => setFlash(null), 250);
    setInput('');
    if (i + 1 >= problems.length || (ok && correct + 1 >= target)) end();
    else setI(i + 1);
  };

  const press = (k: string) => {
    if (k === '⌫') setInput((v) => v.slice(0, -1));
    else if (k === '✓') answer(input);
    else setInput((v) => (v.length < 4 ? v + k : v));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('⌫');
      else if (e.key === 'Enter') press('✓');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const progress = Math.min(1, correct / target);
  return (
    <div>
      <TimerBar left={left} total={GAME_SECONDS} />
      <div className="relative mt-4 h-28 overflow-hidden rounded-3xl border-2 border-ink bg-[repeating-linear-gradient(90deg,#3b3f58_0_40px,#2e3249_40px_80px)]">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#FFC83D_0_24px,transparent_24px_48px)]" />
        <div className="absolute top-0 right-3 bottom-0 w-4 bg-[repeating-linear-gradient(0deg,#fff_0_10px,#142050_10px_20px)]" />
        <div className="absolute top-1/2 -translate-y-1/2 text-6xl transition-all duration-500" style={{ left: `calc(${progress * 85}% + 4px)`, transform: 'translateY(-50%) scaleX(-1)' }}>
          🏎️
        </div>
      </div>
      <div className={`mt-5 rounded-[28px] border-2 border-ink p-6 text-center shadow-[0_5px_0_0_#142050] transition ${flash === 'ok' ? 'bg-leaf-soft' : flash === 'bad' ? 'animate-shake bg-tomato-soft' : 'bg-white'}`}>
        <div className="font-display text-6xl font-extrabold tabular-nums">
          {p.a} {p.op} {p.b} = <span className="inline-block min-w-24 rounded-2xl border-2 border-dashed border-ink/30 px-2 text-orange">{input || '?'}</span>
        </div>
        <div className="mt-2 text-sm font-bold text-muted">
          {correct} / {target} to the finish line
        </div>
      </div>
      <div className="mx-auto mt-4 grid max-w-sm grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].map((k) => (
          <button
            key={k}
            onClick={() => press(k)}
            className={`btn-pop rounded-2xl border-2 border-ink py-4 font-display text-2xl font-bold ${k === '✓' ? 'bg-leaf text-white' : k === '⌫' ? 'bg-tomato-soft' : 'bg-white'}`}
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------- Typing Ninja ----------------
function TypingNinja({ s, onFinish }: { s: Session; onFinish: (m: TypingMove[]) => void }) {
  const words = useMemo(() => typingWords(s.seed, s.level), [s]);
  const t0 = useRef(Date.now());
  const moves = useRef<TypingMove[]>([]);
  const [i, setI] = useState(0);
  const [typed, setTyped] = useState('');
  const [score, setScore] = useState(0);
  const [slash, setSlash] = useState<string | null>(null);
  const done = useRef(false);
  const end = () => {
    if (done.current) return;
    done.current = true;
    onFinish(moves.current);
  };
  const left = useCountdown(true, GAME_SECONDS, end);
  const word = words[i]!;
  const fallMs = Math.max(2500, 7000 - s.level * 800);
  const [fallKey, setFallKey] = useState(0);

  const commit = (value: string) => {
    if (done.current) return;
    const t = Date.now() - t0.current;
    const last = moves.current.at(-1)?.t ?? 0;
    if (t - last < value.length * 45) return;
    moves.current.push({ i, typed: value, t });
    if (value === word) {
      setScore((x) => x + word.length * 2);
      setSlash(word);
      setTimeout(() => setSlash(null), 400);
    }
    setTyped('');
    setFallKey((k) => k + 1);
    if (i + 1 >= words.length) end();
    else setI(i + 1);
  };

  useEffect(() => {
    const t = setTimeout(() => commit(typed), fallMs);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallKey]);

  return (
    <div>
      <TimerBar left={left} total={GAME_SECONDS} />
      <div className="relative mt-4 h-80 overflow-hidden rounded-[28px] border-2 border-ink bg-gradient-to-b from-ink to-[#2a3a7a]">
        <div className="absolute top-3 left-4 font-display text-2xl font-bold text-sun">⭐ {score}</div>
        <div className="absolute right-4 bottom-2 text-5xl">🥷</div>
        {slash ? <div className="animate-pop absolute inset-0 grid place-items-center font-display text-5xl font-extrabold text-sun">⚔️ {slash}!</div> : null}
        <div key={fallKey} className="absolute left-1/2 -translate-x-1/2 rounded-2xl border-2 border-white bg-white/10 px-5 py-2 font-display text-4xl font-bold text-white" style={{ animation: `confetti-fall ${fallMs}ms linear forwards`, top: 0 }}>
          {[...word].map((ch, k) => (
            <span key={k} className={typed[k] === undefined ? '' : typed[k] === ch ? 'text-teal' : 'text-tomato'}>
              {ch}
            </span>
          ))}
        </div>
      </div>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          commit(typed);
        }}
      >
        <input
          autoFocus
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-2xl border-2 border-ink bg-white px-4 py-4 text-center font-display text-3xl outline-none"
          placeholder="type the word + Enter"
          value={typed}
          onChange={(e) => {
            const v = e.target.value.toLowerCase();
            setTyped(v);
            if (v === word) commit(v);
          }}
        />
      </form>
    </div>
  );
}

// ---------------- Word Hunter ----------------
function WordHunter({ s, onFinish }: { s: Session; onFinish: (m: HuntMove[]) => void }) {
  const grid = useMemo(() => wordHunterGrid(s.seed, s.level), [s]);
  const t0 = useRef(Date.now());
  const moves = useRef<HuntMove[]>([]);
  const [start, setStart] = useState<[number, number] | null>(null);
  const [found, setFound] = useState<{ word: string; cells: [number, number][] }[]>([]);
  const [miss, setMiss] = useState(false);
  const done = useRef(false);
  const end = () => {
    if (done.current) return;
    done.current = true;
    onFinish(moves.current);
  };
  const left = useCountdown(true, GAME_SECONDS * 2, end);
  const foundCells = new Set(found.flatMap((f) => f.cells.map(([r, c]) => `${r},${c}`)));

  const tap = (r: number, c: number) => {
    if (!start) return setStart([r, c]);
    const [r0, c0] = start;
    setStart(null);
    const dr = Math.sign(r - r0);
    const dc = Math.sign(c - c0);
    const len = Math.max(Math.abs(r - r0), Math.abs(c - c0)) + 1;
    if ((r - r0 !== 0 && c - c0 !== 0 && Math.abs(r - r0) !== Math.abs(c - c0)) || len < 2) return;
    const cells = Array.from({ length: len }, (_, k) => [r0 + dr * k, c0 + dc * k] as [number, number]);
    const word = cells.map(([a, b]) => grid.letters[a]![b]).join('');
    const rev = [...word].reverse().join('');
    const hit = grid.words.find((w) => (w === word || w === rev) && !found.some((f) => f.word === w));
    const t = Math.max(Date.now() - t0.current, (moves.current.at(-1)?.t ?? 0) + 600);
    moves.current.push({ cells, t });
    if (hit) {
      const next = [...found, { word: hit, cells }];
      setFound(next);
      if (next.length === grid.words.length) setTimeout(end, 600);
    } else {
      setMiss(true);
      setTimeout(() => setMiss(false), 400);
    }
  };

  return (
    <div>
      <TimerBar left={left} total={GAME_SECONDS * 2} />
      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_200px]">
        <div className={`grid gap-1 rounded-[24px] border-2 border-ink bg-white p-3 ${miss ? 'animate-shake' : ''}`} style={{ gridTemplateColumns: `repeat(${grid.size}, minmax(0, 1fr))` }}>
          {grid.letters.map((row, r) =>
            row.map((ch, c) => {
              const isStart = start?.[0] === r && start?.[1] === c;
              const isFound = foundCells.has(`${r},${c}`);
              return (
                <button
                  key={`${r}-${c}`}
                  onClick={() => tap(r, c)}
                  className={`aspect-square rounded-xl font-display text-xl font-bold transition md:text-2xl ${isStart ? 'scale-110 bg-orange text-white' : isFound ? 'bg-teal text-white' : 'bg-paper hover:bg-sun-soft'}`}
                >
                  {ch}
                </button>
              );
            }),
          )}
        </div>
        <div className="rounded-[24px] border-2 border-ink bg-sun-soft p-4">
          <div className="font-display text-lg font-bold">
            Find {grid.words.length} words ({found.length} found)
          </div>
          <ul className="mt-2 space-y-1">
            {grid.words.map((w) => (
              <li key={w} className={`font-bold tracking-widest ${found.some((f) => f.word === w) ? 'text-leaf line-through' : ''}`}>
                {w}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Tap the first letter, then the last letter of a word.</p>
          <Button size="sm" tone="white" className="mt-3 w-full" onClick={end}>
            I&apos;m done
          </Button>
        </div>
      </div>
    </div>
  );
}
