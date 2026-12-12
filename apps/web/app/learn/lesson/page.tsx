'use client';

/**
 * A lesson in stages: one screen at a time with a big Next button.
 * Read → try it → read → try it … → Lesson Blast (a game made from this
 * lesson) → done, with the next lesson waiting.
 */
import { CATALOG_LESSONS, lessonPath, lessonSteps, type LessonStep, type ReadBlock } from '@funpath/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { CheckActivity, FillActivity, Flashcards, MatchActivity, OrderActivity, SortActivity } from '@/components/activities';
import { AutoReadProvider, SpeakButton } from '@/components/fun';
import { LessonGame } from '@/components/lesson-game';
import { LearnerShell } from '@/components/shell';
import { Button, Confetti, ErrorNote, LinkButton, Pill, ProgressBar } from '@/components/ui';
import { saveStars, useLearner } from '@/lib/learner';
import { isNetworkError, isOffline, queueLesson } from '@/lib/offline';
import { useParam, useSession } from '@/lib/session';

export default function LessonPage() {
  return (
    <LearnerShell>
      <AutoReadProvider>
        <LessonRoute />
      </AutoReadProvider>
    </LearnerShell>
  );
}

/**
 * "Next lesson" stays on this page with a new ?id, which does not remount it.
 * Keying the lesson by its id starts the next one fresh (intro, steps, game).
 */
