'use client';

import type { AuditDoc, MemberDoc, RollupDoc } from '@funpath/core';
import { dayKey } from '@funpath/core';
import { planById } from '@funpath/shared';
import Link from 'next/link';
import { useState } from 'react';
import { AdminShell } from '@/components/shell';
import { Button, Card, Empty, ErrorNote, Pill, ProgressBar, Ring, SectionTitle, timeAgo, Toast } from '@/components/ui';
import { useData, useList, useSession } from '@/lib/session';
import { attempt, useStaff } from '@/lib/staff';

export default function AdminHome() {
  return (
    <AdminShell>
      <Overview />
    </AdminShell>
  );
}

const ACTION_LABEL: Record<string, string> = {
  'member.create.student': '🧑🏾‍🎓 Learner account created',
  'member.create.teacher': '👩🏾‍🏫 Teacher account created',
  'member.create.centreAdmin': '👩🏾‍💼 Centre admin created',
  'project.approve': '✅ Project approved for gallery',
  'project.changes': '🔁 Project sent back for changes',
  'gallery.hide': '🙈 Gallery item hidden',
  'class.archive': '📦 Class archived',
  'org.signup': '🎉 Organisation created',
};

function Overview() {
  const s = useStaff();
  const { backend } = useSession();
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const today = dayKey(Date.now());
  // Today's summary, or the most recent one if tonight's job has not run yet.
  const rollup = useData(
    async (b) => {
      if (!s) return null;
      const t = await b.get<RollupDoc>(`orgs/${s.orgId}/rollups/${today}`);
      if (t) return t;
      const all = await b.list<RollupDoc>(`orgs/${s.orgId}/rollups`);
      return all.sort((x, y) => y.data.day.localeCompare(x.data.day))[0]?.data ?? null;
    },
    [s?.orgId, today],
  ).data;
  const members = useList<MemberDoc>(s ? `orgs/${s.orgId}/members` : null);
  const auditLog = useList<AuditDoc>(s?.role === 'orgAdmin' ? 'auditLog' : null, s ? [['orgId', '==', s.orgId]] : []);

  if (!s) return null;
  const isOrg = s.role === 'orgAdmin';
  const word = s.org?.centreWord ?? 'centre';
  const centres = Object.entries(rollup?.centres ?? {}).filter(([id]) => isOrg || s.centreIds.includes(id));
  const learners = (members ?? []).filter((m) => m.data.role === 'student' && (isOrg || m.data.centreIds.some((c) => s.centreIds.includes(c))));
  const teachers = (members ?? []).filter((m) => m.data.role === 'teacher' && (isOrg || m.data.centreIds.some((c) => s.centreIds.includes(c))));
  const seats = s.org?.billing.seats ?? 0;
  const planName = planById(s.org?.billing.planId)?.name ?? 'current';
  const maxXp = Math.max(1, ...centres.map(([, c]) => (c.learners ? c.xp / c.learners : 0)));

  const refresh = async () => {
    if (!backend) return;
    setBusy(true);
    const r = await attempt(() => backend.call('refreshRollup', { orgId: s.orgId }), setError);
    setBusy(false);
    if (r) setToast('Numbers refreshed 📊');
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="relative mb-8 overflow-hidden rounded-[30px] border-2 border-ink bg-ink p-6 text-white shadow-[0_6px_0_0_#FFC83D] md:p-8">
        <div className="absolute -top-4 -right-2 text-[140px] opacity-15">📊</div>
        <div className="text-sm font-bold text-sun">{isOrg ? 'Organisation overview' : `${word.replace(/^./, (x) => x.toUpperCase())} overview`}</div>
        <h1 className="mt-1 font-display text-3xl font-extrabold md:text-4xl">{s.org?.name}</h1>
        <div className="mt-5 grid max-w-3xl grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { n: learners.length, l: 'learners' },
            { n: teachers.length, l: 'teachers' },
            { n: s.classes.length, l: 'classes' },
            { n: centres.reduce((a, [, c]) => a + c.activeToday, 0), l: 'active today' },
          ].map((x) => (
            <div key={x.l}>
              <div className="font-display text-4xl font-extrabold">{x.n}</div>
              <div className="text-xs text-white/70">{x.l}</div>
            </div>
          ))}
        </div>
        {isOrg && seats ? (
          <div className="mt-5 max-w-md">
            <div className="mb-1 flex justify-between text-xs text-white/70">
              <span>Learner places used on the {planName} plan</span>
              <span>
                {learners.length} / {seats}
              </span>
            </div>
            <ProgressBar value={learners.length} max={seats} tone="sun" />
          </div>
        ) : null}
      </div>

      <SectionTitle emoji="🏢" title={isOrg ? `Compare ${/(ch|sh|s|x)$/.test(word) ? `${word}es` : `${word}s`}` : `Your ${word}`}>
        <div className="flex items-center gap-2">
          {rollup ? <span className="text-xs text-muted">Summary from {rollup.day === today ? 'today' : rollup.day} · built {timeAgo(rollup.builtAt)}</span> : null}
          {isOrg ? (
            <Button size="sm" tone="white" busy={busy} onClick={refresh}>
              🔄 Refresh now
            </Button>
          ) : null}
        </div>
      </SectionTitle>
      <ErrorNote error={error} />
      <p className="-mt-3 mb-4 text-sm text-muted">These numbers come from a nightly summary, so the dashboard stays fast and cheap. {isOrg ? 'Refresh to rebuild it now.' : ''}</p>
      {!rollup ? (
        <Empty emoji="🌙" title="No summary for today yet">
          {isOrg ? 'Press “Refresh now” to build it.' : 'It is built every night. Your org admin can also refresh it.'}
        </Empty>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {centres.map(([id, c]) => {
            const xpPer = c.learners ? Math.round(c.xp / c.learners) : 0;
            return (
              <Card key={id}>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-display text-2xl font-bold">📍 {c.name}</div>
                    <div className="text-sm text-muted">
                      {c.learners} learners · {c.activeToday} active today
                    </div>
                  </div>
                  <Ring value={c.avgQuiz} size={70} />
                </div>
                <div className="mt-4 space-y-3 text-sm">
                  <div>
                    <div className="mb-1 flex justify-between font-bold">
                      <span>XP per learner</span>
                      <span>{xpPer}</span>
                    </div>
                    <ProgressBar value={xpPer} max={maxXp} tone="sun" />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between font-bold">
                      <span>Lessons finished</span>
                      <span>{c.lessons}</span>
                    </div>
                    <ProgressBar value={c.lessons} max={Math.max(1, ...centres.map(([, x]) => x.lessons))} tone="sky" />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between font-bold">
                      <span>Active today</span>
                      <span>
                        {c.activeToday}/{c.learners}
                      </span>
                    </div>
                    <ProgressBar value={c.activeToday} max={c.learners || 1} tone="leaf" />
                  </div>
                </div>
                <div className="mt-3 text-xs text-muted">Ring = average quiz score</div>
              </Card>
            );
          })}
        </div>
      )}

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="text-lg font-bold">🏫 Classes</h3>
          <div className="mt-2 divide-y divide-ink/10">
            {s.classes.map((k) => (
              <Link key={k.id} href={`/teach/class/?id=${k.id}`} className="flex items-center gap-3 py-2 text-sm hover:bg-paper">
                <span className="text-2xl">{k.data.emoji}</span>
                <span className="flex-1 font-bold">{k.data.name}</span>
                <span className="text-muted">{s.centres.find((c) => c.id === k.data.centreId)?.data.name}</span>
                <Pill tone="sky">{k.data.level}</Pill>
              </Link>
            ))}
          </div>
        </Card>
        {isOrg ? (
          <Card>
            <h3 className="text-lg font-bold">🧾 Recent activity (audit log)</h3>
            <p className="text-xs text-muted">Every sensitive action is written to a log nobody can edit.</p>
            <div className="mt-2 max-h-80 divide-y divide-ink/10 overflow-y-auto">
              {[...(auditLog ?? [])]
                .sort((a, b) => b.data.at - a.data.at)
                .slice(0, 30)
                .map((a) => {
                  const who = members?.find((m) => m.id === a.data.actorUid)?.data.displayName ?? 'System';
                  return (
                    <div key={a.id} className="flex items-center gap-2 py-2 text-sm">
                      <span className="flex-1">{ACTION_LABEL[a.data.action] ?? a.data.action}</span>
                      <span className="text-xs text-muted">
                        {who} · {timeAgo(a.data.at)}
                      </span>
                    </div>
                  );
                })}
            </div>
          </Card>
        ) : (
          <Card tone="sky">
            <h3 className="text-lg font-bold">👥 People</h3>
            <p className="mt-1 text-sm">Add teachers and learners for your {word}.</p>
            <Link href="/admin/people/" className="mt-3 inline-block font-bold underline">
              Open People →
            </Link>
          </Card>
        )}
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
