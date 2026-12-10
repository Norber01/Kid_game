'use client';

import { CATALOG_LESSONS, type LessonBlock } from '@funpath/shared';
import Link from 'next/link';
import { useState } from 'react';
import { CheckActivity, FillActivity, Flashcards, MatchActivity, OrderActivity, SortActivity } from '@/components/activities';
import { LearnerShell } from '@/components/shell';
import { Button, Confetti, ErrorNote, LinkButton, Pill, ProgressBar } from '@/components/ui';
import { useLearner } from '@/lib/learner';
import { useParam, useSession } from '@/lib/session';

const INTERACTIVE = new Set(['check', 'match', 'order', 'sort', 'fill', 'flashcards']);

export default function LessonPage() {
  return (
    <LearnerShell>
      <Lesson />
    </LearnerShell>
  );
}

function Lesson() {
  const id = useParam('id');
  const classId = useParam('class');
  const me = useLearner();
  const { backend } = useSession();
  const lesson = CATALOG_LESSONS.find((l) => l.id === id);
  const [checks, setChecks] = useState<Record<string, string>>({});
  const [doneActs, setDoneActs] = useState<Set<number>>(new Set());
  const [result, setResult] = useState<{ correct: number; total: number; xp: number; newBadges: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!lesson) return id ? <p>Lesson not found.</p> : null;
  const interactive = lesson.blocks.map((b, i) => [b, i] as const).filter(([b]) => INTERACTIVE.has(b.type));
  const completed = interactive.filter(([b, i]) => (b.type === 'check' ? checks[b.id] !== undefined : doneActs.has(i))).length;
  const markDone = (i: number) => setDoneActs((s) => new Set(s).add(i));
  const allDone = completed === interactive.length;

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await backend!.call('completeLesson', { orgId: me!.orgId, lessonId: lesson.id, classId: classId ?? undefined, checkAnswers: checks });
      setResult(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const render = (b: LessonBlock, i: number) => {
    switch (b.type) {
      case 'heading':
        return <h2 className="pt-2 text-2xl font-extrabold">{b.text}</h2>;
      case 'text':
        return <p className="text-lg leading-relaxed">{b.text}</p>;
      case 'image':
        return (
          <figure className="rounded-3xl border-2 border-ink/15 bg-white p-6 text-center">
            <div className="text-4xl leading-snug whitespace-pre-line">{b.emoji}</div>
            <figcaption className="mt-2 text-sm text-muted">{b.alt}</figcaption>
          </figure>
        );
      case 'video':
        return (
          <a href={b.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl border-2 border-ink/15 bg-white p-4 font-bold hover:border-ink">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-tomato text-2xl text-white">▶</span>
            {b.title}
            <span className="ml-auto text-sm text-muted">opens in a new tab</span>
          </a>
        );
      case 'tip':
        return (
          <div className="flex gap-3 rounded-2xl border-2 border-sun bg-sun-soft p-4">
            <span className="text-3xl">{b.emoji}</span>
            <p className="font-bold">{b.text}</p>
          </div>
        );
      case 'check':
        return <CheckActivity block={b} value={checks[b.id]} onChange={(v) => setChecks((c) => ({ ...c, [b.id]: v }))} />;
      case 'match':
        return <MatchActivity block={b} onDone={() => markDone(i)} />;
      case 'order':
        return <OrderActivity block={b} onDone={() => markDone(i)} />;
      case 'sort':
        return <SortActivity block={b} onDone={() => markDone(i)} />;
      case 'fill':
        return <FillActivity block={b} onDone={() => markDone(i)} />;
      case 'flashcards':
        return <Flashcards block={b} onDone={() => markDone(i)} />;
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <Confetti show={!!result} />
      <div className="sticky top-14 z-20 -mx-4 mb-5 bg-paper/95 px-4 py-3 backdrop-blur md:top-0">
        <div className="flex items-center gap-3">
          <Link href="/learn/lessons/" className="text-2xl" aria-label="Back to lessons">
            ←
          </Link>
          <div className="flex-1">
            <ProgressBar value={completed} max={interactive.length} tone="tomato" />
          </div>
          <span className="text-sm font-bold">
            {completed}/{interactive.length}
          </span>
        </div>
      </div>

      <div className="mb-6 flex items-center gap-4">
        <span className="grid h-20 w-20 place-items-center rounded-3xl border-2 border-ink bg-sky-soft text-5xl shadow-[0_4px_0_0_#142050]">{lesson.emoji}</span>
        <div>
          <div className="flex gap-2">
            <Pill tone="sky">{lesson.subject}</Pill>
            <Pill>{lesson.level}</Pill>
            <Pill tone="sun">⏱ {lesson.minutes} min</Pill>
          </div>
          <h1 className="mt-1 text-3xl font-extrabold md:text-4xl">{lesson.title}</h1>
        </div>
      </div>

      <div className="space-y-5">
        {lesson.blocks.map((b, i) => (
          <div key={i}>{render(b, i)}</div>
        ))}
      </div>

      <div className="mt-8 rounded-[28px] border-2 border-ink bg-ink p-6 text-center text-white">
        {result ? (
          <div className="animate-pop">
            <div className="text-5xl">🎉</div>
            <h2 className="mt-2 text-3xl font-extrabold">Lesson complete!</h2>
            <p className="mt-1 text-white/80">
              You got {result.correct} of {result.total} checks right{result.xp ? ` and earned ${result.xp} XP` : ''}.
              {result.newBadges.length ? ` New badge: ${result.newBadges.join(', ')}!` : ''}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <LinkButton href="/learn/lessons/" tone="white">
                More lessons
              </LinkButton>
              <LinkButton href="/learn/quizzes/" tone="sun">
                Test yourself in the Quiz Arena →
              </LinkButton>
            </div>
          </div>
        ) : (
          <>
            <h2 className="text-2xl font-extrabold">{allDone ? 'All done! Ready to finish?' : `${interactive.length - completed} activities to go`}</h2>
            <p className="mt-1 text-white/70">Finish to save your progress and collect XP.</p>
            <div className="mx-auto mt-3 max-w-sm">
              <ErrorNote error={error} />
            </div>
            <Button className="mt-4" size="lg" tone="sun" busy={busy} disabled={!allDone} onClick={finish}>
              Finish lesson ✓
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
