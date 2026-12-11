'use client';

import type { CentreDoc, ClassDoc, CodeDoc, Doc, MemberDoc, OrgDoc } from '@funpath/core';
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
  /** The code students sign in with (all staff see it). */
  studentCode: string | null;
  /** The code teachers sign in with (the boss and centre admins only). */
  staffCode: string | null;
}

export function useStaff(): StaffData | undefined {
  const { user } = useSession();
  const c = user?.claims;
  return useData(
    async (b): Promise<StaffData | undefined> => {
      if (!user || !c) return undefined;
      const code = (which: 'student' | 'staff') =>
        b.get<CodeDoc>(`orgs/${c.orgId}/codes/${which}`).then((d) => d?.code ?? null, () => null);
      const canSeeStaffCode = c.role === 'orgAdmin' || c.role === 'centreAdmin';
      const [org, me, centres, all, studentCode, staffCode] = await Promise.all([
        b.get<OrgDoc>(`orgs/${c.orgId}`),
        b.get<MemberDoc>(`orgs/${c.orgId}/members/${user.uid}`),
        b.list<CentreDoc>(`orgs/${c.orgId}/centres`),
        b.list<ClassDoc>(`orgs/${c.orgId}/classes`),
        code('student'),
        canSeeStaffCode ? code('staff') : Promise.resolve(null),
      ]);
      const classes = all
        .filter((k) => !k.data.archived)
        .filter((k) =>
          c.role === 'orgAdmin' ? true : c.role === 'centreAdmin' ? c.centreIds.includes(k.data.centreId) : k.data.teacherIds.includes(user.uid),
        )
        .sort((a, b) => a.data.name.localeCompare(b.data.name));
      return { uid: user.uid, orgId: c.orgId, role: c.role, centreIds: c.centreIds, org, me, centres, classes, studentCode, staffCode };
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

/** A school's boss sees classes through the teachers' pages but does not change them. */
export function isViewOnly(s: Pick<StaffData, 'role' | 'org'> | undefined): boolean {
  return !!s && s.role === 'orgAdmin' && s.org?.kind === 'school';
}
