'use client';

/**
 * All lessons, like the Game Zone: every lesson in FuNPath as a card.
 * Filter by class and subject, or search, then tap to start.
 */
import { CATALOG_LESSONS, GHANA_LEVELS, SUBJECTS, type Lesson } from '@funpath/shared';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { LearnerShell } from '@/components/shell';
import { inputCls, SectionTitle } from '@/components/ui';
import { loadStars, useLearner } from '@/lib/learner';

const SUBJECT_STYLE: Record<string, string> = {
  Maths: 'bg-gradient-to-br from-sky to-teal text-white',
  English: 'bg-gradient-to-br from-sun to-orange text-ink',
  Science: 'bg-gradient-to-br from-leaf to-teal text-white',
  ICT: 'bg-gradient-to-br from-ink to-plum text-white',
  Business: 'bg-gradient-to-br from-orange to-tomato text-white',
  'Creative Arts': 'bg-gradient-to-br from-plum to-tomato text-white',
  'Our World Our People': 'bg-gradient-to-br from-teal to-leaf text-white',
  History: 'bg-gradient-to-br from-sun to-tomato text-ink',
  RME: 'bg-gradient-to-br from-sky to-plum text-white',
};

const levels = GHANA_LEVELS.filter((l) => CATALOG_LESSONS.some((x) => x.level === l));

export default function AllLessons() {
  return (
    <LearnerShell>
      <Library />
    </LearnerShell>
  );
}

function Library() {
  const me = useLearner();
  const [level, setLevel] = useState<string | null>(null);
  const [subject, setSubject] = useState<string>('All');
  const [q, setQ] = useState('');
  const [stars, setStars] = useState<Record<string, number>>({});
  useEffect(() => {
    if (me) setStars(loadStars(me.uid));
  }, [me]);
  // Start on the learner's own class; they can switch to any other.
  const shown = level ?? (me?.level && levels.includes(me.level as never) ? me.level : 'All');

  const list = useMemo(() => {
    const words = q.trim().toLowerCase();
    return CATALOG_LESSONS.filter(
      (l) =>
        (shown === 'All' || l.level === shown) &&
        (subject === 'All' || l.subject === subject || (subject === 'Stories' && !!l.story)) &&
        (!words || `${l.title} ${l.subject} ${l.level}`.toLowerCase().includes(words)),
    ).sort((a, b) => GHANA_LEVELS.indexOf(a.level as never) - GHANA_LEVELS.indexOf(b.level as never) || SUBJECTS.indexOf(a.subject) - SUBJECTS.indexOf(b.subject));
  }, [shown, subject, q]);

  if (!me) return null;
  const done = new Set(me.progress?.lessonsDone ?? []);
  const chip = (on: boolean) => `shrink-0 rounded-full border-2 px-4 py-1.5 font-bold transition ${on ? 'border-ink bg-ink text-white' : 'border-ink/15 bg-white hover:border-ink/40'}`;

  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle emoji="📖" title="All lessons" />
      <p className="-mt-3 mb-4 text-muted">
        {CATALOG_LESSONS.length} lessons for every class. Pick any lesson you want to learn.
      </p>

      <input className={`${inputCls} mb-3`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Search: fractions, plants, kente…" aria-label="Search lessons" />

      <div className="mb-2 flex gap-2 overflow-x-auto pb-1" data-testid="level-chips">
        {['All', ...levels].map((l) => (
          <button key={l} className={chip(shown === l)} onClick={() => setLevel(l)}>
            {l === 'All' ? 'All classes' : l}
            {l === me.level ? ' ⭐' : ''}
          </button>
        ))}
      </div>
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {['All', 'Stories', ...SUBJECTS].map((sub) => (
          <button key={sub} className={chip(subject === sub)} onClick={() => setSubject(sub)}>
            {sub === 'All' ? 'All subjects' : sub === 'Stories' ? '📖 Stories' : sub}
          </button>
        ))}
      </div>

      {list.length === 0 ? <p className="py-10 text-center text-muted">No lessons match. Try another class or subject.</p> : null}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="lesson-library">
        {list.map((l) => (
          <LessonCard key={l.id} l={l} done={done.has(l.id)} stars={stars[l.id] ?? 0} />
        ))}
      </div>
    </div>
  );
}

function LessonCard({ l, done, stars }: { l: Lesson; done: boolean; stars: number }) {
  return (
    <Link
      href={`/learn/lesson/?id=${l.id}`}
      className={`group relative flex min-h-56 flex-col overflow-hidden rounded-[30px] border-2 border-ink p-5 shadow-[0_6px_0_0_#142050] transition hover:-translate-y-1 ${SUBJECT_STYLE[l.subject] ?? 'bg-white'}`}
    >
      <div className="absolute -right-4 -bottom-6 text-[110px] opacity-25 transition group-hover:scale-110 group-hover:opacity-40">{l.emoji}</div>
      <div className="flex items-start justify-between">
        <span className="text-5xl">{l.emoji}</span>
        <span className="flex gap-1">
          {l.story ? <span className="rounded-full bg-plum px-3 py-1 text-xs font-bold text-white">📖 Story</span> : null}
          <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-ink">{l.level}</span>
        </span>
      </div>
      <div className="mt-3 font-display text-2xl leading-tight font-extrabold">{l.title}</div>
      <div className="mt-auto flex items-center justify-between pt-4">
        <span className="rounded-full bg-white/90 px-3 py-1 text-sm font-bold text-ink">
          {l.subject} · ⏱ {l.minutes} min
        </span>
        <span className="rounded-full border-2 border-ink bg-white px-3 py-1 font-display text-sm font-bold text-ink">
          {done ? `${'⭐'.repeat(stars) || '✓'} Again` : 'Start ▶'}
        </span>
      </div>
    </Link>
  );
}
