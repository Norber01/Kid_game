'use client';

import type { AnnouncementDoc, BizChallengeDoc } from '@funpath/core';
import { BADGES, CATALOG_LESSONS, levelFor } from '@funpath/shared';
import Link from 'next/link';
import { useState } from 'react';
import { LearnerShell } from '@/components/shell';
import { Button, Card, dueLabel, ErrorNote, inputCls, LinkButton, Pill, ProgressBar, timeAgo, Toast } from '@/components/ui';
import { assignmentHref, useLearner } from '@/lib/learner';
import { useData, useSession } from '@/lib/session';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function LearnerHome() {
  return (
    <LearnerShell>
      <Home />
    </LearnerShell>
  );
}

function Home() {
  const me = useLearner();
  const { backend } = useSession();
  const feed = useData(
    async (b) => {
      if (!me) return { announcements: [], challenge: null as null | (BizChallengeDoc & { id: string }) };
      const announcements: (AnnouncementDoc & { className: string })[] = [];
      let challenge: (BizChallengeDoc & { id: string }) | null = null;
      for (const c of me.classes) {
        const a = await b.list<AnnouncementDoc>(`orgs/${me.orgId}/classes/${c.id}/announcements`);
        announcements.push(...a.map((x) => ({ ...x.data, className: c.data.name })));
        const ch = await b.list<BizChallengeDoc>(`orgs/${me.orgId}/bizChallenges`, [['classId', '==', c.id]]);
        const open = ch.find((x) => x.data.status === 'open') ?? ch[0];
        if (open) challenge = { ...open.data, id: open.id };
      }
      announcements.sort((a, b) => b.createdAt - a.createdAt);
      return { announcements, challenge };
    },
    [me?.classes.length, me?.orgId],
  ).data;
  const [code, setCode] = useState('');
  const [joinErr, setJoinErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  if (!me) return null;
  const xp = me.progress?.xp ?? 0;
  const lvl = levelFor(xp);
  const done = new Set(me.progress?.lessonsDone ?? []);
  const nextLesson = CATALOG_LESSONS.find((l) => !done.has(l.id));
  const name = me.member?.displayName ?? 'friend';

  return (
    <div className="mx-auto max-w-6xl">
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {/* Hero card */}
        <div className="relative overflow-hidden rounded-[32px] border-2 border-ink bg-ink p-6 text-white shadow-[0_6px_0_0_#FF7A1A]">
          <img src="/brand/funpath-icon.png" alt="" className="absolute -right-6 -bottom-8 h-44 w-44 rotate-12 rounded-[22%] opacity-95 select-none" />
          <div className="relative">
            <div className="font-bold text-sun">{greeting()},</div>
            <h1 className="text-4xl font-extrabold md:text-5xl">{name}! 👋🏾</h1>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="rounded-2xl border-2 border-ink bg-white px-3 py-1 font-display text-xl font-bold text-ink">Level {lvl.level}</span>
              <span className="rounded-2xl border-2 border-ink bg-white px-3 py-1 font-display text-xl font-bold text-ink">⭐ {xp} XP</span>
              <span className="rounded-2xl border-2 border-ink bg-white px-3 py-1 font-display text-xl font-bold text-ink">🔥 {me.progress?.streak.days ?? 0}-day streak</span>
            </div>
            <div className="mt-4 max-w-md">
              <div className="mb-1 text-sm font-bold">
                {lvl.needed - lvl.into} XP to level {lvl.level + 1}
              </div>
              <ProgressBar value={lvl.into} max={lvl.needed} tone="tomato" />
            </div>
          </div>
        </div>

        {/* Continue */}
        <Card className="flex flex-col">
          <div className="text-sm font-bold text-muted">UP NEXT</div>
          {nextLesson ? (
            <>
              <div className="mt-2 flex items-center gap-3">
                <span className="grid h-16 w-16 place-items-center rounded-2xl border-2 border-ink bg-sky-soft text-4xl">{nextLesson.emoji}</span>
                <div>
                  <div className="font-display text-xl font-bold">{nextLesson.title}</div>
                  <div className="text-sm text-muted">
                    {nextLesson.subject} · {nextLesson.minutes} min · {nextLesson.blocks.filter((b) => b.type !== 'text' && b.type !== 'heading').length} activities
                  </div>
                </div>
              </div>
              <LinkButton href={`/learn/lesson/?id=${nextLesson.id}`} tone="sky" className="mt-auto w-full" size="lg">
                Start lesson →
              </LinkButton>
            </>
          ) : (
            <div className="mt-2 font-bold">You finished every lesson! 🎉 Try the Quiz Arena.</div>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        {/* Assignments */}
        <Card className="lg:col-span-2">
          <h2 className="text-2xl font-bold">📌 From your teacher</h2>
          {me.assignments.length === 0 ? <p className="mt-2 text-muted">No assignments yet.</p> : null}
          <div className="mt-3 grid gap-2">
            {me.assignments.map((a) => {
              const isDone =
                (a.data.type === 'lesson' && done.has(a.data.refId)) ||
                (a.data.type === 'quiz' && me.progress?.quizBest[a.data.refId] !== undefined) ||
                (a.data.type === 'game' && me.progress?.gameBest[a.data.refId] !== undefined);
              return (
                <Link
                  key={a.id}
                  href={assignmentHref(a.data.type, a.data.refId, a.classId)}
                  className="flex items-center gap-3 rounded-2xl border-2 border-ink/15 bg-paper p-3 transition hover:border-ink"
                >
                  <span className="text-3xl">{a.data.emoji}</span>
                  <span className="flex-1">
                    <span className="block font-bold">{a.data.title}</span>
                    <span className="text-xs text-muted">
                      {a.className} · {a.data.type}
                    </span>
                  </span>
                  {isDone ? <Pill tone="leaf">✓ Done</Pill> : <Pill tone={a.data.dueAt < Date.now() ? 'tomato' : 'sun'}>{dueLabel(a.data.dueAt)}</Pill>}
                </Link>
              );
            })}
          </div>
        </Card>

        {/* Business World teaser */}
        <Card tone="tomato" className="!text-ink">
          <div className="text-5xl">🍅</div>
          <h2 className="mt-2 text-2xl font-bold">Business World</h2>
          {feed?.challenge ? (
            <>
              <p className="mt-1">
                <b>{feed.challenge.title}</b> is in{' '}
                <b>
                  week {Math.min(feed.challenge.round, feed.challenge.config.rounds)} of {feed.challenge.config.rounds}
                </b>
                .
              </p>
              <p className="mt-1 text-sm">
                You are ranked <b>#{feed.challenge.leaderboard.find((l) => l.ventureId === me.uid)?.rank ?? '–'}</b> of {feed.challenge.leaderboard.length}.
              </p>
              <LinkButton href="/learn/business/" tone="tomato" className="mt-4 w-full">
                Open my business →
              </LinkButton>
            </>
          ) : (
            <p className="mt-1">Your teacher has not started a challenge yet.</p>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="text-2xl font-bold">📣 Announcements</h2>
          {feed?.announcements.length ? null : <p className="mt-2 text-muted">Nothing new.</p>}
          <div className="mt-3 space-y-3">
            {feed?.announcements.slice(0, 4).map((a, i) => (
              <div key={i} className="rounded-2xl border-l-4 border-sun bg-sun-soft/60 p-3">
                <div className="text-sm">{a.text}</div>
                <div className="mt-1 text-xs text-muted">
                  {a.authorName} · {a.className} · {timeAgo(a.createdAt)}
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="text-2xl font-bold">🏅 Badges</h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {BADGES.map((b) => {
              const has = me.progress?.badges.includes(b.id);
              return (
                <div key={b.id} title={b.hint} className={`rounded-2xl border-2 p-2 text-center ${has ? 'border-ink bg-sun-soft' : 'border-dashed border-ink/20 opacity-40 grayscale'}`}>
                  <div className="text-3xl">{b.emoji}</div>
                  <div className="text-[11px] leading-tight font-bold">{b.name}</div>
                </div>
              );
            })}
          </div>
          <form
            className="mt-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setJoinErr(null);
              try {
                const r = await backend!.call('joinClass', { code });
                setToast(r.alreadyJoined ? `You are already in ${r.className}` : `Joined ${r.className}! 🎉`);
                setCode('');
              } catch (err) {
                setJoinErr((err as Error).message);
              }
            }}
          >
            <div className="mb-1 text-sm font-bold">Join a class</div>
            <div className="flex gap-2">
              <input className={`${inputCls} uppercase tracking-widest`} maxLength={6} placeholder="CODE" value={code} onChange={(e) => setCode(e.target.value)} />
              <Button size="sm" disabled={code.length !== 6}>
                Join
              </Button>
            </div>
            <div className="mt-2">
              <ErrorNote error={joinErr} />
            </div>
          </form>
        </Card>
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
