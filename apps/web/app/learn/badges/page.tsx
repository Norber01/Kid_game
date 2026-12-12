'use client';

import { BADGES, CATALOG_LESSONS, certificateProgress, certificatesFor, GAMES, levelFor, STICKERS } from '@funpath/shared';
import Link from 'next/link';
import { LearnerShell } from '@/components/shell';
import { Card, ProgressBar, SectionTitle } from '@/components/ui';
import { useLearner } from '@/lib/learner';

export default function BadgesPage() {
  const me = useLearner();
  const p = me?.progress;
  const lvl = levelFor(p?.xp ?? 0);
  return (
    <LearnerShell>
      <div className="mx-auto max-w-5xl">
        <SectionTitle emoji="🏅" title="My Badges" />
        <div className="grid gap-5 md:grid-cols-3">
          <Card tone="sun" className="md:col-span-1">
            <div className="text-sm font-bold">LEVEL</div>
            <div className="font-display text-7xl font-extrabold">{lvl.level}</div>
            <ProgressBar value={lvl.into} max={lvl.needed} tone="tomato" />
            <div className="mt-1 text-sm font-bold">{p?.xp ?? 0} XP total</div>
          </Card>
          <Card className="md:col-span-2">
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <div className="font-display text-4xl font-bold">{p?.lessonsDone.length ?? 0}</div>
                <div className="text-sm text-muted">of {CATALOG_LESSONS.length} lessons</div>
              </div>
              <div>
                <div className="font-display text-4xl font-bold">{Object.keys(p?.quizBest ?? {}).length}</div>
                <div className="text-sm text-muted">quizzes tried</div>
              </div>
              <div>
                <div className="font-display text-4xl font-bold">🔥 {p?.streak.days ?? 0}</div>
                <div className="text-sm text-muted">day streak</div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {GAMES.map((g) => (
                <div key={g.id} className="rounded-2xl bg-paper p-3 text-center">
                  <div className="text-2xl">{g.emoji}</div>
                  <div className="text-xs font-bold">{g.name}</div>
                  <div className="font-display text-xl font-bold">{p?.gameBest[g.id] ?? '—'}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {BADGES.map((b) => {
            const has = p?.badges.includes(b.id);
            return (
              <div
                key={b.id}
                className={`rounded-[26px] border-2 p-5 text-center ${has ? 'border-ink bg-white shadow-[0_5px_0_0_#142050]' : 'border-dashed border-ink/25 bg-white/40'}`}
              >
                <div className={`text-6xl ${has ? 'animate-pop' : 'opacity-30 grayscale'}`}>{b.emoji}</div>
                <div className="mt-2 font-display text-xl font-bold">{b.name}</div>
                <div className="text-sm text-muted">{has ? 'Unlocked!' : b.hint}</div>
              </div>
            );
          })}
        </div>

        {/* Certificates: every lesson of a subject in a class level */}
        <h2 className="mt-10 text-2xl font-extrabold" id="certificates">
          📜 Certificates
        </h2>
        <p className="text-sm text-muted">Finish every lesson of a subject in your class to earn one you can print.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2" data-testid="certificates">
          {certificatesFor(p?.lessonsDone ?? []).map((c) => (
            <Link key={c.id} href={`/certificate/?id=${c.id}`} className="btn-pop flex items-center gap-3 rounded-2xl border-2 border-ink bg-sun-soft p-4">
              <span className="text-4xl">🏆</span>
              <span className="flex-1">
                <span className="block font-display text-lg font-bold">
                  {c.level} · {c.subject === 'All subjects' ? 'Every lesson!' : c.subject}
                </span>
                <span className="text-sm text-muted">All {c.lessons} lessons · tap to print</span>
              </span>
            </Link>
          ))}
          {me?.level
            ? certificateProgress(me.level, p?.lessonsDone ?? [])
                .filter((c) => c.done < c.total)
                .map((c) => (
                  <div key={c.subject} className="rounded-2xl border-2 border-dashed border-ink/25 bg-white/60 p-4">
                    <div className="font-bold">
                      📜 {me.level} · {c.subject === 'All subjects' ? 'Every lesson' : c.subject}
                    </div>
                    <div className="mb-1 text-sm text-muted">
                      {c.done} of {c.total} lessons
                    </div>
                    <ProgressBar value={c.done} max={c.total} tone="sun" />
                  </div>
                ))
            : null}
        </div>

        {/* Sticker book: filled by the daily challenge's prize wheel */}
        <h2 className="mt-10 text-2xl font-extrabold" id="stickers">
          📒 Sticker book
        </h2>
        <p className="text-sm text-muted">
          {p?.stickers?.length ?? 0} of {STICKERS.length} · win stickers on the <Link href="/learn/daily/" className="font-bold underline">daily challenge</Link> prize wheel.
        </p>
        <div className="mt-3 grid grid-cols-5 gap-2 rounded-[26px] border-2 border-ink bg-white p-4 sm:grid-cols-10" data-testid="sticker-book">
          {STICKERS.map((s) => {
            const has = p?.stickers?.includes(s);
            return (
              <div key={s} className={`grid aspect-square place-items-center rounded-xl text-3xl ${has ? 'animate-pop bg-sun-soft' : 'border-2 border-dashed border-ink/15 bg-paper'}`}>
                {has ? s : <span className="text-base text-ink/20">?</span>}
              </div>
            );
          })}
        </div>
      </div>
    </LearnerShell>
  );
}
