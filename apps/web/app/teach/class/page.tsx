'use client';

import type {
  AnnouncementDoc,
  AssignmentDoc,
  AttemptDoc,
  BizChallengeDoc,
  ClassDoc,
  DecisionDoc,
  Doc,
  EnrolmentDoc,
  MemberDoc,
  ProgressDoc,
  ProjectDoc,
  VentureDoc,
} from '@funpath/core';
import { CATALOG_LESSONS, CATALOG_QUIZZES, certificatesFor, DEFAULT_TEAM_GOAL, DEFAULT_TEAM_REWARD, GAMES, levelFor, type Quiz } from '@funpath/shared';
import { MEASURE_LABELS, netWorth, roundView } from '@funpath/sim';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { GamePreview } from '@/components/block-editor';
import { AddLearner } from '@/components/learner-accounts';
import { TeacherShell } from '@/components/shell';
import { SitePreview, type SiteData } from '@/components/site-builder';
import { Button, Card, Coins, dueLabel, Empty, ErrorNote, Field, inputCls, Pill, ProgressBar, Ring, timeAgo, Toast } from '@/components/ui';
import { useData, useDoc, useList, useParam, useSession } from '@/lib/session';
import { attempt, isViewOnly, useStaff } from '@/lib/staff';

export default function ClassPage() {
  return (
    <TeacherShell>
      <ClassView />
    </TeacherShell>
  );
}

const TABS = [
  { id: 'roster', label: 'Learners', emoji: '🧑🏾‍🎓' },
  { id: 'work', label: 'Assignments', emoji: '📌' },
  { id: 'results', label: 'Results', emoji: '📈' },
  { id: 'business', label: 'Business World', emoji: '🍅' },
  { id: 'projects', label: 'Projects', emoji: '🛠️' },
  { id: 'news', label: 'Announcements', emoji: '📣' },
] as const;
type Tab = (typeof TABS)[number]['id'];

interface Ctx {
  orgId: string;
  classId: string;
  cls: ClassDoc;
  toast: (m: string) => void;
  /** A school's boss: sees everything, changes nothing. */
  viewOnly: boolean;
}

