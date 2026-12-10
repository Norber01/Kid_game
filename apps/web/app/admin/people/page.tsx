'use client';

import type { MemberDoc } from '@funpath/core';
import { creatableRoles, ROLE_LABELS, type Role } from '@funpath/shared';
import { useState } from 'react';
import { AdminShell } from '@/components/shell';
import { Button, Card, ErrorNote, Field, inputCls, Pill, SectionTitle, timeAgo, Toast } from '@/components/ui';
import { useList, useSession } from '@/lib/session';
import { attempt, myCentres, useStaff } from '@/lib/staff';

export default function PeoplePage() {
  return (
    <AdminShell>
      <People />
    </AdminShell>
  );
}

const ROLE_EMOJI: Record<Role, string> = { student: '🧑🏾‍🎓', teacher: '👩🏾‍🏫', centreAdmin: '👩🏾‍💼', orgAdmin: '👨🏾‍💼', superAdmin: '🛡️' };

function People() {
  const s = useStaff();
  const members = useList<MemberDoc>(s ? `orgs/${s.orgId}/members` : null);
  const [filter, setFilter] = useState<Role | 'all'>('all');
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  if (!s) return null;
  const isOrg = s.role === 'orgAdmin';
  const visible = (members ?? []).filter((m) => isOrg || m.data.centreIds.some((c) => s.centreIds.includes(c)));
  const shown = visible.filter((m) => filter === 'all' || m.data.role === filter).sort((a, b) => a.data.role.localeCompare(b.data.role) || a.data.displayName.localeCompare(b.data.displayName));
  const centreName = (id: string) => s.centres.find((c) => c.id === id)?.data.name ?? id;

  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle emoji="👥" title="People">
        <Button onClick={() => setAdding((v) => !v)}>{adding ? 'Close' : '＋ Add staff'}</Button>
      </SectionTitle>
      <p className="-mt-3 mb-5 text-muted">
        Accounts are only created downwards: {isOrg ? 'you add centre admins and teachers' : 'you add teachers in your own centre'}. Teachers add learners from their class page, with guardian consent for under-13s.
      </p>
      {adding ? (
        <AddStaff
          onDone={(m) => {
            setAdding(false);
            setToast(m);
          }}
        />
      ) : null}
      <div className="mb-4 flex flex-wrap gap-2">
        {(['all', 'orgAdmin', 'centreAdmin', 'teacher', 'student'] as const).map((r) => {
          const n = r === 'all' ? visible.length : visible.filter((m) => m.data.role === r).length;
          if (r !== 'all' && n === 0) return null;
          return (
            <button key={r} onClick={() => setFilter(r)} className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${filter === r ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white'}`}>
              {r === 'all' ? 'Everyone' : `${ROLE_EMOJI[r]} ${ROLE_LABELS[r]}s`} · {n}
            </button>
          );
        })}
      </div>
      <div className="overflow-x-auto rounded-[22px] border-2 border-ink bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-sun-soft text-xs tracking-wider uppercase">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">{s.org?.centreWord ?? 'Centre'}</th>
              <th className="px-4 py-3">Sign-in</th>
              <th className="px-4 py-3">Added</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((m) => (
              <tr key={m.id} className="border-t border-ink/10">
                <td className="px-4 py-3 font-bold">
                  {ROLE_EMOJI[m.data.role]} {m.data.displayName}
                </td>
                <td className="px-4 py-3">
                  <Pill tone={m.data.role === 'student' ? 'sky' : m.data.role === 'teacher' ? 'leaf' : 'plum'}>{ROLE_LABELS[m.data.role]}</Pill>
                </td>
                <td className="px-4 py-3">{m.data.role === 'orgAdmin' ? 'All' : m.data.centreIds.map(centreName).join(', ')}</td>
                <td className="px-4 py-3 font-mono text-xs">{m.data.username ? `${s.org?.slug} / ${m.data.username}` : 'email'}</td>
                <td className="px-4 py-3 text-muted">{timeAgo(m.data.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function AddStaff({ onDone }: { onDone: (m: string) => void }) {
  const s = useStaff();
  const { backend } = useSession();
  const roles = s ? creatableRoles(s.role).filter((r) => r !== 'student') : [];
  const centres = s ? myCentres(s) : [];
  const [role, setRole] = useState<Role>(roles.includes('teacher') ? 'teacher' : roles[0] ?? 'teacher');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [centreIds, setCentreIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  if (!s || !backend) return null;
  const chosen = centreIds.length ? centreIds : centres[0] ? [centres[0].id] : [];

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await attempt(() => backend.call('createMember', { orgId: s.orgId, role, centreIds: chosen, displayName: name, email }), setError);
    setBusy(false);
    if (!r) return;
    if (r.setupLink) setLink({ name, url: r.setupLink });
    else onDone(backend.mode === 'demo' ? `${name} added. In the live app you get a link for them to set their password.` : `${name} added.`);
  };

  if (link)
    return (
      <Card tone="leaf" className="animate-pop mb-6">
        <h2 className="text-xl font-bold">✅ {link.name} is added</h2>
        <p className="mt-1 text-sm">
          Send them this one-time link (WhatsApp or email) so they can choose their own password. Nobody else, including you, ever knows it.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input readOnly className={`${inputCls} flex-1 font-mono text-xs`} value={link.url} onFocus={(e) => e.target.select()} />
          <Button tone="white" onClick={() => navigator.clipboard?.writeText(link.url)}>
            📋 Copy
          </Button>
          <Button onClick={() => onDone(`${link.name} added`)}>Done</Button>
        </div>
      </Card>
    );

  return (
    <Card tone="sun" className="animate-pop mb-6">
      <h2 className="text-xl font-bold">Add a staff member</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-3">
        <Field label="Role">
          <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Full name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mr Yaw Darko" />
        </Field>
        <Field label="Work email">
          <input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="yaw@yourschool.org" />
        </Field>
      </div>
      <div className="mt-4">
        <div className="mb-1 text-sm font-bold">{s.org?.centreWord ?? 'Centre'}</div>
        <div className="flex flex-wrap gap-2">
          {centres.map((c) => {
            const on = chosen.includes(c.id);
            return (
              <button
                key={c.id}
                onClick={() => setCentreIds(on ? chosen.filter((x) => x !== c.id) : [...chosen, c.id])}
                className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${on ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white'}`}
              >
                {on ? '✓ ' : ''}
                {c.data.name}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button tone="leaf" busy={busy} disabled={!name.trim() || !email.includes('@') || !chosen.length} onClick={submit}>
          Add {ROLE_LABELS[role].toLowerCase()}
        </Button>
        <ErrorNote error={error} />
      </div>
    </Card>
  );
}
