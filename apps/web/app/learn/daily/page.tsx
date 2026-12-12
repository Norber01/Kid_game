'use client';

/**
 * Today's challenge: five quick questions from the child's own class lessons,
 * then the prize wheel. One a day keeps the streak going. The server grades
 * the answers and decides the prize; the wheel just shows where it stopped.
 */
import { dayKey } from '@funpath/core';
import { dailyQuestions, STICKERS, WHEEL, type GameQuestion } from '@funpath/shared';
import { useMemo, useState } from 'react';
import { AutoReadProvider, PetAvatar, SpeakButton } from '@/components/fun';
import { LearnerShell } from '@/components/shell';
import { Button, Confetti, ErrorNote, LinkButton } from '@/components/ui';
import { play } from '@/lib/fun';
import { useLearner, type LearnerData } from '@/lib/learner';
import { useSession } from '@/lib/session';

type Result = { correct: number; total: number; right: boolean[]; wheel: { slot: number; xp: number; sticker: string | null }; xp: number; streak: number };

export default function DailyPage() {
  return (
    <LearnerShell>
      <AutoReadProvider>
        <Daily />
      </AutoReadProvider>
    </LearnerShell>
  );
}

function Daily() {
  const me = useLearner();
  const today = dayKey(Date.now());
  const questions = useMemo(() => dailyQuestions(me?.level, today), [me?.level, today]);
  const [phase, setPhase] = useState<'intro' | 'play' | 'spin' | 'done'>('intro');
  if (!me) return null;
  const doneToday = me.progress?.daily?.lastDay === today;

  if (doneToday && phase === 'intro') return <ComeBack me={me} />;
  if (phase === 'intro')
    return (
      <div className="mx-auto max-w-xl text-center" data-testid="daily-intro">
        <PetAvatar pet={me.progress?.pet} xp={me.progress?.xp ?? 0} size={110} />
        <h1 className="mt-2 flex items-center justify-center gap-3 text-4xl font-extrabold">
          Today’s challenge
          <SpeakButton text="Today's challenge! Answer five quick questions, then spin the prize wheel." />
        </h1>
        <p className="mt-2 text-lg">5 quick questions from your lessons, then spin the 🎡 prize wheel!</p>
        <div className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full border-2 border-ink bg-sun-soft px-4 py-2 font-bold">
          🔥 {me.progress?.streak.days ?? 0} day streak · keep it going!
        </div>
        <div className="mt-6">
          <Button size="lg" onClick={() => (play('pop'), setPhase('play'))} data-testid="daily-start">
            Let’s go! 🚀
          </Button>
        </div>
      </div>
    );
  return <Play me={me} questions={questions} onPhase={setPhase} />;
}

