'use client';

/**
 * Lesson Blast: a quick-fire game made from the lesson the child just did.
 * Every right answer flies the rocket higher; three lives; a timer per
 * question; streaks give bonus points. Practice only: it gives stars, not XP.
 */
import { lessonGameQuestions, lessonGameStars, type Lesson } from '@funpath/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from './ui';
import { play } from '@/lib/fun';
import { SpeakButton } from './fun';

const SECONDS = 15;
const LIVES = 3;
const BUBBLES = ['bg-sky-soft', 'bg-sun-soft', 'bg-leaf-soft', 'bg-tomato-soft'];

export function LessonGame({ lesson, round, onFinish }: { lesson: Lesson; round: number; onFinish: (r: { correct: number; total: number; stars: number }) => void }) {
  const questions = useMemo(() => lessonGameQuestions(lesson, `${lesson.id}:${round}`), [lesson, round]);
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready');
  const [i, setI] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [left, setLeft] = useState(SECONDS);
  const [float, setFloat] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const q = questions[i];

  const end = (c = correct) => {
    setPhase('over');
    onFinish({ correct: c, total: questions.length, stars: lessonGameStars(c, questions.length) });
  };

  const next = (livesNow: number, c: number) => {
    setPicked(null);
    setFloat(null);
    if (livesNow <= 0 || i + 1 >= questions.length) return end(c);
    setI(i + 1);
    setLeft(SECONDS);
  };

  const answer = (opt: string | null) => {
    if (picked !== null || !q) return;
    const ok = opt === q.answer;
    play(ok ? 'right' : 'wrong');
    setPicked(opt ?? '⏰');
    let livesNow = lives;
    let c = correct;
    if (ok) {
      const bonus = Math.min(streak, 4) * 5;
      const points = 10 + bonus + Math.ceil(left / 3);
      setScore((s) => s + points);
      setStreak((s) => s + 1);
      c = correct + 1;
      setCorrect(c);
      setFloat(`+${points}${streak >= 1 ? ` 🔥×${streak + 1}` : ''}`);
    } else {
      setStreak(0);
      livesNow = lives - 1;
      setLives(livesNow);
      setFloat(opt === null ? '⏰ Time!' : '💔');
    }
    setTimeout(() => next(livesNow, c), ok ? 700 : 1500);
  };

  // The countdown for the current question.
  useEffect(() => {
    if (phase !== 'play' || picked !== null) return;
    timer.current = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [phase, picked, i]);
  useEffect(() => {
    if (phase === 'play' && left <= 0 && picked === null) answer(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  if (!questions.length) return null;

  if (phase === 'ready')
    return (
      <div className="animate-pop rounded-[28px] border-2 border-ink bg-ink p-6 text-center text-white" data-testid="lesson-game">
        <div className="animate-float text-7xl">🚀</div>
        <h2 className="mt-3 text-3xl font-extrabold">Lesson Blast!</h2>
        <p className="mx-auto mt-2 max-w-md text-white/80">
          {questions.length} quick questions about <b>{lesson.title}</b>. Every right answer flies your rocket higher. You have 3 lives ❤️❤️❤️ and {SECONDS} seconds for
          each.
        </p>
        <Button className="mt-5" size="lg" tone="sun" onClick={() => setPhase('play')}>
          Blast off! 🚀
        </Button>
      </div>
    );

  if (phase === 'over') {
    const stars = lessonGameStars(correct, questions.length);
    return (
      <div className="animate-pop rounded-[28px] border-2 border-ink bg-ink p-6 text-center text-white" data-testid="lesson-game-over">
        <div className="text-5xl tracking-widest">{'⭐'.repeat(stars)}{'☆'.repeat(3 - stars)}</div>
        <h2 className="mt-2 text-3xl font-extrabold">{lives > 0 ? (stars === 3 ? 'Superstar! 🌟' : 'Great flying!') : 'Out of lives!'}</h2>
        <p className="mt-1 text-white/80">
          {correct} of {questions.length} right · {score} points
        </p>
      </div>
    );
  }

  const height = (correct / questions.length) * 100;
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_88px]" data-testid="lesson-game">
      <div className="rounded-[28px] border-2 border-ink bg-white p-5 shadow-[0_4px_0_0_#142050]">
        <div className="flex items-center justify-between text-sm font-bold">
          <span aria-label={`${lives} lives`}>{'❤️'.repeat(lives)}{'🤍'.repeat(LIVES - lives)}</span>
          <span>
            Question {i + 1}/{questions.length}
          </span>
          <span className="rounded-full bg-sun px-3 py-0.5 tabular-nums">⭐ {score}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/10">
          <div className={`h-full transition-all duration-1000 ease-linear ${left <= 5 ? 'bg-tomato' : 'bg-leaf'}`} style={{ width: `${(left / SECONDS) * 100}%` }} />
        </div>
        <div key={i} className="animate-pop mt-5 min-h-16 text-center font-display text-2xl font-bold md:text-3xl">
          {q!.prompt}
          <SpeakButton text={`${q!.prompt} ... ${q!.options.join('? ... ')}?`} className="mx-auto mt-2" />
        </div>
        <div className="relative mt-5 grid gap-3 sm:grid-cols-2">
          {q!.options.map((o, k) => {
            const isAnswer = picked !== null && o === q!.answer;
            const wrongPick = picked === o && o !== q!.answer;
            return (
              <button
                key={`${i}-${o}`}
                disabled={picked !== null}
                onClick={() => answer(o)}
                style={{ animationDelay: `${k * 70}ms` }}
                className={`animate-pop btn-pop min-h-16 rounded-3xl border-2 border-ink px-4 py-3 text-lg font-extrabold transition ${
                  isAnswer ? 'bg-leaf text-white' : wrongPick ? 'animate-shake bg-tomato text-white' : `${BUBBLES[k % 4]} hover:-translate-y-0.5`
                }`}
              >
                {o}
              </button>
            );
          })}
          {float ? (
            <div className="animate-pop pointer-events-none absolute inset-x-0 -top-10 text-center font-display text-3xl font-extrabold text-plum">{float}</div>
          ) : null}
        </div>
        {streak >= 2 ? <div className="mt-3 text-center text-sm font-bold text-tomato">🔥 {streak} in a row!</div> : null}
      </div>
      {/* The rocket track */}
      <div className="relative hidden h-full min-h-72 overflow-hidden rounded-[28px] border-2 border-ink bg-gradient-to-t from-sky-soft via-plum-soft to-ink md:block" aria-hidden>
        <div className="absolute top-3 left-1/2 -translate-x-1/2 text-2xl">🌙</div>
        <div className="absolute left-1/2 -translate-x-1/2 text-4xl transition-all duration-700" style={{ bottom: `calc(${height * 0.8}% + 8px)` }}>
          🚀
        </div>
      </div>
      {/* On phones the rocket flies along a bar instead. */}
      <div className="relative h-10 overflow-hidden rounded-full border-2 border-ink bg-gradient-to-r from-sky-soft to-plum-soft md:hidden" aria-hidden>
        <div className="absolute top-1/2 -translate-y-1/2 text-2xl transition-all duration-700" style={{ left: `calc(${height * 0.88}% )` }}>
          🚀
        </div>
        <div className="absolute top-1/2 right-2 -translate-y-1/2 text-xl">🌙</div>
      </div>
    </div>
  );
}
