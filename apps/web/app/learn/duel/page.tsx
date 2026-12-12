'use client';

/**
 * Duel: two players, one phone. Put it flat between you; each player has
 * their own half (the top half faces the other way). First to tap the right
 * answer wins the point; a wrong tap freezes you for two seconds.
 * Just for fun: no XP, so it needs no internet and nobody can lose any.
 */
import { lessonGameQuestions, lessonPath, type GameQuestion } from '@funpath/shared';
import { createRng, shuffle } from '@funpath/sim';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LearnerShell } from '@/components/shell';
import { Button, inputCls } from '@/components/ui';
import { play } from '@/lib/fun';
import { useLearner } from '@/lib/learner';

const TO_WIN = 7;
/** A wrong tap freezes you this long; nobody answering moves on after QUESTION_MS. */
const FREEZE_MS = 2000;
const QUESTION_MS = 12000;
type Topic = 'lessons' | 'maths';

export default function DuelPage() {
  return (
    <LearnerShell>
      <Duel />
    </LearnerShell>
  );
}

/** Quick sums that suit the class: adding for the youngest, times tables later. */
function mathsQuestions(level: string | undefined, seed: string): GameQuestion[] {
  const rng = createRng(`duel:${seed}`);
  const n = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const young = ['KG1', 'KG2', 'P1', 'P2'].includes(level ?? '');
  const middle = ['P3', 'P4'].includes(level ?? '');
  const out: GameQuestion[] = [];
  for (let i = 0; i < 40; i++) {
    let prompt: string;
    let answer: number;
    const kind = young ? n(0, 1) : middle ? n(0, 2) : n(1, 3);
    if (kind === 0) {
      const a = n(1, young ? 6 : 30);
      const b = n(1, young ? 4 : 30);
      prompt = `${a} + ${b}`;
      answer = a + b;
    } else if (kind === 1) {
      const a = n(young ? 3 : 10, young ? 10 : 60);
      const b = n(1, Math.min(a, young ? 3 : 30));
      prompt = `${a} − ${b}`;
      answer = a - b;
    } else if (kind === 2) {
      const a = n(2, middle ? 5 : 12);
      const b = n(2, 10);
      prompt = `${a} × ${b}`;
      answer = a * b;
    } else {
      const b = n(2, 9);
      const answerQ = n(2, 12);
      prompt = `${b * answerQ} ÷ ${b}`;
      answer = answerQ;
    }
    const wrong = new Set<number>();
    for (const d of shuffle([1, -1, 2, -2, 10, -10, 3], rng)) {
      if (answer + d >= 0) wrong.add(answer + d);
      if (wrong.size === 3) break;
    }
    out.push({ prompt: `${prompt} = ?`, answer: String(answer), options: shuffle([String(answer), ...[...wrong].map(String)], rng) });
  }
  return out;
}

function Duel() {
  const me = useLearner();
  const [names, setNames] = useState(['', '']);
  const [topic, setTopic] = useState<Topic>('maths');
  const [game, setGame] = useState<number | null>(null);
  if (!me) return null;
  const hasLessons = !!me.level && lessonPath(me.level).main.length > 0;

  if (game !== null)
    return <Match key={game} names={[names[0] || 'Player 1', names[1] || 'Player 2']} topic={topic} level={me.level} seed={`${me.uid}:${game}`} onAgain={() => setGame(game + 1)} onExit={() => setGame(null)} />;

  return (
    <div className="mx-auto max-w-xl text-center" data-testid="duel-setup">
      <div className="text-6xl">🤜🏾⚡🤛🏽</div>
      <h1 className="mt-2 text-4xl font-extrabold">Duel</h1>
      <p className="mt-1 text-lg">Two players, one phone. Lay it flat between you. First to {TO_WIN} points wins!</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {[0, 1].map((k) => (
          <label key={k} className="text-left font-bold">
            {k === 0 ? '🔵 Player 1 (bottom)' : '🟠 Player 2 (top)'}
            <input className={`${inputCls} mt-1`} maxLength={14} placeholder={`Player ${k + 1}`} value={names[k]} onChange={(e) => setNames(k === 0 ? [e.target.value, names[1]!] : [names[0]!, e.target.value])} />
          </label>
        ))}
      </div>
      <div className="mt-5 flex justify-center gap-2">
        {(
          [
            ['maths', '🔢 Quick maths'],
            ['lessons', '📚 My lessons'],
          ] as const
        ).map(([t, label]) => (
          <button
            key={t}
            disabled={t === 'lessons' && !hasLessons}
            onClick={() => setTopic(t)}
            className={`rounded-2xl border-2 px-4 py-2 font-bold ${topic === t ? 'border-ink bg-sun' : 'border-ink/20 bg-white'} disabled:opacity-40`}
          >
            {label}
          </button>
        ))}
      </div>
      <Button size="lg" className="mt-6" onClick={() => (play('pop'), setGame(0))} data-testid="duel-start">
        Start the duel! ⚡
      </Button>
      <p className="mt-4 text-sm text-muted">Just for fun: no XP, and it works without internet.</p>
    </div>
  );
}

