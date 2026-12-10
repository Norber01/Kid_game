'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { OrgDoc } from '@funpath/core';
import { isPaid } from '@funpath/shared';
import { homeFor } from '@/components/shell';
import { Button, Card, ErrorNote, Field, inputCls, Logo } from '@/components/ui';
import { getBackend, type Backend } from '@/lib/backend';
import { useSession } from '@/lib/session';
import { DEMO_PASSWORD } from '@/lib/demo-seed';

type Door = 'learner' | 'teacher' | 'owner';
const DOORS: { id: Door; emoji: string; label: string }[] = [
  { id: 'learner', emoji: '🎒', label: 'Student' },
  { id: 'teacher', emoji: '👩🏾‍🏫', label: 'Teacher' },
  { id: 'owner', emoji: '🏫', label: 'School / Parent' },
];

export default function SignIn() {
  const { backend, user } = useSession();
  const router = useRouter();
  const [tab, setTab] = useState<Door>('learner');
  const [code, setCode] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Send each person to their home, unless their school or family has not paid. */
  const go = async (b: Backend | null = backend) => {
    const u = b?.currentUser();
    if (!b || !u?.claims) return router.push('/signup/');
    const { role, orgId } = u.claims;
    if (role !== 'superAdmin') {
      const org = await b.get<OrgDoc>(`orgs/${orgId}`);
      if (org && !isPaid(org.billing, Date.now())) {
        if (role === 'orgAdmin') return router.push('/admin/billing/');
        await b.signOut();
        throw new Error(
          org.kind === 'family'
            ? `${org.name} has not paid for FuNPath yet. Ask your parent or guardian to pay, then try again.`
            : `${org.name} has not activated FuNPath yet. Ask your school to pay, then try again.`,
        );
      }
    }
    router.push(homeFor(role));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // On a slow phone the sign-in code may still be loading: wait for it instead of ignoring the tap.
      const backend = await getBackend();
      await backend.ready();
      if (tab === 'owner') await backend.signInStaff(email, password);
      else await backend.signInWithCode(code, username);
      await go(backend);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const personas = backend?.personas?.() ?? [];

  return (
    <div className="dots min-h-screen px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/">
          <Logo />
        </Link>
        <div className="mt-8 grid gap-8 md:grid-cols-[1fr_1.1fr]">
          <Card className="self-start">
            <h1 className="text-3xl font-extrabold">Welcome back! 👋🏾</h1>
            <p className="mt-1 text-muted">Who is signing in?</p>
            <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-paper p-1">
              {DOORS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setTab(d.id)}
                  className={`rounded-xl px-1 py-2 text-sm font-bold leading-tight ${tab === d.id ? 'border-2 border-ink bg-white shadow-[0_2px_0_0_#142050]' : 'text-muted'}`}
                >
                  <span className="block text-2xl">{d.emoji}</span>
                  {d.label}
                </button>
              ))}
            </div>
            <form className="mt-5 space-y-4" onSubmit={submit}>
              {tab === 'owner' ? (
                <>
                  <Field label="Email">
                    <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
                  </Field>
                  <Field label="Password">
                    <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
                  </Field>
                </>
              ) : (
                <>
                  <Field
                    label={tab === 'learner' ? 'Student code' : 'Teacher code'}
                    hint={tab === 'learner' ? 'Your teacher or parent gives you this, e.g. SUNRISE-K7P2QM' : 'Your school gives you this. It is different from the student code.'}
                  >
                    <input
                      className={`${inputCls} font-mono uppercase`}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      required
                      autoCapitalize="characters"
                      autoComplete="off"
                      placeholder="SUNRISE-K7P2QM"
                    />
                  </Field>
                  <Field label="Your name" hint={tab === 'learner' ? 'Your first name (e.g. kofi), or the name your teacher gave you' : 'As your school added you, e.g. Mr Yaw Darko'}>
                    <input className={inputCls} value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" />
                  </Field>
                </>
              )}
              <ErrorNote error={error} />
              <Button className="w-full" size="lg" busy={busy}>
                Sign in
              </Button>
            </form>
            {tab === 'owner' ? (
              <p className="mt-4 text-sm text-muted">
                New here?{' '}
                <Link className="font-bold text-sky underline" href="/signup/">
                  Open an account for your school or family
                </Link>
              </p>
            ) : tab === 'teacher' ? (
              <p className="mt-4 text-sm text-muted">Your school adds you, then gives you the teacher code. No password needed.</p>
            ) : (
              <p className="mt-4 text-sm text-muted">No code? Your school or parent adds you first, then gives you the code.</p>
            )}
            {user ? (
              <p className="mt-2 text-sm text-muted">
                Signed in as {user.displayName}.{' '}
                <button className="font-bold underline" onClick={() => go().catch((e: Error) => setError(e.message))}>
                  Continue
                </button>
              </p>
            ) : null}
          </Card>

          {backend?.mode === 'demo' ? (
            <div>
              <div className="inline-block rounded-full border-2 border-ink bg-plum px-3 py-1 text-sm font-bold text-white">✨ Demo mode</div>
              <h2 className="mt-3 text-3xl font-extrabold">Try it as…</h2>
              <p className="mt-1 text-muted">A paid demo school (Sunrise Learning Hub) with teachers, 13 learners and a tomato market in week 4; a family; and a school that has not paid yet, so you can see the lock.</p>
              <div className="mt-5 grid gap-3">
                {personas.map((p) => (
                  <button
                    key={p.uid}
                    onClick={async () => {
                      await backend.signInAs!(p.uid);
                      setError(null);
                      await go().catch((e: Error) => setError(e.message));
                    }}
                    className="btn-pop flex items-center gap-4 rounded-3xl border-2 border-ink bg-white p-4 text-left hover:bg-sun-soft"
                  >
                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-sun-soft text-3xl">{p.emoji}</span>
                    <span className="flex-1">
                      <span className="block font-display text-xl font-bold">{p.displayName}</span>
                      <span className="block text-sm font-bold text-plum">{p.role}</span>
                      <span className="block text-sm text-muted">{p.blurb}</span>
                    </span>
                    <span className="text-2xl">→</span>
                  </button>
                ))}
              </div>
              <div className="mt-4 rounded-2xl border-2 border-dashed border-ink/20 p-3 text-xs text-muted">
                Or sign in with a form: 🎒 student code <b>{personas[0]?.code}</b>, name <b>kofi</b>; 👩🏾‍🏫 teacher code <b>{personas[1]?.code}</b>, name <b>Ms Adjoa Boateng</b>; 🏫 school <b>kwame@sunrise.demo</b>, password <b>{DEMO_PASSWORD}</b>.{' '}
                <button className="font-bold text-tomato underline" onClick={() => backend.reset?.().then(() => location.reload())}>
                  Reset demo data
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
