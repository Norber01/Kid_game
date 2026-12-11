'use client';

/** Old link to the lesson list: lessons now live on the learner's first page as a path of stages. */
import { LearnerShell } from '@/components/shell';
import { LessonPathPage } from '@/components/lesson-path';

export default function Lessons() {
  return (
    <LearnerShell>
      <LessonPathPage />
    </LearnerShell>
  );
}