function Match({ names, topic, level, seed, onAgain, onExit }: { names: [string, string]; topic: Topic; level?: string; seed: string; onAgain: () => void; onExit: () => void }) {
  const questions = useMemo(() => {
    if (topic === 'maths') return mathsQuestions(level, seed);
    const rng = createRng(`duel-lessons:${seed}`);
    const ls = level ? [...lessonPath(level).main, ...lessonPath(level).extra] : [];
    const qs = shuffle(
      ls.flatMap((l) => lessonGameQuestions(l, `duel:${seed}`)),
      rng,
    );
    return qs.length ? qs : mathsQuestions(level, seed);
  }, [topic, level, seed]);
  const [i, setI] = useState(0);
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const [frozen, setFrozen] = useState<[boolean, boolean]>([false, false]);
  const current = useRef(0);
  current.current = i;
  const [winner, setWinner] = useState<0 | 1 | null>(null);
  const [reveal, setReveal] = useState(false);
  const q = questions[i % questions.length]!;
  const champion = score[0] >= TO_WIN ? 0 : score[1] >= TO_WIN ? 1 : null;

  const next = () => {
    setI((n) => n + 1);
    setFrozen([false, false]);
    setWinner(null);
    setReveal(false);
  };

  // Nobody got it: show the answer and move on.
  useEffect(() => {
    if (winner !== null || reveal || champion !== null) return;
    const t = setTimeout(() => {
      setReveal(true);
      setTimeout(next, 1600);
    }, QUESTION_MS);
    return () => clearTimeout(t);
  }, [i, winner, reveal, champion]);

  const tap = (p: 0 | 1, o: string) => {
    if (winner !== null || reveal || frozen[p] || champion !== null) return;
    if (o === q.answer) {
      play('right');
      setWinner(p);
      const s: [number, number] = [...score];
      s[p]++;
      setScore(s);
      if (s[p] >= TO_WIN) setTimeout(() => play('win'), 300);
      else setTimeout(next, 1100);
    } else {
      play('wrong');
      setFrozen((f) => (p === 0 ? [true, f[1]] : [f[0], true]));
      const question = i;
      setTimeout(() => {
        // Thaw, unless the game has already moved to another question (which thaws everyone).
        if (current.current === question) setFrozen((f) => (p === 0 ? [false, f[1]] : [f[0], false]));
      }, FREEZE_MS);
    }
  };

  const half = (p: 0 | 1) => {
    const mine = p === 0 ? 'bg-sky' : 'bg-tomato';
    return (
      <div className={`flex flex-1 flex-col justify-center gap-3 p-4 ${p === 1 ? 'duel-flip' : ''} ${frozen[p] ? 'opacity-50' : ''}`} data-testid={`duel-half-${p}`}>
        <div className="flex items-center justify-between font-display font-bold">
          <span className={`rounded-full px-3 py-1 text-white ${mine}`}>{names[p]}</span>
          <span className="text-2xl tabular-nums">
            {'⭐'.repeat(score[p])}
            <span className="opacity-20">{'☆'.repeat(Math.max(0, TO_WIN - score[p]))}</span>
          </span>
        </div>
        <div className="text-center font-display text-3xl font-extrabold md:text-4xl">{q.prompt}</div>
        <div className="grid grid-cols-2 gap-2">
          {q.options.map((o) => {
            const show = (winner !== null || reveal) && o === q.answer;
            return (
              <button
                key={o}
                onClick={() => tap(p, o)}
                className={`min-h-16 rounded-2xl border-2 border-ink px-2 py-3 text-lg font-bold active:scale-95 ${show ? 'bg-leaf text-white' : 'bg-white'}`}
              >
                {o}
              </button>
            );
          })}
        </div>
        <div className="h-6 text-center font-bold">
          {winner === p ? '🎉 Point!' : winner !== null ? 'Too slow!' : frozen[p] ? '❄️ Frozen for 2 seconds!' : ''}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[55] flex flex-col bg-paper" data-testid="duel">
      {half(1)}
      <div className="relative flex items-center justify-center gap-3 border-y-4 border-ink bg-sun py-2">
        <button onClick={onExit} className="absolute left-3 rounded-full border-2 border-ink bg-white px-3 py-1 text-sm font-bold">
          ✕ Exit
        </button>
        <span className="font-display text-xl font-extrabold tabular-nums">
          {score[1]} : {score[0]}
        </span>
      </div>
      {half(0)}
      {champion !== null ? (
        <div className="animate-pop absolute inset-0 z-10 grid place-items-center bg-ink/70 p-6">
          <div className={`w-full max-w-sm rounded-[32px] border-2 border-ink bg-white p-6 text-center ${champion === 1 ? 'duel-flip' : ''}`} data-testid="duel-winner">
            <div className="text-6xl">🏆</div>
            <div className="mt-2 font-display text-3xl font-extrabold">{names[champion]} wins!</div>
            <div className="mt-1 text-muted">
              {score[champion]} to {score[champion === 0 ? 1 : 0]} · great game, both of you!
            </div>
            <div className="mt-4 flex justify-center gap-2">
              <Button onClick={onAgain}>Play again</Button>
              <Button tone="white" onClick={onExit}>
                Done
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

