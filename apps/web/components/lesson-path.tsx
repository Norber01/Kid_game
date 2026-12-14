'use client';

/**
 * The learner's first page: their class's lessons as a path of stages.
 * Each stage opens once the one before it is finished; stars come from
 * Lesson Blast. Assigned work is the next page.
 */
import { dayKey } from '@funpath/core';
import { DEFAULT_TEAM_GOAL, DEFAULT_TEAM_REWARD, lessonPath, levelFor, mapZones, type Lesson, type PetState } from '@funpath/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PetAvatar } from '@/components/fun';
import { LinkButton, ProgressBar } from '@/components/ui';
import { play } from '@/lib/fun';
import { loadStars, useLearner, type LearnerData } from '@/lib/learner';

const SUBJECT_TONE: Record<string, string> = {
  Maths: 'bg-sky-soft',
  English: 'bg-tomato-soft',
  Science: 'bg-leaf-soft',
  ICT: 'bg-plum-soft',
  Business: 'bg-sun-soft',
  'Creative Arts': 'bg-white',
  'Our World Our People': 'bg-leaf-soft',
  History: 'bg-sun-soft',
  RME: 'bg-plum-soft',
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
          <Link href="/learn/pet/" className="rounded-full bg-white/10 hover:bg-white/20" aria-label="My pet" data-testid="home-pet">
            <PetAvatar pet={me.progress?.pet} xp={xp} size={64} />
          </Link>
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

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <DailyCard me={me} />
        <TeamCard me={me} />
      </div>

      {assignedLeft ? (
        <Link href="/learn/assigned/" className="mt-4 flex items-center gap-3 rounded-2xl border-2 border-ink bg-sun-soft p-3 font-bold hover:bg-sun">
          <span className="text-2xl">📌</span>
          <span className="flex-1">Your teacher gave you {assignedLeft} thing{assignedLeft === 1 ? '' : 's'} to do</span>
          <span>Next page →</span>
        </Link>
      ) : null}

      {main.length ? (
        <AdventureMap lessons={main} done={done} stars={stars} pet={me.progress?.pet} xp={xp} uid={me.uid} />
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

/** Today's challenge: a big invitation until it is done, then the streak. */
function DailyCard({ me }: { me: LearnerData }) {
  const doneToday = me.progress?.daily?.lastDay === dayKey(Date.now());
  return (
    <Link
      href="/learn/daily/"
      className={`btn-pop flex items-center gap-3 rounded-2xl border-2 border-ink p-3 font-bold ${doneToday ? 'bg-white' : 'animate-pulse-slow bg-sun'}`}
      data-testid="daily-card"
    >
      <span className="text-3xl">{doneToday ? '✅' : '🎡'}</span>
      <span className="flex-1">
        <span className="block font-display text-lg">{doneToday ? 'Daily challenge done!' : 'Today’s challenge'}</span>
        <span className="block text-sm font-normal">
          {doneToday ? `🔥 ${me.progress?.streak.days ?? 0} day streak · back tomorrow` : '5 questions + spin the prize wheel'}
        </span>
      </span>
      <span>→</span>
    </Link>
  );
}

/** The class's shared goal: everyone fills one bar together. */
function TeamCard({ me }: { me: LearnerData }) {
  const cls = me.classes[0];
  if (!cls) return null;
  const team = cls.data.team;
  const xp = team?.xp ?? 0;
  const goal = team?.goal ?? DEFAULT_TEAM_GOAL;
  return (
    <div className="rounded-2xl border-2 border-ink bg-leaf-soft p-3" data-testid="team-card">
      <div className="flex items-center gap-2 font-bold">
        <span className="text-2xl">{team?.reachedAt ? '🎉' : '🤝'}</span>
        <span className="flex-1 leading-tight">
          <span className="block font-display text-lg">{cls.data.name} team</span>
          <span className="block text-sm font-normal">
            {team?.reachedAt ? `Goal reached: ${team.reward}!` : `${Math.max(0, goal - xp)} XP to: ${team?.reward ?? DEFAULT_TEAM_REWARD}`}
          </span>
        </span>
      </div>
      <div className="mt-2">
        <ProgressBar value={xp} max={goal} tone="leaf" />
      </div>
    </div>
  );
}

/**
 * The class's lessons as a journey: Village → Market → Forest → River → City,
 * three stops each with a treasure chest at the end. The pet waits at the next stop.
 */
function AdventureMap({ lessons, done, stars, pet, xp, uid }: { lessons: Lesson[]; done: Set<string>; stars: Record<string, number>; pet?: PetState; xp: number; uid: string }) {
  const firstOpen = lessons.findIndex((l) => !done.has(l.id));
  const zones = mapZones(lessons);
  return (
    <div className="mt-6 space-y-5" data-testid="adventure-map">
      {zones.map(({ zone, lessons: ls, start }, z) => {
        const cleared = ls.every((l) => done.has(l.id));
        const reached = firstOpen < 0 || start <= firstOpen;
        return (
          <section key={z} className={`relative overflow-hidden rounded-[32px] border-2 border-ink p-4 ${reached ? '' : 'opacity-70'}`} style={{ background: zone.tone }}>
            <div aria-hidden className="pointer-events-none absolute -right-4 -bottom-6 text-[120px] opacity-15 select-none">
              {zone.emoji}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-3xl">{zone.emoji}</span>
              <h2 className="font-display text-2xl font-extrabold">{zone.name}</h2>
              {cleared ? <span className="ml-auto rounded-full bg-leaf px-2 py-0.5 text-xs font-bold text-white">Cleared!</span> : null}
            </div>
            <ol className="relative mt-3">
              {ls.map((l, k) => {
                const i = start + k;
                const isDone = done.has(l.id);
                const unlocked = isDone || i <= (firstOpen < 0 ? lessons.length : firstOpen);
                const isNext = i === firstOpen;
                const s = stars[l.id] ?? 0;
                const pos = ['ml-[4%]', 'ml-[38%]', 'ml-[18%]'][k % 3];
                const stop = (
                  <div className={`flex items-center gap-3 ${pos}`}>
                    <span
                      className={`relative grid h-20 w-20 shrink-0 place-items-center rounded-full border-4 text-4xl ${
                        isDone ? 'border-leaf bg-white' : isNext ? 'animate-bounce-slow border-ink bg-sun shadow-[0_5px_0_0_#142050]' : unlocked ? 'border-ink bg-white' : 'border-dashed border-ink/30 bg-white/60'
                      }`}
                    >
                      {unlocked ? l.emoji : '🔒'}
                      {isDone ? <span className="absolute -right-1 -bottom-1 grid h-7 w-7 place-items-center rounded-full bg-leaf text-sm text-white">✓</span> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-extrabold tracking-wider text-muted uppercase">
                        Stop {i + 1} · {l.subject}
                      </span>
                      <span className="block font-display text-lg leading-tight font-bold">{l.title}</span>
                      <span className="block text-sm">
                        {isDone ? (
                          <span className="font-bold text-leaf">{s ? '⭐'.repeat(s) + '☆'.repeat(3 - s) : '✓ Done'}</span>
                        ) : isNext ? (
                          <span className="font-bold text-tomato">▶ You are here · {l.minutes} min</span>
                        ) : unlocked ? (
                          <span className="text-muted">⏱ {l.minutes} min</span>
                        ) : (
                          <span className="text-muted">Locked</span>
                        )}
                      </span>
                    </span>
                    {isNext ? (
                      <span className="hidden sm:block">
                        <PetAvatar pet={pet} xp={xp} size={56} />
                      </span>
                    ) : null}
                  </div>
                );
                return (
                  <li key={l.id} className="relative py-2">
                    {k > 0 ? <span aria-hidden className="absolute -top-2 left-[calc(18%+40px)] h-4 border-l-4 border-dotted border-ink/30" /> : null}
                    {unlocked ? (
                      <Link href={`/learn/lesson/?id=${l.id}`} className="block rounded-3xl transition hover:bg-white/40" data-testid={`stage-${i + 1}`}>
                        {stop}
                      </Link>
                    ) : (
                      <div data-testid={`stage-${i + 1}`}>{stop}</div>
                    )}
                  </li>
                );
              })}
            </ol>
            <Chest uid={uid} id={`${zone.name}-${start}`} open={cleared} zone={zone.name} />
          </section>
        );
      })}
    </div>
  );
}

/** The treasure chest at the end of a zone. It bursts open (once) when every stop is done. */
function Chest({ uid, id, open, zone }: { uid: string; id: string; open: boolean; zone: string }) {
  const key = `funpath-chest-${uid}-${id}`;
  const [fresh, setFresh] = useState(false);
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    setSeen(!!localStorage.getItem(key));
  }, [key]);
  const burst = () => {
    if (!open) return;
    play('chest');
    setFresh(true);
    localStorage.setItem(key, '1');
    setSeen(true);
  };
  return (
    <div className="mt-2 flex items-center justify-end gap-3">
      {fresh ? (
        <span className="animate-pop rounded-full bg-white px-3 py-1 text-sm font-bold" data-testid="chest-message">
          💰 Treasure! You cleared the {zone}. Check your pet for new things to wear!
        </span>
      ) : open && !seen ? (
        <span className="text-sm font-bold">Tap to open! 👉</span>
      ) : null}
      <button
        onClick={burst}
        disabled={!open}
        className={`grid h-16 w-16 place-items-center rounded-2xl border-2 text-4xl ${open ? `border-ink bg-sun ${seen ? '' : 'animate-wiggle'}` : 'border-dashed border-ink/30 bg-white/60 grayscale'}`}
        aria-label={open ? 'Treasure chest: open' : 'Treasure chest: finish every stop to open'}
        data-testid="chest"
      >
        {open && (seen || fresh) ? '💰' : '🎁'}
      </button>
    </div>
  );
}