function Play({ me, questions, onPhase }: { me: LearnerData; questions: GameQuestion[]; onPhase: (p: 'spin' | 'done') => void }) {
  const { backend } = useSession();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [spun, setSpun] = useState(false);
  const [landed, setLanded] = useState(false);
  const q = questions[i];

  const pick = (o: string) => {
    if (picked || !q) return;
    setPicked(o);
    play(o === q.answer ? 'right' : 'wrong');
    const all = [...answers, o];
    setTimeout(
      () => {
        setPicked(null);
        setAnswers(all);
        if (i + 1 < questions.length) setI(i + 1);
        else submit(all);
      },
      o === q.answer ? 800 : 1600,
    );
  };

  const submit = async (all: string[]) => {
    setError(null);
    try {
      const r = await backend!.call('submitDaily', { orgId: me.orgId, level: me.level, answers: all });
      setResult(r);
      onPhase('spin');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (error)
    return (
      <div className="mx-auto max-w-md text-center">
        <ErrorNote error={error} />
        <Button className="mt-4" onClick={() => submit(answers)}>
          Try again
        </Button>
      </div>
    );

  if (result) {
    const w = WHEEL[result.wheel.slot]!;
    return (
      <div className="mx-auto max-w-xl text-center" data-testid="daily-result">
        <Confetti show={landed} />
        <h1 className="text-3xl font-extrabold">
          {result.correct} of {result.total} right! {result.correct === result.total ? '🌟' : '👏🏾'}
        </h1>
        <p className="text-muted">+{result.correct * 4} XP for your answers. Now spin for a prize!</p>
        <Wheel slot={result.wheel.slot} spinning={spun} onStop={() => (setLanded(true), play('win'))} />
        {!spun ? (
          <Button size="lg" className="mt-4" onClick={() => setSpun(true)} data-testid="spin">
            🎡 Spin!
          </Button>
        ) : landed ? (
          <div className="animate-pop mx-auto mt-4 max-w-sm rounded-[26px] border-2 border-ink bg-sun-soft p-5" data-testid="prize">
            {result.wheel.sticker ? (
              <>
                <div className="text-7xl">{result.wheel.sticker}</div>
                <div className="mt-1 font-display text-2xl font-bold">New sticker for your book!</div>
              </>
            ) : (
              <>
                <div className="font-display text-5xl font-extrabold">+{result.wheel.xp} XP</div>
                <div className="mt-1 font-bold">{w.kind === 'sticker' ? 'Your sticker book is full, so here is XP!' : 'Bonus XP!'}</div>
              </>
            )}
            <div className="mt-3 font-bold">🔥 {result.streak} day streak</div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <LinkButton href="/learn/badges/#stickers" tone="white">
                📒 Sticker book
              </LinkButton>
              <LinkButton href="/learn/">My lessons →</LinkButton>
            </div>
          </div>
        ) : (
          <p className="mt-4 font-bold">Spinning…</p>
        )}
      </div>
    );
  }

  if (!q) return <p className="text-center font-bold">Checking your answers…</p>;
  return (
    <div className="mx-auto max-w-2xl" data-testid="daily-play">
      <div className="flex justify-center gap-2" aria-label={`Question ${i + 1} of ${questions.length}`}>
        {questions.map((_, k) => (
          <span key={k} className={`h-3 w-10 rounded-full border-2 border-ink ${k < i ? 'bg-leaf' : k === i ? 'bg-sun' : 'bg-white'}`} />
        ))}
      </div>
      <div key={i} className="animate-pop mt-6 rounded-[32px] border-2 border-ink bg-white p-6 text-center shadow-[0_6px_0_0_#142050]">
        <div className="flex items-start gap-3">
          <div className="flex-1 font-display text-2xl font-bold md:text-3xl">{q.prompt}</div>
          <SpeakButton text={`${q.prompt} ... ${q.options.join('? ... ')}?`} />
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {q.options.map((o) => {
            const show = picked !== null;
            const cls = show && o === q.answer ? 'border-leaf bg-leaf text-white' : picked === o ? 'animate-shake border-tomato bg-tomato-soft' : 'border-ink/20 bg-paper hover:border-ink';
            return (
              <button key={o} disabled={show} onClick={() => pick(o)} className={`rounded-2xl border-2 px-4 py-4 text-lg font-bold ${cls}`}>
                {o}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** The prize wheel. It turns five times, then stops on the slot the server chose. */
function Wheel({ slot, spinning, onStop }: { slot: number; spinning: boolean; onStop: () => void }) {
  const n = WHEEL.length;
  const seg = 360 / n;
  const turn = spinning ? 360 * 5 + (360 - (slot * seg + seg / 2)) : 0;
  const r = 140;
  const arc = (k: number) => {
    const a0 = ((k * seg - 90) * Math.PI) / 180;
    const a1 = (((k + 1) * seg - 90) * Math.PI) / 180;
    return `M${r},${r} L${r + r * Math.cos(a0)},${r + r * Math.sin(a0)} A${r},${r} 0 0 1 ${r + r * Math.cos(a1)},${r + r * Math.sin(a1)} Z`;
  };
  return (
    <div className="relative mx-auto mt-6 h-[280px] w-[280px]" data-testid="wheel">
      <div className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 text-4xl drop-shadow" aria-hidden>
        🔻
      </div>
      <svg
        viewBox={`0 0 ${r * 2} ${r * 2}`}
        className="h-full w-full rounded-full border-4 border-ink shadow-[0_6px_0_0_#142050]"
        style={{ transform: `rotate(${turn}deg)`, transition: spinning ? 'transform 4s cubic-bezier(0.17, 0.67, 0.12, 1)' : undefined }}
        onTransitionEnd={onStop}
      >
        {WHEEL.map((w, k) => {
          const mid = ((k + 0.5) * seg - 90) * (Math.PI / 180);
          return (
            <g key={k}>
              <path d={arc(k)} fill={w.color} stroke="#142050" strokeWidth={2} />
              <text
                x={r + r * 0.62 * Math.cos(mid)}
                y={r + r * 0.62 * Math.sin(mid)}
                textAnchor="middle"
                dominantBaseline="middle"
                fontWeight={800}
                fontSize={w.kind === 'sticker' ? 26 : 17}
                fill="white"
                transform={`rotate(${(k + 0.5) * seg}, ${r + r * 0.62 * Math.cos(mid)}, ${r + r * 0.62 * Math.sin(mid)})`}
              >
                {w.kind === 'sticker' ? '🎁' : w.label}
              </text>
            </g>
          );
        })}
        <circle cx={r} cy={r} r={22} fill="white" stroke="#142050" strokeWidth={4} />
      </svg>
    </div>
  );
}

/** Done for today: what they got, and when the next one opens. */
function ComeBack({ me }: { me: LearnerData }) {
  const d = me.progress?.daily;
  const stickers = me.progress?.stickers ?? [];
  const midnight = new Date();
  midnight.setUTCHours(24, 0, 0, 0);
  const hours = Math.max(1, Math.ceil((midnight.getTime() - Date.now()) / 3_600_000));
  return (
    <div className="mx-auto max-w-xl text-center" data-testid="daily-done">
      <PetAvatar pet={me.progress?.pet} xp={me.progress?.xp ?? 0} size={110} />
      <h1 className="mt-2 text-4xl font-extrabold">All done for today! ✅</h1>
      <p className="mt-2 text-lg">
        You got {d?.lastScore ?? 0} of 5. A new challenge opens in about {hours} hour{hours === 1 ? '' : 's'}.
      </p>
      <div className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full border-2 border-ink bg-sun-soft px-4 py-2 font-bold">
        🔥 {me.progress?.streak.days ?? 0} day streak · {d?.count ?? 0} challenge{d?.count === 1 ? '' : 's'} done
      </div>
      <p className="mt-4 text-sm text-muted">
        Sticker book: {stickers.length} of {STICKERS.length}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <LinkButton href="/learn/" tone="sun">
          📚 Do a lesson
        </LinkButton>
        <LinkButton href="/learn/games/" tone="white">
          🎮 Game Zone
        </LinkButton>
      </div>
    </div>
  );
}
