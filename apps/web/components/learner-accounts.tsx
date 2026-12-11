'use client';

import { GHANA_LEVELS } from '@funpath/shared';
import { useState } from 'react';
import { Button, Card, ErrorNote, Field, inputCls } from '@/components/ui';
import { useSession } from '@/lib/session';
import { attempt, useStaff } from '@/lib/staff';

/** What a new person needs to sign in: their organisation's code and their username. */
export function LoginCard({ name, code, username, teacher }: { name: string; code: string | null; username: string; teacher?: boolean }) {
  const door = teacher ? '👩🏾‍🏫 Teacher' : '🎒 Student';
  const text = `FuNPath sign-in for ${name}\nTap ${door} on the sign-in page.\n${teacher ? 'Teacher' : 'Student'} code: ${code ?? '(ask your school)'}\nName: ${username}`;
  return (
    <div className="mb-4 rounded-2xl border-2 border-ink bg-white p-4" data-testid="login-card">
      <div className="font-display text-lg font-bold">✅ {name} can sign in now</div>
      <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <div className="text-xs text-muted">{teacher ? 'Teacher code' : 'Student code'}</div>
          <div className="font-mono font-bold" data-testid="login-code">
            {code ?? 'Ask the school admin'}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted">Name to type</div>
          <div className="font-mono font-bold" data-testid="login-username">
            {username}
          </div>
          <div className="text-xs text-muted">or their full name: {name}</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <p className="flex-1 text-xs text-muted">On the sign-in page they tap {door}, type the code and their name. That’s all.</p>
        <Button size="sm" tone="white" onClick={() => navigator.clipboard?.writeText(text)}>
          📋 Copy
        </Button>
      </div>
    </div>
  );
}

/** One code with Copy and (for the boss) "Make a new code". */
function CodeRow({ label, hint, code, which, canChange }: { label: string; hint: string; code: string | null; which: 'student' | 'staff'; canChange: boolean }) {
  const { backend } = useSession();
  const s = useStaff();
  const [shown, setShown] = useState(code);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const value = shown ?? code;
  return (
    <div className="rounded-2xl border-2 border-ink bg-white p-4">
      <div className="text-sm font-bold">{label}</div>
      <div className="mt-1 font-mono text-2xl font-extrabold tracking-wide" data-testid={`${which}-code`}>
        {value ?? '—'}
      </div>
      <p className="mt-1 text-xs text-muted">{hint}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          tone="white"
          disabled={!value}
          onClick={() => {
            void navigator.clipboard?.writeText(value ?? '');
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? '✅ Copied' : '📋 Copy'}
        </Button>
        {canChange && backend && s ? (
          <Button
            size="sm"
            tone="white"
            busy={busy}
            onClick={async () => {
              if (!confirm(`Make a new ${label.toLowerCase()}? The old one stops working, so give everyone the new one.`)) return;
              setBusy(true);
              const r = await attempt(() => backend.call('rotateCode', { orgId: s.orgId, which }), setError);
              setBusy(false);
              if (r) setShown(r.code);
            }}
          >
            🔄 Make a new code
          </Button>
        ) : null}
      </div>
      <ErrorNote error={error} />
    </div>
  );
}

/** The codes people sign in with. The boss shares them; teachers see the student code. */
export function CodesPanel() {
  const s = useStaff();
  if (!s) return null;
  const family = s.org?.kind === 'family';
  const boss = s.role === 'orgAdmin';
  return (
    <Card tone="sky" className="mb-6">
      <h2 className="text-xl font-bold">🔑 Sign-in codes</h2>
      <p className="text-sm text-muted">
        {family
          ? 'Your children sign in with this code and their name. Keep it in the family.'
          : 'People sign in with a code and their name. No emails or passwords for teachers and students.'}
      </p>
      <div className={`mt-3 grid gap-3 ${!family && s.staffCode ? 'md:grid-cols-2' : ''}`}>
        <CodeRow
          key={`student-${s.studentCode}`}
          label={family ? 'Family code' : 'Student code'}
          hint={family ? 'Children tap 🎒 Student, type this code and their name.' : 'Give this to students. They tap 🎒 Student, type this code and their name.'}
          code={s.studentCode}
          which="student"
          canChange={boss}
        />
        {!family && s.staffCode ? (
          <CodeRow
            key={`staff-${s.staffCode}`}
            label="Teacher code"
            hint="Staff only: never give it to students. Teachers tap 👩🏾‍🏫 Teacher, type this code and their name."
            code={s.staffCode}
            which="staff"
            canChange={boss}
          />
        ) : null}
      </div>
    </Card>
  );
}

/**
 * Add a learner: a name is enough. Used by teachers (into their class), by
 * school admins (into a centre, class optional) and by parents (into the family).
 */
export function AddLearner({ centreId, level, classId, title }: { centreId: string; level: string; classId?: string; title: string }) {
  const { backend } = useSession();
  const s = useStaff();
  const [f, setF] = useState({ displayName: '', birthYear: '', phone: '' });
  const [childLevel, setChildLevel] = useState(level);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ username: string; name: string } | null>(null);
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
        phone: f.phone || undefined,
        learner: { level: family ? childLevel : level, birthYear: f.birthYear ? Number(f.birthYear) : undefined, guardianContact: f.phone || undefined },
      });
      if (classId) await backend.call('enrolLearner', { orgId: s.orgId, classId, uid: m.uid });
      return m;
    }, setError);
    setBusy(false);
    if (r) {
      setMade({ username: r.username, name: r.displayName });
      setF({ displayName: '', birthYear: '', phone: '' });
    }
  };

  return (
    <Card tone="sun" className="animate-pop mb-6">
      {made ? <LoginCard name={made.name} code={s.studentCode} username={made.username} /> : null}
      <h2 className="text-xl font-bold">{title}</h2>
      <form
        className="mt-3 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (f.displayName.trim()) void submit();
        }}
      >
        <div className="min-w-[14rem] flex-1">
          <Field label={family ? 'Child’s name' : 'Student’s name'} hint="First name and surname, e.g. Kojo Asante">
            <input className={inputCls} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} placeholder="Kojo Asante" />
          </Field>
        </div>
        {family ? (
          <Field label="Class" hint="Lessons match this class">
            <select className={inputCls} value={childLevel} onChange={(e) => setChildLevel(e.target.value)} data-testid="child-level">
              {GHANA_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        {more ? (
          <>
            <Field label="Birth year" hint="Optional">
              <input type="number" className={`${inputCls} w-32`} value={f.birthYear} min={1990} max={2030} onChange={(e) => setF({ ...f, birthYear: e.target.value })} placeholder="2014" />
            </Field>
            {family ? null : (
              <Field label="Parent’s phone" hint="Optional">
                <input className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="024 123 4567" />
              </Field>
            )}
          </>
        ) : null}
        <Button tone="leaf" busy={busy} disabled={!f.displayName.trim()}>
          ➕ Add
        </Button>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {more ? null : (
          <button type="button" className="text-xs font-bold text-sky underline" onClick={() => setMore(true)}>
            + Birth year or parent’s phone (optional)
          </button>
        )}
        <ErrorNote error={error} />
      </div>
    </Card>
  );
}
