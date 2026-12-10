'use client';

import type { EnrolmentDoc, ProgressDoc } from '@funpath/core';
import { BADGES, levelFor } from '@funpath/shared';
import { useState } from 'react';
import { TeacherShell } from '@/components/shell';
import { Card, Empty, inputCls, Pill, ProgressBar, SectionTitle, timeAgo } from '@/components/ui';
import { useData } from '@/lib/session';
import { useStaff } from '@/lib/staff';

export default function LearnersPage() {
  return (
    <TeacherShell>
      <Learners />
    </TeacherShell>
  );
}

interface Row {
  uid: string;
  name: string;
  classes: string[];
  p: ProgressDoc | null;
}

function Learners() {
  const s = useStaff();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'xp' | 'name' | 'quiz'>('xp');
  const rows = useData(
    async (b) => {
      if (!s) return [] as Row[];
      const map = new Map<string, Row>();
      for (const k of s.classes) {
        const roster = await b.list<EnrolmentDoc>(`orgs/${s.orgId}/classes/${k.id}/enrolments`, [['status', '==', 'active']]);
        for (const e of roster) {
          const r = map.get(e.id) ?? { uid: e.id, name: e.data.displayName, classes: [], p: null };
          r.classes.push(`${k.data.emoji} ${k.data.name}`);
          map.set(e.id, r);
        }
      }
      await Promise.all([...map.values()].map(async (r) => (r.p = await b.get<ProgressDoc>(`orgs/${s.orgId}/progress/${r.uid}`))));
      return [...map.values()];
    },
    [s?.classes.map((k) => k.id).join()],
  ).data;

  if (!s || !rows) return null;
  const avgQuiz = (p: ProgressDoc | null) => {
    const v = Object.values(p?.quizBest ?? {});
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const shown = rows
    .filter((r) => r.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name) : sort === 'quiz' ? (avgQuiz(b.p) ?? -1) - (avgQuiz(a.p) ?? -1) : (b.p?.xp ?? 0) - (a.p?.xp ?? 0),
    );
  const today = new Date().toISOString().slice(0, 10);
  const activeToday = rows.filter((r) => r.p?.streak.lastDay === today).length;
  const needHelp = rows.filter((r) => (avgQuiz(r.p) ?? 100) < 50);

  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle emoji="🧑🏾‍🎓" title="My learners" />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card className="text-center">
          <div className="font-display text-4xl font-extrabold">{rows.length}</div>
          <div className="text-sm text-muted">learners in your classes</div>
        </Card>
        <Card className="text-center" tone="leaf">
          <div className="font-display text-4xl font-extrabold">{activeToday}</div>
          <div className="text-sm">active today</div>
        </Card>
        <Card className="text-center" tone={needHelp.length ? 'tomato' : 'sky'}>
          <div className="font-display text-4xl font-extrabold">{needHelp.length}</div>
          <div className="text-sm">{needHelp.length ? `may need help: ${needHelp.map((r) => r.name).join(', ')}` : 'everyone is averaging 50%+ on quizzes'}</div>
        </Card>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input className={`${inputCls} max-w-xs`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Search by name" />
        <span className="text-sm font-bold text-muted">Sort:</span>
        {(['xp', 'quiz', 'name'] as const).map((k) => (
          <button key={k} onClick={() => setSort(k)} className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${sort === k ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white'}`}>
            {k === 'xp' ? 'XP' : k === 'quiz' ? 'Quiz average' : 'Name'}
          </button>
        ))}
      </div>
      {shown.length === 0 ? <Empty emoji="🔍" title="No learners found" /> : null}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {shown.map((r) => {
          const lvl = levelFor(r.p?.xp ?? 0);
          const quiz = avgQuiz(r.p);
          return (
            <Card key={r.uid} className="!p-4">
              <div className="flex items-center gap-3">
                <div className="grid h-12 w-12 place-items-center rounded-full border-2 border-ink bg-sun font-display text-xl font-bold">{r.name.slice(0, 1)}</div>
                <div className="flex-1">
                  <div className="font-display text-lg font-bold">{r.name}</div>
                  <div className="text-xs text-muted">{r.classes.join(' · ')}</div>
                </div>
                {r.p?.streak.lastDay === today ? <Pill tone="leaf">active</Pill> : null}
              </div>
              <div className="mt-3 flex items-center gap-2 text-sm">
                <b>Lv {lvl.level}</b>
                <div className="flex-1">
                  <ProgressBar value={lvl.into} max={lvl.needed} tone="sun" />
                </div>
                <span className="tabular-nums">{r.p?.xp ?? 0} XP</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-paper p-2">
                  <div className="font-display text-lg font-bold">{r.p?.lessonsDone.length ?? 0}</div>lessons
                </div>
                <div className={`rounded-xl p-2 ${quiz === null ? 'bg-paper' : quiz >= 80 ? 'bg-leaf-soft' : quiz >= 50 ? 'bg-sun-soft' : 'bg-tomato-soft'}`}>
                  <div className="font-display text-lg font-bold">{quiz === null ? '—' : `${quiz}%`}</div>quiz avg
                </div>
                <div className="rounded-xl bg-paper p-2">
                  <div className="font-display text-lg font-bold">{r.p?.streak.days ? `🔥${r.p.streak.days}` : '—'}</div>streak
                </div>
              </div>
              <div className="mt-3 flex min-h-7 flex-wrap gap-1">
                {(r.p?.badges ?? []).map((b) => {
                  const badge = BADGES.find((x) => x.id === b);
                  return (
                    <span key={b} title={badge?.name} className="text-xl">
                      {badge?.emoji ?? '🏅'}
                    </span>
                  );
                })}
              </div>
              {r.p ? <div className="mt-1 text-[11px] text-muted">Last update {timeAgo(r.p.updatedAt)}</div> : null}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
