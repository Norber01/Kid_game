'use client';

import { LessonPathPage } from '@/components/lesson-path';
import { LearnerShell } from '@/components/shell';

/** The learner's first page: their class's lessons as a path of stages. */
export default function LearnerHome() {
  return (
    <LearnerShell>
      <LessonPathPage />
    </LearnerShell>
  );
}
