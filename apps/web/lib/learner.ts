'use client';

import type { AssignmentDoc, ClassDoc, MemberDoc, ProgressDoc } from '@funpath/core';
import type { Doc } from '@funpath/core';
import { useData, useSession } from './session';

export interface LearnerData {
  uid: string;
  orgId: string;
  member: MemberDoc | null;
  progress: ProgressDoc | null;
  classes: Doc<ClassDoc>[];
  assignments: (Doc<AssignmentDoc> & { classId: string; className: string })[];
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
      return { uid: user.uid, orgId, member, progress, classes, assignments };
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
