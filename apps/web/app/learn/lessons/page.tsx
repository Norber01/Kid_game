'use client';

import { CATALOG_LESSONS, SUBJECTS } from '@funpath/shared';
import Link from 'next/link';
import { useState } from 'react';
import { LearnerShell } from '@/components/shell';
import { Pill, SectionTitle } from '@/components/ui';
import { useLearner } from '@/lib/learner';

const SUBJECT_TONE: Record<string, string> = {
  Maths: 'bg-sky-soft',
  English: 'bg-tomato-soft',
  Science: 'bg-leaf-soft',
  ICT: 'bg-plum-soft',
  Business: 'bg-sun-soft',
  'Creative Arts': 'bg-white',
};

export default function Lessons() {
  const me = useLearner();
  const [subject, setSubject] = useState<string>('All');
  const done = new Set(me?.progress?.lessonsDone ?? []);
  const list = CATALOG_LESSONS.filter((l) => subject === 'All' || l.subject === subject);
  return (
    <LearnerShell>
      <div className="mx-auto max-w-6xl">
        <SectionTitle emoji="📚" title="Lessons">
          <Pill tone="leaf">
            {done.size} of {CATALOG_LESSONS.length} finished
          </Pill>
        </SectionTitle>
        <div className="mb-5 flex flex-wrap gap-2">
          {['All', ...SUBJECTS].map((s) => (
            <button key={s} onClick={() => setSubject(s)} className={`rounded-full border-2 px-4 py-1.5 font-bold ${subject === s ? 'border-ink bg-ink text-white' : 'border-ink/15 bg-white'}`}>
              {s}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((l) => {
            const activities = l.blocks.filter((b) => ['match', 'order', 'sort', 'fill', 'flashcards', 'check'].includes(b.type)).length;
            return (
              <Link
                key={l.id}
                href={`/learn/lesson/?id=${l.id}`}
                className={`group relative rounded-[26px] border-2 border-ink p-5 shadow-[0_4px_0_0_#142050] transition hover:-translate-y-1 ${SUBJECT_TONE[l.subject] ?? 'bg-white'}`}
              >
                {done.has(l.id) ? <span className="absolute top-4 right-4 rounded-full bg-leaf px-2 py-0.5 text-xs font-bold text-white">✓ Done</span> : null}
                <div className="text-5xl transition group-hover:scale-110">{l.emoji}</div>
                <div className="mt-3 font-display text-xl leading-tight font-bold">{l.title}</div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
                  <span className="rounded-full bg-white/80 px-2 py-0.5">{l.subject}</span>
                  <span className="rounded-full bg-white/80 px-2 py-0.5">{l.level}</span>
                  <span className="rounded-full bg-white/80 px-2 py-0.5">⏱ {l.minutes} min</span>
                  <span className="rounded-full bg-white/80 px-2 py-0.5">🎲 {activities} activities</span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </LearnerShell>
  );
}
