'use client';

import type { MemberDoc, OrgDoc, ProgressDoc } from '@funpath/core';
import { isPaid, levelFor, ROLE_LABELS, type Role } from '@funpath/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useConnection } from '@/lib/offline';
import { FunSwitches, LevelUp } from './fun';
import { useDoc, useSession } from '@/lib/session';
import { Logo, Pill } from './ui';

export interface NavItem {
  /** Label for the phone menu, when the first word alone would not make sense. */
  short?: string;
  href: string;
  label: string;
  emoji: string;
  soon?: boolean;
}

/** The nine learner sections. Empty ones say "Coming soon", never a dead button. */
export const LEARNER_NAV: NavItem[] = [
  { href: '/learn/', label: 'Lessons', emoji: '📚' },
  { href: '/learn/pet/', label: 'My pet', short: 'Pet', emoji: '🐾' },
  { href: '/learn/assigned/', label: 'Assigned', emoji: '📌' },
  { href: '/learn/lessons/', label: 'All lessons', short: 'Library', emoji: '📖' },
  { href: '/learn/quizzes/', label: 'Quiz Arena', emoji: '🎯' },
  { href: '/learn/games/', label: 'Game Zone', emoji: '🎮' },
  { href: '/learn/business/', label: 'Business World', emoji: '🍅' },
  { href: '/learn/studio/', label: 'Create Studio', emoji: '🛠️' },
  { href: '/learn/gallery/', label: 'Gallery', emoji: '🖼️' },
  { href: '/learn/badges/', label: 'My Badges', emoji: '🏅' },
  { href: '/learn/live/', label: 'Live Quiz', emoji: '📡', soon: true },
];

export const TEACHER_NAV: NavItem[] = [
  { href: '/teach/', label: 'My classes', emoji: '🏫' },
  { href: '/teach/learners/', label: 'Learners', emoji: '🧑🏾‍🎓' },
  { href: '/teach/quizzes/', label: 'Quiz bank', emoji: '🎯' },
  { href: '/learn/gallery/', label: 'Gallery', emoji: '🖼️' },
];

export const ADMIN_NAV: NavItem[] = [
  { href: '/admin/', label: 'Overview', emoji: '📊' },
  { href: '/admin/people/', label: 'People', emoji: '👥' },
  { href: '/teach/', label: 'Classes', emoji: '🏫' },
  { href: '/teach/learners/', label: 'Learners', emoji: '🧑🏾‍🎓' },
  { href: '/teach/quizzes/', label: 'Quiz bank', emoji: '🎯' },
  { href: '/learn/gallery/', label: 'Gallery', emoji: '🖼️' },
  { href: '/admin/billing/', label: 'Plan & billing', emoji: '💳' },
];

/** A parent's menu: their children, their progress and the family plan. */
export function familyNav(org: OrgDoc): NavItem[] {
  return [
    { href: '/admin/', label: 'Overview', emoji: '📊' },
    { href: '/admin/people/', label: 'My children', emoji: '🧒🏾' },
    { href: `/teach/class/?id=${org.homeClassId ?? ''}`, label: 'Their progress', emoji: '📈' },
    { href: '/teach/quizzes/', label: 'Quiz bank', emoji: '🎯' },
    { href: '/learn/gallery/', label: 'Gallery', emoji: '🖼️' },
    { href: '/admin/billing/', label: 'Plan & billing', emoji: '💳' },
  ];
}

const BILLING = '/admin/billing/';

export function homeFor(role: Role | undefined): string {
  if (role === 'student') return '/learn/';
  if (role === 'teacher') return '/teach/';
  if (role === 'centreAdmin' || role === 'orgAdmin') return '/admin/';
  if (role === 'superAdmin') return '/platform/';
  return '/signin/';
}

/** Shown to teachers and learners while their school (or family) has not paid. */
function Locked({ org, onSignOut }: { org: OrgDoc; onSignOut: () => void }) {
  const family = org.kind === 'family';
  return (
    <div className="dots grid min-h-screen place-items-center px-4">
      <div className="max-w-md rounded-3xl border-2 border-ink bg-white p-8 text-center shadow-[0_6px_0_0_#142050]">
        <div className="text-6xl">🔒</div>
        <h1 className="mt-3 text-2xl font-extrabold">{org.name} is not open yet</h1>
        <p className="mt-2 text-muted">
          {family
            ? 'Your family plan is not active. Ask your parent or guardian to pay for FuNPath, then sign in again.'
            : 'Your school has not activated FuNPath yet (or its plan has run out). Ask your school office, then sign in again.'}
        </p>
        <button className="btn-pop mt-5 rounded-2xl border-2 border-ink bg-sun px-5 py-2 font-bold" onClick={onSignOut}>
          Sign out
        </button>
      </div>
    </div>
  );
}