function LessonRoute() {
  const param = useParam('id');
  const router = useRouter();
  const [picked, setPicked] = useState<string | null>(null);
  const id = picked ?? param;
  // The phone's back button: forget the pick and follow the address again.
  useEffect(() => {
    const back = () => setPicked(new URLSearchParams(window.location.search).get('id'));
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  const go = (next: string) => {
    router.push(`/learn/lesson/?id=${next}`);
    setPicked(next);
    window.scrollTo(0, 0);
  };
  return <Lesson key={id ?? ''} id={id} onNext={go} />;
}

type Stage = { kind: 'intro' } | { kind: 'step'; n: number } | { kind: 'game' } | { kind: 'done' };

/** All the words on a read screen, for the voice. */
const readText = (blocks: ReadBlock[]) =>
  blocks
    .map((b) => (b.type === 'heading' || b.type === 'text' || b.type === 'tip' ? b.text : b.type === 'image' ? b.alt : ''))
    .filter(Boolean)
    .map((t) => (/[.!?…:]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`))
    .join(' ');

function ReadScreen({ blocks }: { blocks: ReadBlock[] }) {
  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <SpeakButton text={readText(blocks)} />
      </div>
      {blocks.map((b, i) => {
        const delay = { animationDelay: `${i * 120}ms` };
        switch (b.type) {
          case 'heading':
            return (
              <h2 key={i} style={delay} className="animate-pop text-3xl font-extrabold">
                {b.text}
              </h2>
            );
          case 'text':
            return (
              <p key={i} style={delay} className="animate-pop text-xl leading-relaxed">
                {b.text}
              </p>
            );
          case 'image':
            return (
              <figure key={i} style={delay} className="animate-pop rounded-3xl border-2 border-ink/15 bg-white p-6 text-center">
                <div className="text-5xl leading-snug whitespace-pre-line">{b.emoji}</div>
                <figcaption className="mt-2 text-sm text-muted">{b.alt}</figcaption>
              </figure>
            );
          case 'video':
            return (
              <a key={i} href={b.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl border-2 border-ink/15 bg-white p-4 font-bold hover:border-ink">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-tomato text-2xl text-white">▶</span>
                {b.title}
                <span className="ml-auto text-sm text-muted">opens in a new tab</span>
              </a>
            );
          case 'tip':
            return (
              <div key={i} style={delay} className="animate-pop flex gap-3 rounded-2xl border-2 border-sun bg-sun-soft p-4">
                <span className="text-3xl">{b.emoji}</span>
                <p className="text-lg font-bold">{b.text}</p>
              </div>
            );
        }
      })}
    </div>
  );
}

function Lesson({ id, onNext }: { id: string | null; onNext: (id: string) => void }) {
  const classId = useParam('class');
  const me = useLearner();
  const { backend } = useSession();
  const lesson = CATALOG_LESSONS.find((l) => l.id === id);
  const steps = useMemo<LessonStep[]>(() => (lesson ? lessonSteps(lesson) : []), [lesson]);
  const [stage, setStage] = useState<Stage>({ kind: 'intro' });
  const [checks, setChecks] = useState<Record<string, string>>({});
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set());
  const [result, setResult] = useState<{ correct: number; total: number; xp: number; newBadges: string[]; pending?: boolean } | null>(null);
  const [game, setGame] = useState<{ correct: number; total: number; stars: number } | null>(null);
  const [round, setRound] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!lesson) return id ? <p>Lesson not found.</p> : null;

  // The lesson after this one on the learner's path.
  const path = me ? [...lessonPath(me.level).main, ...lessonPath(me.level).extra] : [];
  const at = path.findIndex((l) => l.id === lesson.id);
  const done = new Set(me?.progress?.lessonsDone ?? []);
  const nextLesson = path.slice(at + 1).find((l) => !done.has(l.id)) ?? path.find((l) => !done.has(l.id) && l.id !== lesson.id);
  const assignedLeft = (me?.assignments ?? []).filter((a) => a.data.type === 'lesson' && !done.has(a.data.refId) && a.data.refId !== lesson.id).length;

  const total = steps.length + 1; // + the game
  const position = stage.kind === 'intro' ? 0 : stage.kind === 'step' ? stage.n : stage.kind === 'game' ? steps.length : total;
  const markDone = (n: number) => setDoneSteps((s) => new Set(s).add(n));

  /** Save the lesson (server grades the checks), then on to the game. */
  const finishSteps = async () => {
    setBusy(true);
    setError(null);
    const save = { orgId: me!.orgId, lessonId: lesson.id, classId: classId ?? undefined, checkAnswers: checks };
    // No connection: keep the lesson on the phone and send it when the internet is back.
    const keepForLater = () => {
      queueLesson(save);
      setResult({ correct: 0, total: 0, xp: 0, newBadges: [], pending: true });
      setStage({ kind: 'game' });
      window.scrollTo({ top: 0 });
    };
    try {
      if (isOffline()) return keepForLater();
      const r = await backend!.call('completeLesson', save);
      setResult(r);
      setStage({ kind: 'game' });
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (isNetworkError(e)) keepForLater();
      else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const go = (s: Stage) => {
    setStage(s);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderActivity = (step: Extract<LessonStep, { kind: 'activity' }>, n: number) => {
    const b = step.block;
    switch (b.type) {
      case 'check':
        return <CheckActivity block={b} value={checks[b.id]} onChange={(v) => (setChecks((c) => ({ ...c, [b.id]: v })), markDone(n))} />;
      case 'match':
        return <MatchActivity block={b} onDone={() => markDone(n)} />;
      case 'order':
        return <OrderActivity block={b} onDone={() => markDone(n)} />;
      case 'sort':
        return <SortActivity block={b} onDone={() => markDone(n)} />;
      case 'fill':
        return <FillActivity block={b} onDone={() => markDone(n)} />;
      case 'flashcards':
        return <Flashcards block={b} onDone={() => markDone(n)} />;
    }
  };

  const current = stage.kind === 'step' ? steps[stage.n] : undefined;
  const canNext = !current || current.kind === 'read' || (stage.kind === 'step' && doneSteps.has(stage.n));
  const lastStep = stage.kind === 'step' && stage.n === steps.length - 1;

  return (
    <div className="mx-auto max-w-3xl pb-28">
      <Confetti show={stage.kind === 'done'} />
      {/* Top bar: back and progress through the stages */}
      <div className="sticky top-14 z-20 -mx-4 mb-5 bg-paper/95 px-4 py-3 backdrop-blur md:top-0">
        <div className="flex items-center gap-3">
          <Link href="/learn/" className="text-2xl" aria-label="Back to lessons">
            ✕
          </Link>
          <div className="flex-1">
            <ProgressBar value={position} max={total} tone="tomato" />
          </div>
          <span className="text-sm font-bold" data-testid="lesson-stage">
            {Math.min(position, total)}/{total}
          </span>
        </div>
      </div>

      {stage.kind === 'intro' ? (
        <div className="animate-pop text-center">
          <div className="animate-float mx-auto grid h-36 w-36 place-items-center rounded-[36px] border-2 border-ink bg-sky-soft text-8xl shadow-[0_6px_0_0_#142050]">{lesson.emoji}</div>
          <div className="mt-5 flex justify-center gap-2">
            <Pill tone="sky">{lesson.subject}</Pill>
            <Pill>{lesson.level}</Pill>
            <Pill tone="sun">⏱ {lesson.minutes} min</Pill>
          </div>
          {lesson.story ? (
            <div className="mt-3 inline-block rounded-full border-2 border-ink bg-plum-soft px-3 py-1 text-sm font-bold" data-testid="story-tag">
              📖 A story about {lesson.story}
            </div>
          ) : null}
          <h1 className="mt-3 flex items-center justify-center gap-3 text-4xl font-extrabold md:text-5xl">
            {lesson.title}
            <SpeakButton text={lesson.title} />
          </h1>
          <p className="mt-2 text-muted">
            {steps.length} steps, then a game: Lesson Blast 🚀
          </p>
          <div className="mx-auto mt-6 flex max-w-sm justify-center gap-2" aria-hidden>
            {steps.map((s, i) => (
              <span key={i} className={`h-3 flex-1 rounded-full ${s.kind === 'read' ? 'bg-sky' : 'bg-sun'}`} />
            ))}
            <span className="h-3 flex-1 rounded-full bg-tomato" />
          </div>
          <p className="mt-2 text-xs text-muted">📖 read · 🎲 try it · 🚀 game</p>
        </div>
      ) : null}

      {stage.kind === 'step' && current ? (
        <div key={stage.n} className="animate-pop">
          <div className="mb-3 text-xs font-extrabold tracking-widest text-muted uppercase">
            {current.kind === 'read' ? '📖 Learn' : '🎲 Your turn'} · step {stage.n + 1} of {steps.length}
          </div>
          {current.kind === 'read' ? <ReadScreen blocks={current.blocks} /> : renderActivity(current, stage.n)}
          {lastStep ? (
            <div className="mx-auto mt-4 max-w-sm">
              <ErrorNote error={error} />
            </div>
          ) : null}
        </div>
      ) : null}

      {stage.kind === 'game' ? (
        <div className="animate-pop">
          {result?.pending ? (
            <div className="mb-4 rounded-2xl border-2 border-sun bg-sun-soft p-3 text-center font-bold" data-testid="lesson-pending">
              📶 Lesson kept on this device. It will be sent and your XP added when the internet is back.
            </div>
          ) : result ? (
            <div className="mb-4 rounded-2xl border-2 border-leaf bg-leaf-soft p-3 text-center font-bold">
              ✅ Lesson saved: {result.correct}/{result.total} checks right{result.xp ? ` · +${result.xp} XP` : ''}
              {result.newBadges.length ? ` · 🏅 ${result.newBadges.join(', ')}` : ''}
            </div>
          ) : null}
          <LessonGame
            key={round}
            lesson={lesson}
            round={round}
            onFinish={(r) => {
              setGame(r);
              if (me) saveStars(me.uid, lesson.id, r.stars);
            }}
          />
        </div>
      ) : null}

      {stage.kind === 'done' ? (
        <div className="animate-pop rounded-[32px] border-2 border-ink bg-ink p-8 text-center text-white" data-testid="lesson-done">
          <div className="text-6xl">🎉</div>
          <h2 className="mt-2 text-4xl font-extrabold">Lesson complete!</h2>
          {game ? <div className="mt-2 text-4xl tracking-widest">{'⭐'.repeat(game.stars)}{'☆'.repeat(3 - game.stars)}</div> : null}
          <p className="mt-2 text-white/80">
            {result?.pending ? 'Saved on this device. It will be sent when you are back online.' : result ? `${result.correct} of ${result.total} checks right` : ''}
            {result?.xp ? ` · +${result.xp} XP` : ''}
          </p>
          {nextLesson ? (
            <div className="mx-auto mt-6 flex max-w-md items-center gap-3 rounded-2xl bg-white/10 p-3 text-left">
              <span className="text-4xl">{nextLesson.emoji}</span>
              <span className="flex-1">
                <span className="block text-xs font-bold text-sun">UP NEXT</span>
                <span className="block font-display text-xl font-bold">{nextLesson.title}</span>
              </span>
            </div>
          ) : (
            <p className="mt-4 font-bold">You finished every lesson on your path! 🏆</p>
          )}
          {assignedLeft ? <p className="mt-3 text-sm text-white/80">📌 Your teacher also gave you {assignedLeft} more to do.</p> : null}
        </div>
      ) : null}

      {/* The big Next button, always in the same place */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex min-h-[72px] items-center border-t-2 border-ink/10 bg-paper px-4 py-3">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3">
          {stage.kind === 'step' && stage.n > 0 ? (
            <Button tone="white" onClick={() => go({ kind: 'step', n: stage.n - 1 })}>
              ← Back
            </Button>
          ) : null}
          <div className="flex-1 text-sm text-muted">
            {stage.kind === 'step' && !canNext ? (current?.kind === 'activity' && current.block.type === 'check' ? 'Pick an answer to go on' : 'Finish this activity to go on') : null}
          </div>
          {stage.kind === 'intro' ? (
            <Button size="lg" tone="sun" onClick={() => go({ kind: 'step', n: 0 })}>
              Start →
            </Button>
          ) : stage.kind === 'step' ? (
            lastStep ? (
              <Button size="lg" tone="sun" busy={busy} disabled={!canNext} onClick={finishSteps}>
                Next: Lesson Blast 🚀
              </Button>
            ) : (
              <Button size="lg" tone="sun" disabled={!canNext} onClick={() => go({ kind: 'step', n: stage.n + 1 })}>
                Next →
              </Button>
            )
          ) : stage.kind === 'game' ? (
            game ? (
              <>
                <Button tone="white" onClick={() => (setGame(null), setRound((r) => r + 1))}>
                  🔁 Play again
                </Button>
                <Button size="lg" tone="sun" onClick={() => go({ kind: 'done' })}>
                  Next →
                </Button>
              </>
            ) : (
              <button className="text-sm font-bold text-muted underline" onClick={() => go({ kind: 'done' })}>
                Skip game
              </button>
            )
          ) : (
            <>
              <LinkButton href="/learn/assigned/" tone="white">
                📌 Assigned
              </LinkButton>
              {nextLesson ? (
                <Button size="lg" tone="sun" onClick={() => onNext(nextLesson.id)}>
                  Next lesson →
                </Button>
              ) : (
                <LinkButton href="/learn/" tone="sun" size="lg">
                  My lessons
                </LinkButton>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
