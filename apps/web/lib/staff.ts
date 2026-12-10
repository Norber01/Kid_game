'use client';

import type { CentreDoc, ClassDoc, Doc, MemberDoc, OrgDoc } from '@funpath/core';
import type { Role } from '@funpath/shared';
import { useData, useSession } from './session';

export interface StaffData {
  uid: string;
  orgId: string;
  role: Role;
  centreIds: string[];
  org: OrgDoc | null;
  me: MemberDoc | null;
  centres: Doc<CentreDoc>[];
  /** Classes this person runs: own classes for a teacher, own centre for a centre admin, all for an org admin. */
  classes: Doc<ClassDoc>[];
}

export function useStaff(): StaffData | undefined {
  const { user } = useSession();
  const c = user?.claims;
  return useData(
    async (b): Promise<StaffData | undefined> => {
      if (!user || !c) return undefined;
      const [org, me, centres, all] = await Promise.all([
        b.get<OrgDoc>(`orgs/${c.orgId}`),
        b.get<MemberDoc>(`orgs/${c.orgId}/members/${user.uid}`),
        b.list<CentreDoc>(`orgs/${c.orgId}/centres`),
        b.list<ClassDoc>(`orgs/${c.orgId}/classes`),
      ]);
      const classes = all
        .filter((k) => !k.data.archived)
        .filter((k) =>
          c.role === 'orgAdmin' ? true : c.role === 'centreAdmin' ? c.centreIds.includes(k.data.centreId) : k.data.teacherIds.includes(user.uid),
        )
        .sort((a, b) => a.data.name.localeCompare(b.data.name));
      return { uid: user.uid, orgId: c.orgId, role: c.role, centreIds: c.centreIds, org, me, centres, classes };
    },
    [user?.uid, c?.orgId, c?.role],
  ).data;
}

/** Centres this person may act in. */
export function myCentres(s: StaffData) {
  return s.role === 'orgAdmin' ? s.centres : s.centres.filter((c) => s.centreIds.includes(c.id));
}

/** Learner + staff run every server call through this, turning errors into friendly text. */
export async function attempt<T>(fn: () => Promise<T>, onError: (m: string) => void): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    onError((e as Error).message);
    return undefined;
  }
}