export function Shell({ allow, nav, children }: { allow: Role[]; nav: NavItem[]; children: ReactNode }) {
  const { user, loading, backend } = useSession();
  const router = useRouter();
  const path = usePathname();
  const orgId = user?.claims?.orgId ?? null;
  const org = useDoc<OrgDoc>(orgId ? `orgs/${orgId}` : null);
  const member = useDoc<MemberDoc>(orgId && user ? `orgs/${orgId}/members/${user.uid}` : null);
  const isLearner = user?.claims?.role === 'student';
  const progress = useDoc<ProgressDoc>(isLearner && orgId && user ? `orgs/${orgId}/progress/${user.uid}` : null);

  // undefined = still loading; null = unreadable.
  const paid = org ? isPaid(org.billing, Date.now()) : org === null ? true : undefined;
  const isAdmin = user?.claims?.role === 'orgAdmin';

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/signin/');
    else if (!user.claims) router.replace('/signup/');
    else if (!allow.includes(user.claims.role)) router.replace(homeFor(user.claims.role));
    // An unpaid admin can only reach the billing page.
    else if (paid === false && isAdmin && path !== BILLING) router.replace(BILLING);
  }, [loading, user, allow, router, paid, isAdmin, path]);

  const [menu, setMenu] = useState(false);
  const signOut = () => backend?.signOut().then(() => router.replace('/signin/'));
  if (org && paid === false && !isAdmin) return <Locked org={org} onSignOut={signOut} />;

  if (loading || !user?.claims || !allow.includes(user.claims.role) || paid === undefined || (paid === false && path !== BILLING)) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Logo variant="icon" height={64} className="animate-float" />
      </div>
    );
  }

  const lvl = progress ? levelFor(progress.xp) : null;
  const items = paid === false ? nav.filter((n) => n.href === BILLING) : org?.kind === 'family' && isAdmin ? familyNav(org) : nav;

  return (
    <div className="min-h-screen md:grid md:grid-cols-[250px_1fr] print:block">
      <aside className="sticky top-0 hidden h-screen flex-col print:!hidden border-r-2 border-ink/10 bg-white/60 p-4 md:flex">
        <Link href={homeFor(user.claims.role)}>
          <Logo />
        </Link>
        <div className="kente mt-3 h-1.5 rounded-full" />
        <nav className="mt-4 flex flex-1 flex-col gap-1 overflow-y-auto">
          {items.map((n) => {
            const active = n.href === path || (n.href !== '/learn/' && n.href !== '/teach/' && n.href !== '/admin/' && path.startsWith(n.href));
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2 font-bold transition ${active ? 'border-2 border-ink bg-sun shadow-[0_3px_0_0_#142050]' : 'border-2 border-transparent hover:bg-sun-soft'}`}
              >
                <span className="text-xl">{n.emoji}</span>
                <span className="flex-1">{n.label}</span>
                {n.soon ? <span className="rounded-full bg-plum-soft px-1.5 text-[10px] text-plum">SOON</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="mt-3 rounded-2xl border-2 border-ink/10 bg-white p-3">
          <div className="flex items-center gap-2">
            <div className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink bg-sky-soft font-display text-lg font-bold">
              {(member?.displayName ?? user.displayName).slice(0, 1)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">{member?.displayName ?? user.displayName}</div>
              <div className="truncate text-xs text-muted">
                {ROLE_LABELS[user.claims.role]} · {org?.name}
              </div>
            </div>
          </div>
          {lvl ? (
            <div className="mt-2 text-xs font-bold">
              Level {lvl.level} · {progress!.xp} XP
            </div>
          ) : null}
          {isLearner ? <FunSwitches /> : null}
          <button className="mt-2 text-xs font-bold text-muted underline" onClick={signOut}>
            Sign out
          </button>
        </div>
        {backend?.mode === 'demo' ? (
          <Link href="/signin/" className="mt-2 text-center text-xs font-bold text-plum underline">
            Demo: switch person
          </Link>
        ) : null}
      </aside>

      {/* Mobile top bar + bottom nav: built for low-end Android phones. */}
      <header className="sticky top-0 z-30 flex items-center print:hidden justify-between border-b-2 border-ink/10 bg-paper/95 px-4 py-2 backdrop-blur md:hidden">
        <Logo height={28} />
        <div className="flex items-center gap-2">
          {lvl ? <Pill tone="sun">⭐ {progress!.xp} XP</Pill> : null}
          {backend?.mode === 'demo' ? (
            <Link href="/signin/" className="text-xs font-bold text-plum underline">
              Switch
            </Link>
          ) : null}
          {/* The phone has no sidebar: the account menu (and Sign out) lives here. */}
          <button
            aria-label="My account"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
            className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-sky-soft font-display font-bold"
          >
            {(member?.displayName ?? user.displayName).slice(0, 1).toUpperCase()}
          </button>
        </div>
        {menu ? (
          <>
            <button aria-label="Close menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setMenu(false)} />
            <div className="animate-pop absolute top-full right-3 z-50 mt-2 w-64 rounded-2xl border-2 border-ink bg-white p-4 shadow-[0_4px_0_0_#142050]" data-testid="account-menu">
              <div className="truncate font-bold">{member?.displayName ?? user.displayName}</div>
              <div className="truncate text-xs text-muted">
                {ROLE_LABELS[user.claims.role]} · {org?.name}
              </div>
              {lvl ? (
                <div className="mt-1 text-xs font-bold">
                  Level {lvl.level} · {progress!.xp} XP
                </div>
              ) : null}
              {isLearner ? <FunSwitches /> : null}
              <button className="btn-pop mt-3 w-full rounded-xl border-2 border-ink bg-tomato px-3 py-2 font-display font-bold text-white" onClick={signOut}>
                🚪 Sign out
              </button>
            </div>
          </>
        ) : null}
      </header>
      <main className="px-4 pt-4 pb-28 md:px-10 md:pt-8 md:pb-12 print:p-0">
        <OfflineBar />
        {isLearner && progress ? <LevelUp uid={user.uid} xp={progress.xp} pet={progress.pet} /> : null}
        {children}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto print:hidden border-t-2 border-ink/10 bg-white md:hidden">
        {items.map((n) => {
          const active = n.href === path;
          return (
            <Link key={n.href} href={n.href} className={`flex min-w-[68px] flex-1 flex-col items-center py-2 text-[10px] font-bold ${active ? 'text-tomato' : 'text-muted'}`}>
              <span className="text-xl">{n.emoji}</span>
              {n.short ?? n.label.split(' ')[0]}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** Tells the child when there is no internet, and when kept lessons have been sent. */
function OfflineBar() {
  const { backend } = useSession();
  const { online, waiting, justSent, clearSent } = useConnection(backend);
  useEffect(() => {
    if (!justSent) return;
    const t = setTimeout(clearSent, 6000);
    return () => clearTimeout(t);
  }, [justSent, clearSent]);
  if (!online)
    return (
      <div className="mb-4 rounded-2xl border-2 border-sun bg-sun-soft px-4 py-2 text-sm font-bold" data-testid="offline-bar" role="status">
        📶 You are offline. Lessons and the library still work{waiting ? ` · ${waiting} lesson${waiting > 1 ? 's' : ''} waiting to send` : ''}. Quizzes and Game Zone scores need the internet.
      </div>
    );
  if (justSent)
    return (
      <div className="mb-4 rounded-2xl border-2 border-leaf bg-leaf-soft px-4 py-2 text-sm font-bold" data-testid="outbox-sent" role="status">
        ✅ Back online: {justSent} saved lesson{justSent > 1 ? 's' : ''} sent and your XP added.
      </div>
    );
  return null;
}

export const LearnerShell = ({ children }: { children: ReactNode }) => (
  <Shell allow={['student']} nav={LEARNER_NAV}>
    {children}
  </Shell>
);

/** Staff pages: admins keep their own menu when they visit class pages. */
export function staffNav(role: Role | undefined): NavItem[] {
  return role === 'centreAdmin' || role === 'orgAdmin' ? ADMIN_NAV : TEACHER_NAV;
}

export function TeacherShell({ children }: { children: ReactNode }) {
  const { user } = useSession();
  return (
    <Shell allow={['teacher', 'centreAdmin', 'orgAdmin']} nav={staffNav(user?.claims?.role)}>
      {children}
    </Shell>
  );
}

export const AdminShell = ({ children }: { children: ReactNode }) => (
  <Shell allow={['centreAdmin', 'orgAdmin']} nav={ADMIN_NAV}>
    {children}
  </Shell>
);
