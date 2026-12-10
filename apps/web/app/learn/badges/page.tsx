'use client';

import { BADGES, CATALOG_LESSONS, GAMES, levelFor } from '@funpath/shared';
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
      </div>
    </LearnerShell>
  );
}
