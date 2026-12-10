'use client';

import { useState } from 'react';
import { Button, Card, ErrorNote, Field, inputCls } from '@/components/ui';
import { useSession } from '@/lib/session';
import { attempt, useStaff } from '@/lib/staff';

/** What a learner needs to sign in. Shown once, to write on a card or send to a parent. */
export function LoginCard({ name, code, username, password, family }: { name: string; code: string; username: string; password: string; family?: boolean }) {
  const text = `FuNPath sign-in for ${name}\n${family ? 'Family' : 'School'} code: ${code}\nUsername: ${username}\nSecret word: ${password}`;
  return (
    <div className="mb-4 rounded-2xl border-2 border-ink bg-white p-4" data-testid="login-card">
      <div className="font-display text-lg font-bold">✅ {name} can sign in now</div>
      <div className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
        <div>
          <div className="text-xs text-muted">{family ? 'Family code' : 'School code'}</div>
          <div className="font-mono font-bold">{code}</div>
        </div>
        <div>
          <div className="text-xs text-muted">Username</div>
          <div className="font-mono font-bold">{username}</div>
        </div>
        <div>
          <div className="text-xs text-muted">Secret word</div>
          <div className="font-mono font-bold" data-testid="secret-word">
            {password}
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <p className="flex-1 text-xs text-muted">On the sign-in page they tap 🎒 Student. The secret word is shown only once; you can always make a new one.</p>
        <Button size="sm" tone="white" onClick={() => navigator.clipboard?.writeText(text)}>
          📋 Copy
        </Button>
      </div>
    </div>
  );
}

/**
 * Add a learner. Used by teachers (into their class), by school admins
 * (into a centre, class optional) and by parents (into the family).
 */
export function AddLearner({ centreId, level, classId, title }: { centreId: string; level: string; classId?: string; title: string }) {
  const { backend } = useSession();
  const s = useStaff();
  const [f, setF] = useState({ displayName: '', legalName: '', username: '', birthYear: 2014, guardian: '', consent: false });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ username: string; password: string; name: string } | null>(null);
  const under13 = new Date().getFullYear() - f.birthYear < 13;
  if (!backend || !s) return null;
  const family = s.org?.kind === 'family';

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await attempt(async () => {
      const m = await backend.call('createMember', {
        orgId: s.orgId,
        role: 'student',
        centreIds: [centreId],
        displayName: f.displayName,
        username: f.username,
        learner: {
          legalName: f.legalName || f.displayName,
          birthYear: f.birthYear,
          level,
          guardianContact: f.guardian || (family ? s.me?.displayName ?? 'Parent' : ''),
          consentRecorded: family || f.consent,
        },
      });
      if (classId) await backend.call('enrolLearner', { orgId: s.orgId, classId, uid: m.uid });
      return m;
    }, setError);
    setBusy(false);
    if (r) {
      setMade({ username: r.username ?? f.username, password: r.starterPassword ?? '', name: f.displayName });
      setF({ displayName: '', legalName: '', username: '', birthYear: 2014, guardian: '', consent: false });
    }
  };

  return (
    <Card tone="sun" className="animate-pop mb-6">
      {made ? <LoginCard name={made.name} code={s.org?.slug ?? ''} username={made.username} password={made.password} family={family} /> : null}
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-3">
        <Field label={family ? 'Child’s first name' : 'Name shown in class'} hint="First name or nickname">
          <input
            className={inputCls}
            value={f.displayName}
            onChange={(e) => {
              const displayName = e.target.value;
              // Suggest a username from the name until the adult types their own.
              const auto = f.username === f.displayName.toLowerCase().replace(/[^a-z0-9._]/g, '');
              setF({ ...f, displayName, username: auto ? displayName.toLowerCase().replace(/[^a-z0-9._]/g, '') : f.username });
            }}
            placeholder="Kojo"
          />
        </Field>
        {family ? null : (
          <Field label="Full legal name" hint="Private: staff only">
            <input className={inputCls} value={f.legalName} onChange={(e) => setF({ ...f, legalName: e.target.value })} placeholder="Kojo Asante" />
          </Field>
        )}
        <Field label="Username" hint="What they type to sign in (3–24 letters)">
          <input className={inputCls} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, '') })} placeholder="kojo" />
        </Field>
        <Field label="Birth year">
          <input type="number" className={inputCls} value={f.birthYear} min={1990} max={2025} onChange={(e) => setF({ ...f, birthYear: Number(e.target.value) })} />
        </Field>
        {family ? null : (
          <>
            <Field label="Parent or guardian contact" hint="Phone or email">
              <input className={inputCls} value={f.guardian} onChange={(e) => setF({ ...f, guardian: e.target.value })} placeholder="024 123 4567" />
            </Field>
            <div className="flex items-end">
              <label className={`flex w-full cursor-pointer items-start gap-2 rounded-xl border-2 p-3 text-sm ${under13 && !f.consent ? 'border-tomato bg-tomato-soft' : 'border-ink/20 bg-white'}`}>
                <input type="checkbox" className="mt-1 h-4 w-4" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
                <span>
                  <b>Guardian consent recorded</b>
                  {under13 ? <span className="block text-xs">Required: this learner is under 13.</span> : null}
                </span>
              </label>
            </div>
          </>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button tone="leaf" busy={busy} disabled={!f.displayName.trim() || f.username.length < 3 || (!family && under13 && !f.consent)} onClick={submit}>
          Create account
        </Button>
        <ErrorNote error={error} />
      </div>
    </Card>
  );
}

/** "New secret word" for a learner who forgot theirs. */
export function ResetSecret({ uid, name }: { uid: string; name: string }) {
  const { backend } = useSession();
  const s = useStaff();
  const [made, setMade] = useState<{ username: string; password: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!backend || !s) return null;
  if (made)
    return (
      <span className="font-mono text-xs">
        {made.username} / <b>{made.password}</b>
      </span>
    );
  return (
    <span>
      <button
        className="text-xs font-bold text-sky underline disabled:opacity-50"
        disabled={busy}
        onClick={async () => {
          if (!confirm(`Give ${name} a new secret word? The old one stops working.`)) return;
          setBusy(true);
          const r = await attempt(() => backend.call('resetLearnerPassword', { orgId: s.orgId, uid }), setError);
          setBusy(false);
          if (r) setMade({ username: r.username ?? '', password: r.starterPassword });
        }}
      >
        🔑 New secret word
      </button>
      {error ? <span className="block text-xs text-tomato">{error}</span> : null}
    </span>
  );
}
