'use client';

import type { EnrolmentDoc, ProjectDoc } from '@funpath/core';
import { GHANA_LEVELS, SUBJECTS } from '@funpath/shared';
import Link from 'next/link';
import { useState } from 'react';
import { TeacherShell } from '@/components/shell';
import { Button, Card, Empty, ErrorNote, Field, inputCls, Pill, SectionTitle, Toast } from '@/components/ui';
import { useData, useSession } from '@/lib/session';
import { attempt, isViewOnly, myCentres, useStaff } from '@/lib/staff';

export default function TeachHome() {
  return (
    <TeacherShell>
      <Classes />
    </TeacherShell>
  );
}

function Classes() {
  const s = useStaff();
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const counts = useData(
    async (b) => {
      if (!s) return {};
      const out: Record<string, { learners: number; toReview: number }> = {};
      for (const k of s.classes) {
        const [roster, projects] = await Promise.all([
          b.list<EnrolmentDoc>(`orgs/${s.orgId}/classes/${k.id}/enrolments`, [['status', '==', 'active']]),
          b.list<ProjectDoc>(`orgs/${s.orgId}/projects`, [['classId', '==', k.id], ['status', '==', 'submitted']]),
        ]);
        out[k.id] = { learners: roster.length, toReview: projects.length };
      }
      return out;
    },
    [s?.classes.map((k) => k.id).join()],
  ).data;

  if (!s) return null;
  const first = (s.me?.displayName ?? '').split(' ').slice(-1)[0];
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="mx-auto max-w-6xl">
      <div className="relative mb-8 overflow-hidden rounded-[30px] border-2 border-ink bg-ink p-6 text-white shadow-[0_6px_0_0_#14B8A6] md:p-8">
        <div className="absolute -top-6 -right-4 text-[140px] opacity-15">🏫</div>
        <div className="text-sm font-bold text-sun">{s.org?.name}</div>
        <h1 className="mt-1 font-display text-3xl font-extrabold md:text-4xl">
          {hello}, {first || 'teacher'} 👋🏾
        </h1>
        <p className="mt-2 max-w-xl text-white/80">
          You have {s.classes.length} {s.classes.length === 1 ? 'class' : 'classes'}.{' '}
          {counts && Object.values(counts).some((c) => c.toReview) ? `${Object.values(counts).reduce((n, c) => n + c.toReview, 0)} projects are waiting for your review.` : 'No projects waiting for review.'}
        </p>
      </div>

      <SectionTitle emoji="🏫" title="My classes">
        {isViewOnly(s) ? null : <Button onClick={() => setCreating((v) => !v)}>{creating ? 'Close' : '＋ New class'}</Button>}
      </SectionTitle>

      {creating ? <NewClass onDone={(m) => { setCreating(false); setToast(m); }} /> : null}

      {s.classes.length === 0 ? (
        <Empty emoji="🌱" title="No classes yet">
          {s.role === 'teacher' ? 'Create your first class, then share its join code with learners.' : isViewOnly(s) ? 'Teachers create classes. They show up here for you to view.' : 'Create a class for your teachers, or ask them to create one.'}
        </Empty>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {s.classes.map((k) => {
            const centre = s.centres.find((c) => c.id === k.data.centreId);
            const n = counts?.[k.id];
            return (
              <Link key={k.id} href={`/teach/class/?id=${k.id}`} className="group">
                <Card className="h-full transition group-hover:-translate-y-1">
                  <div className="flex items-start justify-between">
                    <span className="text-5xl transition group-hover:rotate-6">{k.data.emoji}</span>
                    <Pill tone="sky">{k.data.level}</Pill>
                  </div>
                  <div className="mt-3 font-display text-2xl font-bold">{k.data.name}</div>
                  <div className="text-sm text-muted">{centre?.data.name}</div>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {k.data.subjects.map((sub) => (
                      <Pill key={sub} tone="ink">{sub}</Pill>
                    ))}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t-2 border-dashed border-ink/15 pt-3 text-sm font-bold">
                    <span>🧑🏾‍🎓 {n?.learners ?? '…'} learners</span>
                    {n?.toReview ? <Pill tone="tomato">{n.toReview} to review</Pill> : <span className="text-muted">Code {k.data.joinCode}</span>}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function NewClass({ onDone }: { onDone: (msg: string) => void }) {
  const s = useStaff();
  const { backend } = useSession();
  const centres = s ? myCentres(s) : [];
  const [name, setName] = useState('');
  const [level, setLevel] = useState<string>('JHS1');
  const [centreId, setCentreId] = useState('');
  const [subjects, setSubjects] = useState<string[]>(['Maths']);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!s || !backend) return null;
  const centre = centreId || centres[0]?.id || '';

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await attempt(() => backend.call('createClass', { orgId: s.orgId, centreId: centre, name, level, subjects }), setError);
    setBusy(false);
    if (r) onDone(`Class created! Join code: ${r.joinCode}`);
  };

  return (
    <Card className="animate-pop mb-6" tone="sun">
      <h2 className="text-xl font-bold">New class</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-3">
        <Field label="Class name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="JHS1 Kingfishers" />
        </Field>
        <Field label="Level">
          <select className={inputCls} value={level} onChange={(e) => setLevel(e.target.value)}>
            {GHANA_LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Field>
        <Field label={`${s.org?.centreWord ?? 'Centre'}`.replace(/^./, (c) => c.toUpperCase())}>
          <select className={inputCls} value={centre} onChange={(e) => setCentreId(e.target.value)}>
            {centres.map((c) => (
              <option key={c.id} value={c.id}>
                {c.data.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="mt-4">
        <div className="mb-1 text-sm font-bold">Subjects</div>
        <div className="flex flex-wrap gap-2">
          {SUBJECTS.map((sub) => {
            const on = subjects.includes(sub);
            return (
              <button
                key={sub}
                type="button"
                onClick={() => setSubjects(on ? subjects.filter((x) => x !== sub) : [...subjects, sub])}
                className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${on ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white'}`}
              >
                {on ? '✓ ' : ''}
                {sub}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button tone="leaf" busy={busy} disabled={!name.trim() || !subjects.length || !centre} onClick={submit}>
          Create class
        </Button>
        <ErrorNote error={error} />
      </div>
    </Card>
  );
}
