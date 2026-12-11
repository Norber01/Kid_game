'use client';

import { CATALOG_QUIZZES, type Quiz } from '@funpath/shared';
import Link from 'next/link';
import { useState } from 'react';
import { LearnerShell } from '@/components/shell';
import { Pill, Ring, SectionTitle } from '@/components/ui';
import { useLearner } from '@/lib/learner';
import { useList } from '@/lib/session';

const TONES = ['bg-sky-soft', 'bg-tomato-soft', 'bg-leaf-soft', 'bg-sun-soft', 'bg-plum-soft'];

export default function QuizArena() {
  return (
    <LearnerShell>
      <Arena />
    </LearnerShell>
  );
}

function Arena() {
  const me = useLearner();
  const quizzes = useList<Quiz>(me ? `orgs/${me.orgId}/quizzes` : null);
  const [subject, setSubject] = useState('All');
  // Only this child's class: the school's quizzes plus any starter quiz the school does not have a copy of yet.
  const all = [...(quizzes ?? []), ...CATALOG_QUIZZES.filter((c) => !(quizzes ?? []).some((q) => q.id === c.quiz.id)).map((c) => ({ id: c.quiz.id, data: c.quiz }))];
  const mine = me?.level ? all.filter((q) => q.data.level === me.level) : [];
  const subjects = ['All', ...new Set(mine.map((q) => q.data.subject))];
  const best = me?.progress?.quizBest ?? {};
  const list = mine.filter((q) => subject === 'All' || q.data.subject === subject);
  const avg = Object.values(best).length ? Math.round(Object.values(best).reduce((a, b) => a + b, 0) / Object.values(best).length) : 0;
  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle emoji="🎯" title={`Quiz Arena${me?.level ? ` · ${me.level}` : ''}`}>
        <div className="flex items-center gap-3 rounded-2xl border-2 border-ink bg-white px-4 py-2">
          <Ring value={avg} size={52} />
          <div>
            <div className="text-xs font-bold text-muted">YOUR AVERAGE BEST</div>
            <div className="font-display font-bold">{Object.keys(best).length} quizzes tried</div>
          </div>
        </div>
      </SectionTitle>
      <div className="mb-5 flex flex-wrap gap-2">
        {subjects.map((s) => (
          <button key={s} onClick={() => setSubject(s)} className={`rounded-full border-2 px-4 py-1.5 font-bold ${subject === s ? 'border-ink bg-ink text-white' : 'border-ink/15 bg-white'}`}>
            {s}
          </button>
        ))}
      </div>
      {quizzes && !mine.length ? (
        <p className="rounded-2xl border-2 border-dashed border-ink/30 bg-white p-6 text-center text-muted" data-testid="no-class-quizzes">
          {me?.level ? `No ${me.level} quizzes yet.` : 'You are not in a class yet. Ask your teacher to add you to one.'}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="quiz-list">
        {list.map((q, i) => {
          const b = best[q.id];
          return (
            <Link key={q.id} href={`/learn/quiz/?id=${q.id}`} className={`flex flex-col rounded-[26px] border-2 border-ink p-5 shadow-[0_4px_0_0_#142050] transition hover:-translate-y-1 ${TONES[i % TONES.length]}`}>
              <div className="flex items-start justify-between">
                <span className="text-5xl">{q.data.emoji}</span>
                {b !== undefined ? <Ring value={b} size={56} /> : <Pill tone="white">New!</Pill>}
              </div>
              <div className="mt-3 font-display text-xl font-bold">{q.data.title}</div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
                <span className="rounded-full bg-white/80 px-2 py-0.5">{q.data.subject}</span>
                <span className="rounded-full bg-white/80 px-2 py-0.5">{q.data.level}</span>
                <span className="rounded-full bg-white/80 px-2 py-0.5">{q.data.questions.length} questions</span>
                <span className="rounded-full bg-white/80 px-2 py-0.5">{q.data.timeLimit ? `⏱ ${Math.round(q.data.timeLimit / 60)} min` : '∞ no timer'}</span>
                {q.data.mode === 'exam' ? <span className="rounded-full bg-tomato px-2 py-0.5 text-white">Exam</span> : null}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
