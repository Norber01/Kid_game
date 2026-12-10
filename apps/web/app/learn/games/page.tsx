'use client';

import { GAMES } from '@funpath/shared';
import Link from 'next/link';
import { LearnerShell } from '@/components/shell';
import { SectionTitle } from '@/components/ui';
import { useLearner } from '@/lib/learner';

const STYLE: Record<string, string> = {
  'math-race': 'bg-gradient-to-br from-sky to-teal text-white',
  'typing-ninja': 'bg-gradient-to-br from-ink to-plum text-white',
  'word-hunter': 'bg-gradient-to-br from-sun to-orange text-ink',
};

export default function GameZone() {
  const me = useLearner();
  return (
    <LearnerShell>
      <div className="mx-auto max-w-6xl">
        <SectionTitle emoji="🎮" title="Game Zone" />
        <div className="grid gap-5 md:grid-cols-3">
          {GAMES.map((g) => (
            <Link
              key={g.id}
              href={`/learn/play/?id=${g.id}`}
              className={`group relative flex min-h-72 flex-col overflow-hidden rounded-[30px] border-2 border-ink p-6 shadow-[0_6px_0_0_#142050] transition hover:-translate-y-1 ${STYLE[g.id]}`}
            >
              <div className="absolute -right-4 -bottom-6 text-[130px] opacity-30 transition group-hover:scale-110 group-hover:opacity-50">{g.emoji}</div>
              <div className="text-6xl">{g.emoji}</div>
              <div className="mt-4 font-display text-3xl font-extrabold">{g.name}</div>
              <p className="mt-1 opacity-90">{g.blurb}</p>
              <div className="mt-auto flex items-center justify-between pt-4">
                <span className="rounded-full bg-white/90 px-3 py-1 text-sm font-bold text-ink">🏆 Best: {me?.progress?.gameBest[g.id] ?? '—'}</span>
                <span className="rounded-full border-2 border-ink bg-white px-4 py-1 font-display font-bold text-ink">Play ▶</span>
              </div>
            </Link>
          ))}
        </div>
        <p className="mt-6 text-sm text-muted">
          🛡️ Fair play: every game sends your moves to the server, which checks them and works out your score. You can earn up to 90 game XP a day.
        </p>
      </div>
    </LearnerShell>
  );
}
