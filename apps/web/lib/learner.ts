'use client';

import type { AssignmentDoc, ClassDoc, LearnerProfileDoc, MemberDoc, OrgDoc, ProgressDoc } from '@funpath/core';
import type { Doc } from '@funpath/core';
import { useData, useSession } from './session';

export interface LearnerData {
  uid: string;
  orgId: string;
  member: MemberDoc | null;
  progress: ProgressDoc | null;
  classes: Doc<ClassDoc>[];
  assignments: (Doc<AssignmentDoc> & { classId: string; className: string })[];
  /** The class level the lessons follow (e.g. "JHS1"): a school class's level, or the one a parent chose. */
  level: string | undefined;
}

/** Everything a learner's screens need, read as the rules allow: own docs and own classes. */
export function useLearner(): LearnerData | undefined {
  const { user } = useSession();
  const orgId = user?.claims?.orgId;
  return useData(
    async (b): Promise<LearnerData | undefined> => {
      if (!user || !orgId) return undefined;
      const member = await b.get<MemberDoc>(`orgs/${orgId}/members/${user.uid}`);
      const progress = await b.get<ProgressDoc>(`orgs/${orgId}/progress/${user.uid}`);
      const [org, profile] = await Promise.all([
        b.get<OrgDoc>(`orgs/${orgId}`).catch(() => null),
        b.get<LearnerProfileDoc>(`orgs/${orgId}/learnerProfiles/${user.uid}`).catch(() => null),
      ]);
      const classes: Doc<ClassDoc>[] = [];
      const assignments: LearnerData['assignments'] = [];
      for (const classId of member?.classIds ?? []) {
        const cls = await b.get<ClassDoc>(`orgs/${orgId}/classes/${classId}`);
        if (!cls) continue;
        classes.push({ id: classId, path: `orgs/${orgId}/classes/${classId}`, data: cls });
        const as = await b.list<AssignmentDoc>(`orgs/${orgId}/classes/${classId}/assignments`);
        assignments.push(...as.map((a) => ({ ...a, classId, className: cls.name })));
      }
      assignments.sort((a, b) => a.data.dueAt - b.data.dueAt);
      // Families: the class the parent picked. Schools: the class the teacher put them in.
      const schoolClass = classes.find((k) => k.id !== org?.homeClassId);
      const level = org?.kind === 'family' ? profile?.level || undefined : schoolClass?.data.level ?? (profile?.level || undefined);
      try {
        // Remembered so read-aloud knows a young class on pages that do not load the learner.
        localStorage.setItem('funpath-class-level', level ?? '');
      } catch {
        /* private mode */
      }
      return { uid: user.uid, orgId, member, progress, classes, assignments, level };
    },
    [user?.uid, orgId],
  ).data;
}

export function assignmentHref(type: string, refId: string, classId: string): string {
  switch (type) {
    case 'lesson':
      return `/learn/lesson/?id=${refId}&class=${classId}`;
    case 'quiz':
      return `/learn/quiz/?id=${refId}&class=${classId}`;
    case 'game':
      return `/learn/play/?id=${refId}&class=${classId}`;
    case 'business':
      return '/learn/business/';
    default:
      return '/learn/studio/';
  }
}

/** Lesson Blast stars, kept on this device (the game is practice, so it is not sent to the server). */
const starsKey = (uid: string) => `funpath-stars-${uid}`;
export function loadStars(uid: string): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(starsKey(uid)) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}
export function saveStars(uid: string, lessonId: string, stars: number) {
  const all = loadStars(uid);
  if ((all[lessonId] ?? 0) >= stars) return;
  all[lessonId] = stars;
  try {
    localStorage.setItem(starsKey(uid), JSON.stringify(all));
  } catch {
    /* private mode: stars just are not remembered */
  }
}
