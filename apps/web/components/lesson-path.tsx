'use client';

/**
 * The learner's first page: their class's lessons as a path of stages.
 * Each stage opens once the one before it is finished; stars come from
 * Lesson Blast. Assigned work is the next page.
 */
import { lessonPath, levelFor, type Lesson } from '@funpath/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LinkButton, Pill, ProgressBar } from '@/components/ui';
import { loadStars, useLearner } from '@/lib/learner';

const SUBJECT_TONE: Record<string, string> = {
  Maths: 'bg-sky-soft',
  English: 'bg-tomato-soft',
  Science: 'bg-leaf-soft',
  ICT: 'bg-plum-soft',
  Business: 'bg-sun-soft',
  'Creative Arts': 'bg-white',
};

export function LessonPathPage() {
  const me = useLearner();
  const [stars, setStars] = useState<Record<string, number>>({});
  useEffect(() => {
    if (me) setStars(loadStars(me.uid));
  }, [me]);
  if (!me) return null;

  // No class yet: nothing to walk through, but every lesson is one tap away in the library.
  const { main, extra } = me.level ? lessonPath(me.level) : { main: [] as Lesson[], extra: [] as Lesson[] };
  const done = new Set(me.progress?.lessonsDone ?? []);
  const xp = me.progress?.xp ?? 0;
  const lvl = levelFor(xp);
  const name = me.member?.displayName?.split(' ')[0] ?? 'friend';
  const finished = main.filter((l) => done.has(l.id)).length;
  const assignedLeft = me.assignments.filter((a) => {
    if (a.data.type === 'lesson') return !done.has(a.data.refId);
    if (a.data.type === 'quiz') return me.progress?.quizBest[a.data.refId] === undefined;
    if (a.data.type === 'game') return me.progress?.gameBest[a.data.refId] === undefined;
    return false;
  }).length;

  return (
    <div className="mx-auto max-w-3xl">
      {/* Who and how far */}
      <div className="relative overflow-hidden rounded-[32px] border-2 border-ink bg-ink p-5 text-white shadow-[0_6px_0_0_#FF7A1A]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <div className="font-bold text-sun">Hi {name}! 👋🏾</div>
            <h1 className="text-3xl font-extrabold">My lessons{me.level ? ` · ${me.level}` : ''}</h1>
          </div>
          <span className="rounded-2xl border-2 border-ink bg-white px-3 py-1 font-display font-bold text-ink">Level {lvl.level}</span>
          <span className="rounded-2xl border-2 border-ink bg-white px-3 py-1 font-display font-bold text-ink">⭐ {xp} XP</span>
          <span className="rounded-2xl border-2 border-ink bg-white px-3 py-1 font-display font-bold text-ink">🔥 {me.progress?.streak.days ?? 0}</span>
        </div>
        <div className="mt-3">
          <div className="mb-1 text-sm font-bold">
            {finished} of {main.length} stages done
          </div>
          <ProgressBar value={finished} max={Math.max(1, main.length)} tone="sun" />
        </div>
      </div>

      {assignedLeft ? (
        <Link href="/learn/assigned/" className="mt-4 flex items-center gap-3 rounded-2xl border-2 border-ink bg-sun-soft p-3 font-bold hover:bg-sun">
          <span className="text-2xl">📌</span>
          <span className="flex-1">Your teacher gave you {assignedLeft} thing{assignedLeft === 1 ? '' : 's'} to do</span>
          <span>Next page →</span>
        </Link>
      ) : null}

      {main.length ? (
        <Path lessons={main} done={done} stars={stars} />
      ) : (
        <div className="mt-8 rounded-[28px] border-2 border-dashed border-ink/30 bg-white p-6 text-center" data-testid="no-class-lessons">
          <div className="text-5xl">🧭</div>
          <h2 className="mt-2 text-2xl font-extrabold">{me.level ? `No ${me.level} lessons yet` : 'You are not in a class yet'}</h2>
          <p className="mt-1 text-muted">{me.level ? 'More are on the way.' : 'Ask your teacher to add you to a class.'} Meanwhile, pick any lesson you like.</p>
          <LinkButton href="/learn/lessons/" tone="sun" className="mt-4">
            📖 See all lessons
          </LinkButton>
        </div>
      )}

      {extra.length ? (
        <>
          <h2 className="mt-10 text-2xl font-extrabold">✨ Bonus lessons</h2>
          <p className="text-sm text-muted">From nearby classes, to keep you going.</p>
          <Path lessons={extra} done={done} stars={stars} open />
        </>
      ) : null}

      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <LinkButton href="/learn/lessons/" tone="white" size="lg">
          📖 All lessons
        </LinkButton>
        <LinkButton href="/learn/assigned/" tone="sun" size="lg">
          Next: 📌 Assigned →
        </LinkButton>
      </div>
    </div>
  );
}

/** A zig-zag path of stages. A stage is open when the one before it is done (or `open`). */
function Path({ lessons, done, stars, open = false }: { lessons: Lesson[]; done: Set<string>; stars: Record<string, number>; open?: boolean }) {
  const firstOpen = lessons.findIndex((l) => !done.has(l.id));
  return (
    <ol className="relative mt-6 space-y-4">
      {lessons.map((l, i) => {
        const isDone = done.has(l.id);
        const unlocked = open || isDone || i <= (firstOpen < 0 ? lessons.length : firstOpen);
        const isNext = !open && i === firstOpen;
        const side = i % 2 === 0 ? 'mr-auto' : 'ml-auto';
        const s = stars[l.id] ?? 0;
        const card = (
          <div
            className={`relative flex w-full max-w-md items-center gap-4 rounded-[26px] border-2 p-4 transition ${
              unlocked ? `border-ink shadow-[0_4px_0_0_#142050] hover:-translate-y-1 ${SUBJECT_TONE[l.subject] ?? 'bg-white'}` : 'border-dashed border-ink/25 bg-white/60 opacity-60'
            } ${isNext ? 'ring-4 ring-sun' : ''}`}
          >
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-white text-4xl">{unlocked ? l.emoji : '🔒'}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-extrabold tracking-wider text-muted uppercase">
                Stage {i + 1} · {l.subject}
              </span>
              <span className="block font-display text-xl leading-tight font-bold">{l.title}</span>
              <span className="mt-1 block text-sm">
                {isDone ? (
                  <span className="font-bold text-leaf">
                    ✓ Done {s ? `· ${'⭐'.repeat(s)}` : ''}
                  </span>
                ) : isNext ? (
                  <span className="font-bold text-tomato">▶ Start here · ⏱ {l.minutes} min</span>
                ) : unlocked ? (
                  <span className="text-muted">⏱ {l.minutes} min</span>
                ) : (
                  <span className="text-muted">Finish the stage before to open</span>
                )}
              </span>
            </span>
          </div>
        );
        return (
          <li key={l.id} className={`flex ${side}`}>
            {unlocked ? (
              <Link href={`/learn/lesson/?id=${l.id}`} className={`block w-full max-w-md ${side}`} data-testid={`stage-${i + 1}`}>
                {card}
              </Link>
            ) : (
              <div className={`w-full max-w-md ${side}`} data-testid={`stage-${i + 1}`}>
                {card}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
