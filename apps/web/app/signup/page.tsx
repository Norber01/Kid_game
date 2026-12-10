'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Card, ErrorNote, Field, inputCls, Logo } from '@/components/ui';
import { getBackend } from '@/lib/backend';
import { useSession } from '@/lib/session';

const WORDS = ['centre', 'branch', 'school', 'club', 'campus', 'hub'];

export default function SignUp() {
  const { backend, user } = useSession();
  const router = useRouter();
  const [name, setName] = useState(user?.displayName ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgName, setOrgName] = useState('');
  const [word, setWord] = useState('centre');
  const [centres, setCentres] = useState([{ name: '', region: '' }]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ slug: string } | null>(null);

  const needsAccount = !user;
  const Word = word[0]!.toUpperCase() + word.slice(1);
  const plural = /(ch|sh|s|x)$/.test(word) ? `${word}es` : `${word}s`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // On a slow phone the sign-in code may still be loading: wait for it instead of ignoring the tap.
      const backend = await getBackend();
      await backend.ready();
      if (needsAccount) await backend.registerStaff(email, password, name);
      const r = await backend.call('signupOrg', {
        orgName,
        centreWord: word,
        country: 'GH',
        centres: centres.filter((c) => c.name.trim()),
        adminDisplayName: name,
      });
      await backend.refreshClaims();
      setDone({ slug: r.slug });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="dots grid min-h-screen place-items-center px-4">
        <Card className="max-w-lg text-center">
          <div className="animate-pop text-6xl">🎉</div>
          <h1 className="mt-2 text-3xl font-extrabold">{orgName} is ready!</h1>
          <p className="mt-2 text-muted">
            Your learners sign in with the school code <b className="rounded bg-sun-soft px-1 text-ink">{done.slug}</b> plus the username you give them.
          </p>
          <Button className="mt-6" size="lg" onClick={() => router.push('/admin/')}>
            Go to my dashboard →
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="dots min-h-screen px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <Link href="/">
          <Logo />
        </Link>
        <Card className="mt-8">
          <h1 className="text-3xl font-extrabold">Start your organisation 🌱</h1>
          <p className="mt-1 text-muted">Any school, NGO, church group or club signs up the same way. You become its admin.</p>
          <form className="mt-6 space-y-5" onSubmit={submit}>
            {needsAccount ? (
              <div className="grid gap-4 rounded-2xl bg-paper p-4 sm:grid-cols-2">
                <Field label="Your name">
                  <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required />
                </Field>
                <Field label="Email">
                  <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </Field>
                <Field label="Password" hint="At least 8 characters.">
                  <input className={inputCls} type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
                </Field>
              </div>
            ) : (
              <Field label="Your name (shown to your staff)">
                <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
            )}
            <Field label="Organisation name">
              <input className={inputCls} placeholder="e.g. Bright Futures Foundation" value={orgName} onChange={(e) => setOrgName(e.target.value)} required />
            </Field>
            <Field label="What do you call each location?">
              <div className="flex flex-wrap gap-2">
                {WORDS.map((w) => (
                  <button
                    type="button"
                    key={w}
                    onClick={() => setWord(w)}
                    className={`rounded-full border-2 px-3 py-1 font-bold ${word === w ? 'border-ink bg-sun' : 'border-ink/20 bg-white'}`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </Field>
            <div>
              <div className="mb-2 text-sm font-bold">Your {plural}</div>
              <div className="space-y-2">
                {centres.map((c, i) => (
                  <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                    <input
                      className={inputCls}
                      placeholder={`${Word} name`}
                      value={c.name}
                      onChange={(e) => setCentres(centres.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      required={i === 0}
                    />
                    <input
                      className={inputCls}
                      placeholder="Region (no street address)"
                      value={c.region}
                      onChange={(e) => setCentres(centres.map((x, j) => (j === i ? { ...x, region: e.target.value } : x)))}
                    />
                    <button type="button" className="px-2 text-xl" onClick={() => setCentres(centres.filter((_, j) => j !== i))} disabled={centres.length === 1} aria-label="Remove">
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              <Button type="button" tone="white" size="sm" className="mt-2" onClick={() => setCentres([...centres, { name: '', region: '' }])}>
                + Add another {word}
              </Button>
            </div>
            <ErrorNote error={error} />
            <Button size="lg" className="w-full" busy={busy}>
              Create {orgName || 'organisation'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
