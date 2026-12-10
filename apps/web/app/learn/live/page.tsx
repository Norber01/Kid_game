'use client';

import { LearnerShell } from '@/components/shell';
import { ComingSoon, LinkButton } from '@/components/ui';

export default function LivePage() {
  return (
    <LearnerShell>
      <div className="mx-auto max-w-3xl">
        <ComingSoon emoji="📡" title="Live Quiz" milestone="M9">
          Your teacher will start a quiz on the board and the whole class answers at the same time, with a live leaderboard. Until then, practise in the Quiz Arena!
        </ComingSoon>
        <LinkButton href="/learn/quizzes/" className="mt-5">
          Go to the Quiz Arena →
        </LinkButton>
      </div>
    </LearnerShell>
  );
}