function ClassView() {
  const s = useStaff();
  const classId = useParam('id');
  const cls = useDoc<ClassDoc>(s && classId ? `orgs/${s.orgId}/classes/${classId}` : null);
  const [tab, setTab] = useState<Tab>('roster');
  const [toast, setToast] = useState<string | null>(null);
  if (!s || !classId) return null;
  if (cls === null) return <Empty emoji="🔍" title="Class not found">It may have been archived.</Empty>;
  if (!cls) return null;
  const centre = s.centres.find((c) => c.id === cls.centreId);
  const viewOnly = isViewOnly(s);
  const ctx: Ctx = { orgId: s.orgId, classId, cls, toast: setToast, viewOnly };

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/teach/" className="text-sm font-bold text-muted hover:underline">
        ← All classes
      </Link>
      <div className="mt-2 mb-6 flex flex-wrap items-center gap-4">
        <span className="animate-float text-6xl">{cls.emoji}</span>
        <div className="flex-1">
          <h1 className="text-3xl font-extrabold md:text-4xl">{cls.name}</h1>
          <div className="text-muted">
            {cls.level} · {centre?.data.name} · {cls.subjects.join(', ')}
          </div>
        </div>
        <div className="rounded-2xl border-2 border-ink bg-sun px-4 py-2 text-center shadow-[0_4px_0_0_#142050]">
          <div className="text-[10px] font-extrabold tracking-widest">JOIN CODE</div>
          <div className="font-mono text-2xl font-extrabold tracking-[0.2em]">{cls.joinCode}</div>
        </div>
      </div>

      <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {TABS.filter((t) => !viewOnly || t.id !== 'business').map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-2xl border-2 px-4 py-2 font-bold transition ${tab === t.id ? 'border-ink bg-ink text-white' : 'border-ink/15 bg-white hover:border-ink/40'}`}
          >
            {t.emoji} {t.label}
          </button>
        ))}
      </div>

      {viewOnly ? (
        <p className="mb-4 rounded-2xl border-2 border-sky/30 bg-sky-soft px-4 py-2 text-sm font-bold" data-testid="view-only">
          👀 View only. The class teacher adds students, sets work and posts news.
        </p>
      ) : null}
      <TeamGoalCard c={ctx} />
      {tab === 'roster' ? <Roster c={ctx} /> : null}
      {tab === 'work' ? <Assignments c={ctx} /> : null}
      {tab === 'results' ? <Results c={ctx} /> : null}
      {tab === 'business' ? <Business c={ctx} /> : null}
      {tab === 'projects' ? <Projects c={ctx} /> : null}
      {tab === 'news' ? <News c={ctx} /> : null}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ roster */

function Roster({ c }: { c: Ctx }) {
  const [adding, setAdding] = useState(false);
  const s = useStaff();
  const rows = useData(
    async (b) => {
      const roster = await b.list<EnrolmentDoc>(`orgs/${c.orgId}/classes/${c.classId}/enrolments`, [['status', '==', 'active']]);
      const withProgress = await Promise.all(
        roster.map(async (e) => ({
          e,
          p: await b.get<ProgressDoc>(`orgs/${c.orgId}/progress/${e.id}`),
          m: await b.get<MemberDoc>(`orgs/${c.orgId}/members/${e.id}`).catch(() => null),
        })),
      );
      return withProgress.sort((a, b) => (b.p?.xp ?? 0) - (a.p?.xp ?? 0));
    },
    [c.classId],
  ).data;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">
          Add a learner with just their name. They sign in as 🎒 Student with the student code{' '}
          <b className="font-mono text-ink" data-testid="class-student-code">
            {s?.studentCode ?? '…'}
          </b>{' '}
          and their name.
        </p>
        {c.viewOnly ? null : <Button onClick={() => setAdding((v) => !v)}>{adding ? 'Close' : '＋ Add learner'}</Button>}
      </div>
      {adding ? <AddLearner centreId={c.cls.centreId} level={c.cls.level} classId={c.classId} title={`Add a learner to ${c.cls.name}`} /> : null}
      {rows && rows.length === 0 ? <Empty emoji="🪑" title="No learners yet">Add learners above: a name is all you need.</Empty> : null}
      <div className="overflow-x-auto rounded-[22px] border-2 border-ink bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-sun-soft text-xs tracking-wider uppercase">
            <tr>
              <th className="px-4 py-3">Learner</th>
              <th className="px-4 py-3">Level</th>
              <th className="px-4 py-3">XP</th>
              <th className="px-4 py-3">Lessons</th>
              <th className="px-4 py-3">Streak</th>
              <th className="px-4 py-3">Badges</th>
              <th className="px-4 py-3">Certificates</th>
              <th className="px-4 py-3">Joined</th>
              <th className="px-4 py-3">Signs in as</th>
            </tr>
          </thead>
          <tbody>
            {rows?.map(({ e, p, m }) => {
              const lvl = levelFor(p?.xp ?? 0);
              const active = p?.streak.lastDay === today;
              return (
                <tr key={e.id} className="border-t border-ink/10">
                  <td className="px-4 py-3 font-bold">
                    <span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${active ? 'bg-leaf' : 'bg-ink/15'}`} title={active ? 'Active today' : 'Not active today'} />
                    {e.data.displayName}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{lvl.level}</span>
                      <div className="w-20">
                        <ProgressBar value={lvl.into} max={lvl.needed} tone="sun" />
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-bold tabular-nums">{p?.xp ?? 0}</td>
                  <td className="px-4 py-3 tabular-nums">{p?.lessonsDone.length ?? 0}</td>
                  <td className="px-4 py-3">{p?.streak.days ? `🔥 ${p.streak.days}` : '—'}</td>
                  <td className="px-4 py-3">{p?.badges.length ? p.badges.length : '—'}</td>
                  <td className="px-4 py-3">
                    {certificatesFor(p?.lessonsDone ?? []).map((cert) => (
                      <Link key={cert.id} href={`/certificate/?id=${cert.id}&learner=${e.id}`} className="mr-1 inline-block rounded-full bg-sun-soft px-2 py-0.5 text-xs font-bold hover:bg-sun" title="Open to print">
                        🏆 {cert.level} {cert.subject === 'All subjects' ? 'all' : cert.subject}
                      </Link>
                    ))}
                    {certificatesFor(p?.lessonsDone ?? []).length ? null : '—'}
                  </td>
                  <td className="px-4 py-3 text-muted">{e.data.via === 'code' ? '🔑 code' : '👩🏾‍🏫 added'}</td>
                  <td className="px-4 py-3 font-mono text-xs">{m?.username ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- team goal */

/** The whole class fills one XP bar together; the teacher picks the goal and the reward. */
function TeamGoalCard({ c }: { c: Ctx }) {
  const { backend } = useSession();
  const team = c.cls.team;
  const [editing, setEditing] = useState(false);
  const [goal, setGoal] = useState(String(team?.goal ?? DEFAULT_TEAM_GOAL));
  const [reward, setReward] = useState(team?.reward ?? DEFAULT_TEAM_REWARD);
  const [error, setError] = useState<string | null>(null);
  const xp = team?.xp ?? 0;
  const target = team?.goal ?? DEFAULT_TEAM_GOAL;
  const save = async () => {
    setError(null);
    try {
      await backend!.call('setTeamGoal', { orgId: c.orgId, classId: c.classId, goal: Number(goal), reward });
      setEditing(false);
      c.toast('New team goal set. The count starts again from 0.');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="mb-6 rounded-[22px] border-2 border-ink bg-leaf-soft p-4" data-testid="team-goal">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-3xl">{team?.reachedAt ? '🎉' : '🤝'}</span>
        <div className="min-w-0 flex-1">
          <div className="font-display text-lg font-bold">
            Team goal: {Math.min(xp, target)} / {target} XP · {team?.reward ?? DEFAULT_TEAM_REWARD}
          </div>
          <div className="text-sm text-muted">
            {team?.reachedAt ? 'Reached! Time for the reward. Set a new goal when you are ready.' : 'Every learner’s XP fills this bar together. No ranking, no one left behind.'}
          </div>
        </div>
        {c.viewOnly ? null : (
          <Button tone="white" size="sm" onClick={() => setEditing(!editing)}>
            {editing ? 'Close' : team?.reachedAt ? '🎯 New goal' : '✏️ Change goal'}
          </Button>
        )}
      </div>
      <div className="mt-3">
        <ProgressBar value={xp} max={target} tone="leaf" />
      </div>
      {editing ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-[140px_1fr_auto]">
          <input className={inputCls} type="number" min={50} step={50} value={goal} onChange={(e) => setGoal(e.target.value)} aria-label="Goal in XP" />
          <input className={inputCls} maxLength={80} value={reward} onChange={(e) => setReward(e.target.value)} aria-label="Reward" placeholder="e.g. Football on Friday ⚽" />
          <Button onClick={save}>Start goal</Button>
          <div className="sm:col-span-3">
            <ErrorNote error={error} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------- assignments */

function Assignments({ c }: { c: Ctx }) {
  const { backend } = useSession();
  const list = useList<AssignmentDoc>(`orgs/${c.orgId}/classes/${c.classId}/assignments`);
  const quizzes = useList<Quiz>(`orgs/${c.orgId}/quizzes`);
  const [type, setType] = useState<AssignmentDoc['type']>('lesson');
  const [refId, setRefId] = useState('');
  const [days, setDays] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const options = useMemo(() => {
    if (type === 'lesson') return [...CATALOG_LESSONS].sort((x, y) => Number(y.level === c.cls.level) - Number(x.level === c.cls.level)).map((l) => ({ id: l.id, title: l.title, emoji: l.emoji, tag: `${l.subject} · ${l.level}` }));
    if (type === 'quiz') {
      const all = [...(quizzes ?? []).map((q) => q.data), ...CATALOG_QUIZZES.map((q) => q.quiz).filter((c) => !(quizzes ?? []).some((q) => q.id === c.id))];
      return all
        .sort((x, y) => Number(y.level === c.cls.level) - Number(x.level === c.cls.level))
        .map((q) => ({ id: q.id, title: q.title, emoji: q.emoji, tag: `${q.subject} · ${q.level} · ${q.questions.length} questions` }));
    }
    if (type === 'game') return GAMES.map((g) => ({ id: g.id, title: g.name, emoji: g.emoji, tag: g.subject }));
    if (type === 'business') return [{ id: 'business', title: 'Play this week in Business World', emoji: '🍅', tag: 'Business' }];
    return [{ id: 'studio', title: 'Build and share a project', emoji: '🛠️', tag: 'Create Studio' }];
  }, [type, quizzes, c.cls.level]);
  const chosen = options.find((o) => o.id === refId) ?? options[0];

  const add = async () => {
    if (!backend || !chosen) return;
    setBusy(true);
    setError(null);
    const due = new Date();
    due.setDate(due.getDate() + days);
    due.setHours(17, 0, 0, 0);
    const r = await attempt(
      () => backend.call('createAssignment', { orgId: c.orgId, classId: c.classId, type, refId: chosen.id, title: chosen.title, emoji: chosen.emoji, dueAt: due.getTime() }),
      setError,
    );
    setBusy(false);
    if (r) c.toast('Assignment set 📌');
  };

  const sorted = [...(list ?? [])].sort((a, b) => b.data.dueAt - a.data.dueAt);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      {c.viewOnly ? null : (
      <Card tone="sun">
          <h2 className="text-xl font-bold">Set new work</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {(['lesson', 'quiz', 'game', 'business', 'project'] as const).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setType(t);
                  setRefId('');
                }}
                className={`rounded-full border-2 px-3 py-1 text-sm font-bold capitalize ${type === t ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white'}`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {options.map((o) => (
              <button
                key={o.id}
                onClick={() => setRefId(o.id)}
                className={`flex w-full items-center gap-3 rounded-xl border-2 p-2 text-left ${chosen?.id === o.id ? 'border-ink bg-white shadow-[0_3px_0_0_#142050]' : 'border-transparent bg-white/60 hover:bg-white'}`}
              >
                <span className="text-2xl">{o.emoji}</span>
                <span className="flex-1">
                  <span className="block font-bold">{o.title}</span>
                  <span className="text-xs text-muted">{o.tag}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <Field label="Due in">
              <select className={inputCls} value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {[1, 2, 3, 5, 7, 14].map((d) => (
                  <option key={d} value={d}>
                    {d} {d === 1 ? 'day' : 'days'}
                  </option>
                ))}
              </select>
            </Field>
            <Button tone="leaf" busy={busy} onClick={add} disabled={!chosen}>
              Assign to {c.cls.name}
            </Button>
          </div>
          <div className="mt-2">
            <ErrorNote error={error} />
          </div>
        </Card>
      )}
      <div>
        <h2 className="mb-3 text-xl font-bold">Set work</h2>
        {sorted.length === 0 ? <Empty emoji="📭" title="Nothing set yet" /> : null}
        <div className="space-y-2">
          {sorted.map((a) => (
            <Card key={a.id} className="flex items-center gap-3 !p-3">
              <span className="text-3xl">{a.data.emoji}</span>
              <div className="flex-1">
                <div className="font-bold">{a.data.title}</div>
                <div className="text-xs text-muted capitalize">
                  {a.data.type} · set {timeAgo(a.data.createdAt)}
                </div>
              </div>
              <Pill tone={a.data.dueAt < Date.now() ? 'ink' : 'sky'}>{dueLabel(a.data.dueAt)}</Pill>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- results */

function Results({ c }: { c: Ctx }) {
  const results = useList<AttemptDoc>(`orgs/${c.orgId}/classes/${c.classId}/results`);
  const quizzes = useList<Quiz>(`orgs/${c.orgId}/quizzes`);
  const quizTitle = (id: string) => quizzes?.find((q) => q.id === id)?.data;
  const graded = (results ?? []).filter((r) => r.data.status === 'graded');

  const byQuiz = useMemo(() => {
    const m = new Map<string, { best: Map<string, number>; names: Map<string, string> }>();
    for (const r of graded.filter((x) => x.data.kind === 'quiz')) {
      const e = m.get(r.data.refId) ?? { best: new Map(), names: new Map() };
      e.best.set(r.data.uid, Math.max(e.best.get(r.data.uid) ?? 0, r.data.percent ?? 0));
      e.names.set(r.data.uid, r.data.displayName);
      m.set(r.data.refId, e);
    }
    return [...m.entries()];
  }, [graded]);

  if (!results) return null;
  if (!graded.length) return <Empty emoji="📈" title="No results yet">Quiz, lesson and game results appear here as learners finish them.</Empty>;

  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
  const quizAvg = avg(graded.filter((r) => r.data.kind === 'quiz').map((r) => r.data.percent ?? 0));
  const lessons = graded.filter((r) => r.data.kind === 'lesson').length;
  const games = graded.filter((r) => r.data.kind === 'game').length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="flex items-center gap-4">
          <Ring value={quizAvg} size={72} />
          <div>
            <div className="font-display text-lg font-bold">Average quiz score</div>
            <div className="text-sm text-muted">across all attempts</div>
          </div>
        </Card>
        <Card className="flex items-center gap-4">
          <div className="text-5xl">📚</div>
          <div>
            <div className="font-display text-3xl font-bold">{lessons}</div>
            <div className="text-sm text-muted">lessons finished</div>
          </div>
        </Card>
        <Card className="flex items-center gap-4">
          <div className="text-5xl">🎮</div>
          <div>
            <div className="font-display text-3xl font-bold">{games}</div>
            <div className="text-sm text-muted">games played (server-checked)</div>
          </div>
        </Card>
      </div>

      {byQuiz.map(([quizId, e]) => {
        const q = quizTitle(quizId);
        const rows = [...e.best.entries()].sort((a, b) => b[1] - a[1]);
        const struggling = rows.filter(([, p]) => p < 50).length;
        return (
          <Card key={quizId}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-3xl">{q?.emoji ?? '🎯'}</span>
              <div className="flex-1">
                <div className="font-display text-xl font-bold">{q?.title ?? quizId}</div>
                <div className="text-xs text-muted">Best score per learner · class average {avg(rows.map(([, p]) => p))}%</div>
              </div>
              {struggling ? <Pill tone="tomato">⚠️ {struggling} below 50%</Pill> : <Pill tone="leaf">Everyone 50%+</Pill>}
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map(([uid, p]) => (
                <div key={uid} className="flex items-center gap-3 rounded-xl bg-paper px-3 py-2">
                  <span className="w-24 truncate font-bold">{e.names.get(uid)}</span>
                  <div className="flex-1">
                    <ProgressBar value={p} max={100} tone={p >= 80 ? 'leaf' : p >= 50 ? 'sun' : 'tomato'} />
                  </div>
                  <span className="w-10 text-right font-bold tabular-nums">{p}%</span>
                </div>
              ))}
            </div>
          </Card>
        );
      })}

      <Card>
        <h3 className="text-lg font-bold">Latest activity</h3>
        <div className="mt-2 divide-y divide-ink/10">
          {[...graded]
            .sort((a, b) => (b.data.submittedAt ?? 0) - (a.data.submittedAt ?? 0))
            .slice(0, 12)
            .map((r) => {
              const label =
                r.data.kind === 'quiz'
                  ? quizTitle(r.data.refId)?.title ?? 'Quiz'
                  : r.data.kind === 'lesson'
                    ? CATALOG_LESSONS.find((l) => l.id === r.data.refId)?.title ?? 'Lesson'
                    : GAMES.find((g) => g.id === r.data.refId)?.name ?? 'Game';
              const emoji = r.data.kind === 'quiz' ? '🎯' : r.data.kind === 'lesson' ? '📚' : '🎮';
              return (
                <div key={r.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="text-xl">{emoji}</span>
                  <span className="flex-1">
                    <b>{r.data.displayName}</b> · {label}
                  </span>
                  <span className="font-bold tabular-nums">{r.data.kind === 'game' ? `${r.data.score} pts` : `${r.data.percent}%`}</span>
                  <span className="w-20 text-right text-xs text-muted">{timeAgo(r.data.submittedAt ?? r.data.startedAt)}</span>
                </div>
              );
            })}
        </div>
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------------- business */

function Business({ c }: { c: Ctx }) {
  const challenges = useList<BizChallengeDoc>(`orgs/${c.orgId}/bizChallenges`, [['classId', '==', c.classId]]);
  const [creating, setCreating] = useState(false);
  if (!challenges) return null;
  const latest = [...challenges].sort((a, b) => b.data.createdAt - a.data.createdAt)[0];

  return (
    <div className="space-y-6">
      {latest && !creating ? (
        <ChallengeControl c={c} ch={latest} onNew={() => setCreating(true)} />
      ) : (
        <NewChallenge c={c} onDone={() => setCreating(false)} canCancel={!!latest} />
      )}
    </div>
  );
}

function NewChallenge({ c, onDone, canCancel }: { c: Ctx; onDone: () => void; canCancel: boolean }) {
  const { backend } = useSession();
  const [title, setTitle] = useState('Tomato Traders');
  const [rounds, setRounds] = useState(8);
  const [coins, setCoins] = useState(100);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    if (!backend) return;
    setBusy(true);
    const r = await attempt(() => backend.call('createBizChallenge', { orgId: c.orgId, classId: c.classId, title, rounds, startingCoins: coins }), setError);
    setBusy(false);
    if (r) {
      c.toast('Challenge started! Every learner has a tomato business 🍅');
      onDone();
    }
  };
  return (
    <Card className="relative overflow-hidden" tone="tomato">
      <div className="absolute -right-4 -bottom-8 text-[140px] opacity-20">🍅</div>
      <h2 className="text-2xl font-bold text-ink">Start a Business World challenge</h2>
      <p className="mt-1 max-w-2xl text-ink/80">
        Every learner runs a tomato stall: buy crates from a farm, choose storage, pick a market, set a price. You close each week and the server works out sales for
        everyone at once with the same market news.
      </p>
      <div className="mt-4 grid max-w-2xl gap-4 text-ink sm:grid-cols-3">
        <Field label="Challenge name">
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Weeks">
          <select className={inputCls} value={rounds} onChange={(e) => setRounds(Number(e.target.value))}>
            {[6, 7, 8, 9, 10].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Field>
        <Field label="Starting coins">
          <select className={inputCls} value={coins} onChange={(e) => setCoins(Number(e.target.value))}>
            {[50, 100, 150, 200].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button tone="leaf" busy={busy} onClick={start}>
          🚀 Start challenge
        </Button>
        {canCancel ? (
          <Button tone="white" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
        <ErrorNote error={error} />
      </div>
    </Card>
  );
}

function ChallengeControl({ c, ch, onNew }: { c: Ctx; ch: Doc<BizChallengeDoc>; onNew: () => void }) {
  const { backend } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [audit, setAudit] = useState<boolean | null>(null);
  const cfg = ch.data.config;
  const finished = ch.data.status === 'finished';
  const view = useMemo(() => (finished ? null : roundView(cfg, ch.data.round)), [cfg, ch.data.round, finished]);

  const ventures = useData(
    async (b) => {
      const vs = await b.list<VentureDoc>(`orgs/${c.orgId}/bizChallenges/${ch.id}/ventures`);
      return Promise.all(
        vs.map(async (v) => ({ v, d: finished ? null : await b.get<DecisionDoc>(`orgs/${c.orgId}/bizChallenges/${ch.id}/ventures/${v.id}/decisions/${ch.data.round}`) })),
      );
    },
    [ch.id, ch.data.round],
  ).data;
  const submitted = ventures?.filter((x) => x.d).length ?? 0;
  const total = ventures?.length ?? 0;

  const advance = async () => {
    if (!backend) return;
    setBusy(true);
    setError(null);
    const r = await attempt(() => backend.call('advanceRound', { orgId: c.orgId, challengeId: ch.id, expectedRound: ch.data.round }), setError);
    setBusy(false);
    if (r && !r.alreadyDone) c.toast(r.status === 'finished' ? '🏁 Challenge finished! Reflections are ready.' : `Week ${ch.data.round} closed. ${r.submitted}/${r.resolved} learners decided.`);
  };
  const runAudit = async () => {
    if (!backend) return;
    const r = await attempt(() => backend.call('auditVentures', { orgId: c.orgId, challengeId: ch.id }), setError);
    if (r) setAudit(r.ok);
  };
  const focused = ventures?.find((x) => x.v.id === focus)?.v.data;

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-[28px] border-2 border-ink bg-ink p-6 text-white shadow-[0_6px_0_0_#FF7A1A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold tracking-wider text-sun">🍅 {ch.data.title.toUpperCase()}</div>
            <Pill tone={finished ? 'leaf' : 'sun'}>{finished ? '🏁 Finished' : `Week ${ch.data.round} of ${cfg.rounds}`}</Pill>
          </div>
          <div className="mt-3 flex gap-1">
            {Array.from({ length: cfg.rounds }, (_, i) => (
              <div key={i} className={`h-2.5 flex-1 rounded-full ${i + 1 < ch.data.round ? 'bg-teal' : i + 1 === ch.data.round ? 'animate-pulse bg-sun' : 'bg-white/15'}`} />
            ))}
          </div>
          {view ? (
            <>
              <div className="mt-5 text-xs font-bold text-white/60">THIS WEEK&apos;S NEWS (learners see it too)</div>
              {view.events.length ? (
                view.events.map((e) => (
                  <div key={e.id} className="mt-1 font-display text-xl font-bold">
                    {e.icon} {e.headline}
                  </div>
                ))
              ) : (
                <div className="mt-1 font-display text-xl font-bold">☀️ A calm, normal week</div>
              )}
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <div>
                  <div className="font-display text-4xl font-extrabold">
                    {submitted}
                    <span className="text-white/40">/{total}</span>
                  </div>
                  <div className="text-xs text-white/70">decisions in</div>
                </div>
                <div className="flex-1">
                  <ProgressBar value={submitted} max={total || 1} tone="leaf" />
                  <div className="mt-1 text-xs text-white/70">Learners who have not decided keep last week&apos;s plan with no new stock bought.</div>
                </div>
              </div>
              <Button tone="sun" size="lg" className="mt-5" busy={busy} onClick={advance}>
                ⏭️ Close week {ch.data.round} and work out sales
              </Button>
            </>
          ) : (
            <div className="mt-5">
              <p className="text-white/80">All weeks are played. Learners can read their reflection and income statement in Business World.</p>
              <Button tone="sun" className="mt-4" onClick={onNew}>
                ＋ Start a new challenge
              </Button>
            </div>
          )}
          <div className="mt-3">
            <ErrorNote error={error} />
          </div>
        </div>

        <Card>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold">🏆 Leaderboard</h3>
            <span className="text-xs text-muted">score 0–100, scaled in class</span>
          </div>
          <div className="mt-2 space-y-1">
            {ch.data.leaderboard.map((row) => (
              <button
                key={row.ventureId}
                onClick={() => setFocus(row.ventureId === focus ? null : row.ventureId)}
                className={`flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm ${focus === row.ventureId ? 'bg-sun-soft' : 'hover:bg-paper'}`}
              >
                <span className="w-7 text-center font-display font-bold">{row.rank <= 3 ? ['🥇', '🥈', '🥉'][row.rank - 1] : row.rank}</span>
                <span className="flex-1 font-bold">{row.displayName}</span>
                <Coins units={row.cash} className="text-xs" />
                <span className="w-10 text-right font-display font-bold">{row.total}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 border-t-2 border-dashed border-ink/10 pt-3 text-sm">
            <Button size="sm" tone="white" onClick={runAudit}>
              🧾 Check every ledger
            </Button>
            {audit === null ? null : audit ? <Pill tone="leaf">✓ All ledgers add up</Pill> : <Pill tone="tomato">Mismatch found</Pill>}
          </div>
        </Card>
      </div>

      {!finished && ventures ? (
        <Card>
          <h3 className="text-lg font-bold">Who has decided this week?</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {ventures.map(({ v, d }) => (
              <div key={v.id} className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm ${d ? 'border-leaf bg-leaf-soft' : 'border-dashed border-ink/20'}`}>
                <span>{d ? '✅' : '⏳'}</span>
                <span className="flex-1 font-bold">{v.data.displayName}</span>
                {d ? <span className="text-xs text-muted">{d.decision.buyQty} crates</span> : null}
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {focused ? (
        <Card className="animate-pop">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xl font-bold">{focused.displayName}&apos;s business</h3>
            <div className="flex gap-4 text-sm">
              <span>
                Cash <Coins units={focused.state.cash} />
              </span>
              <span>
                Net worth <Coins units={netWorth(focused.state)} />
              </span>
              <span>📦 {focused.state.stock} crates</span>
            </div>
          </div>
          {focused.score ? (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {(Object.keys(MEASURE_LABELS) as (keyof typeof MEASURE_LABELS)[]).map((k) => {
                const m = focused.score!.measures[k];
                return (
                  <div key={k} className="rounded-xl bg-paper p-3">
                    <div className="flex items-center justify-between text-sm font-bold">
                      <span>{MEASURE_LABELS[k]}</span>
                      <span>{Math.round(m.scaled)}</span>
                    </div>
                    <div className="mt-1">
                      <ProgressBar value={m.scaled} max={100} tone={m.scaled >= 70 ? 'leaf' : m.scaled >= 40 ? 'sun' : 'tomato'} />
                    </div>
                    <div className="mt-1 text-xs text-muted">{m.sentence}</div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}

/* ---------------------------------------------------------------- projects */

function Projects({ c }: { c: Ctx }) {
  const { backend } = useSession();
  const projects = useList<ProjectDoc>(`orgs/${c.orgId}/projects`, [['classId', '==', c.classId]]);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!projects) return null;
  const queue = projects.filter((p) => p.data.status === 'submitted');
  const others = projects.filter((p) => p.data.status !== 'submitted' && p.data.status !== 'draft');

  const review = async (id: string, approve: boolean) => {
    if (!backend) return;
    setBusy(id);
    setError(null);
    const r = await attempt(() => backend.call('reviewProject', { orgId: c.orgId, projectId: id, approve, feedback: feedback[id] ?? '' }), setError);
    setBusy(null);
    if (r) c.toast(approve ? '🎉 Approved and added to the gallery' : 'Sent back with your feedback');
  };

  const removePhoto = async (id: string, section: number) => {
    if (!backend) return;
    setError(null);
    const r = await attempt(() => backend.call('removeProjectPhoto', { orgId: c.orgId, projectId: id, section }), setError);
    if (r) c.toast('🗑️ Photo removed. The learner has been told.');
  };

  return (
    <div className="space-y-6">
      <p className="text-muted">
        Projects reach the gallery only after you approve them. You can remove a single photo with its 🗑️ button. The gallery shows a fun nickname (like &ldquo;Swift Lion&rdquo;), never the learner&apos;s name. Check there is no
        personal information before you approve.
      </p>
      <ErrorNote error={error} />
      {queue.length === 0 ? <Empty emoji="✨" title="Nothing waiting for review" /> : null}
      {queue.map((p) => {
        const data = p.data.data as { program?: unknown } & SiteData;
        return (
          <Card key={p.id} className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
            <div>
              {p.data.type === 'game' ? (
                <GamePreview program={data.program} />
              ) : (
                <SitePreview
                  site={data}
                  compact
                  onRemovePhoto={c.viewOnly ? undefined : (section) => removePhoto(p.id, section)}
                />
              )}
            </div>
            <div className="flex flex-col">
              <Pill tone="sky">{p.data.type === 'game' ? '🎮 Game' : '🌐 Website'} · waiting for you</Pill>
              <div className="mt-2 font-display text-2xl font-bold">{p.data.title}</div>
              <div className="text-sm text-muted">
                by <b className="text-ink">{p.data.ownerName}</b> · gallery name <b className="text-plum">{p.data.pseudonym}</b> · {timeAgo(p.data.updatedAt)}
              </div>
              {c.viewOnly ? null : (<>
              <Field label="Feedback for the learner">
                <textarea
                  className={`${inputCls} mt-3 min-h-24`}
                  value={feedback[p.id] ?? ''}
                  onChange={(e) => setFeedback({ ...feedback, [p.id]: e.target.value })}
                  placeholder="Great colours! Could you add one more fact about the lake?"
                />
              </Field>
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <Button tone="leaf" busy={busy === p.id} onClick={() => review(p.id, true)}>
                  ✅ Approve for gallery
                </Button>
                <Button tone="white" disabled={busy === p.id} onClick={() => review(p.id, false)}>
                  🔁 Ask for changes
                </Button>
              </div>
              </>)}
            </div>
          </Card>
        );
      })}
      {others.length ? (
        <Card>
          <h3 className="text-lg font-bold">Reviewed</h3>
          <div className="mt-2 divide-y divide-ink/10">
            {others.map((p) => (
              <div key={p.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="text-xl">{p.data.type === 'game' ? '🎮' : '🌐'}</span>
                <span className="flex-1">
                  <b>{p.data.title}</b> · {p.data.ownerName}
                </span>
                <Pill tone={p.data.status === 'approved' ? 'leaf' : 'tomato'}>{p.data.status === 'approved' ? '✅ In gallery' : '🔁 Changes asked'}</Pill>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------ announcements */

function News({ c }: { c: Ctx }) {
  const { backend } = useSession();
  const list = useList<AnnouncementDoc>(`orgs/${c.orgId}/classes/${c.classId}/announcements`);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const post = async () => {
    if (!backend) return;
    setBusy(true);
    const r = await attempt(() => backend.call('postAnnouncement', { orgId: c.orgId, classId: c.classId, text }), setError);
    setBusy(false);
    if (r) {
      setText('');
      c.toast('Posted 📣');
    }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      {c.viewOnly ? null : (
      <Card tone="sun">
          <h2 className="text-xl font-bold">Post to {c.cls.name}</h2>
          <p className="text-sm text-muted">Learners see this on their home page. Announcements go one way: learners cannot reply or message each other.</p>
          <textarea className={`${inputCls} mt-3 min-h-28`} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Well done on the fractions quiz! 🎉 Business World week 5 closes on Friday." />
          <div className="mt-3 flex items-center gap-3">
            <Button tone="leaf" busy={busy} disabled={!text.trim()} onClick={post}>
              📣 Post
            </Button>
            <ErrorNote error={error} />
          </div>
        </Card>
      )}
      <div className="space-y-3">
        {list && list.length === 0 ? <Empty emoji="📭" title="No announcements yet" /> : null}
        {[...(list ?? [])]
          .sort((a, b) => b.data.createdAt - a.data.createdAt)
          .map((a) => (
            <Card key={a.id} className="!p-4">
              <p>{a.data.text}</p>
              <div className="mt-2 text-xs text-muted">
                {a.data.authorName} · {timeAgo(a.data.createdAt)}
              </div>
            </Card>
          ))}
      </div>
    </div>
  );
}


