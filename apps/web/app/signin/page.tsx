'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { homeFor } from '@/components/shell';
import { Button, Card, ErrorNote, Field, inputCls, Logo } from '@/components/ui';
import { getBackend } from '@/lib/backend';
import { useSession } from '@/lib/session';
import { DEMO_PASSWORD } from '@/lib/demo-seed';

export default function SignIn() {
  const { backend, user } = useSession();
  const router = useRouter();
  const [tab, setTab] = useState<'learner' | 'staff'>('learner');
  const [org, setOrg] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = (b = backend) => {
    const u = b?.currentUser();
    router.push(u?.claims ? homeFor(u.claims.role) : '/signup/');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // On a slow phone the sign-in code may still be loading: wait for it instead of ignoring the tap.
      const backend = await getBackend();
      await backend.ready();
      if (tab === 'learner') await backend.signInLearner(org, username, password);
      else await backend.signInStaff(email, password);
      go(backend);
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
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-paper p-1">
              {(['learner', 'staff'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`rounded-xl py-2 font-bold ${tab === t ? 'border-2 border-ink bg-white shadow-[0_2px_0_0_#142050]' : 'text-muted'}`}
                >
                  {t === 'learner' ? '🎒 I am a learner' : '👩🏾‍🏫 I am staff'}
                </button>
              ))}
            </div>
            <form className="mt-5 space-y-4" onSubmit={submit}>
              {tab === 'learner' ? (
                <>
                  <Field label="School code" hint="Your teacher gives you this, e.g. sunrise-learning-hub-xxxx">
                    <input className={inputCls} value={org} onChange={(e) => setOrg(e.target.value)} required autoCapitalize="none" />
                  </Field>
                  <Field label="Username">
                    <input className={inputCls} value={username} onChange={(e) => setUsername(e.target.value)} required autoCapitalize="none" autoComplete="username" />
                  </Field>
                </>
              ) : (
                <Field label="Email">
                  <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
                </Field>
              )}
              <Field label="Password">
                <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
              </Field>
              <ErrorNote error={error} />
              <Button className="w-full" size="lg" busy={busy}>
                Sign in
              </Button>
            </form>
            <p className="mt-4 text-sm text-muted">
              New organisation?{' '}
              <Link className="font-bold text-sky underline" href="/signup/">
                Set it up in two minutes
              </Link>
            </p>
            {user ? (
              <p className="mt-2 text-sm text-muted">
                Signed in as {user.displayName}.{' '}
                <button className="font-bold underline" onClick={() => go()}>
                  Continue
                </button>
              </p>
            ) : null}
          </Card>

          {backend?.mode === 'demo' ? (
            <div>
              <div className="inline-block rounded-full border-2 border-ink bg-plum px-3 py-1 text-sm font-bold text-white">✨ Demo mode</div>
              <h2 className="mt-3 text-3xl font-extrabold">Try it as…</h2>
              <p className="mt-1 text-muted">A whole demo school is ready: Sunrise Learning Hub, with two branches, teachers, 13 learners and a tomato market in week 4.</p>
              <div className="mt-5 grid gap-3">
                {personas.map((p) => (
                  <button
                    key={p.uid}
                    onClick={async () => {
                      await backend.signInAs!(p.uid);
                      go();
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
                Or sign in with a form: learner <b>kofi</b>, school code <b>{personas[0]?.orgSlug}</b>, staff <b>adjoa@sunrise.demo</b>; password <b>{DEMO_PASSWORD}</b>.{' '}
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
