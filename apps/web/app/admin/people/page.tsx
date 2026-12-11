'use client';

import type { MemberDoc } from '@funpath/core';
import { creatableRoles, ROLE_LABELS, type Role } from '@funpath/shared';
import { useState } from 'react';
import { AddLearner, CodesPanel, LoginCard } from '@/components/learner-accounts';
import { AdminShell } from '@/components/shell';
import { Button, Card, ErrorNote, Field, inputCls, Pill, SectionTitle, timeAgo } from '@/components/ui';
import { useList, useSession } from '@/lib/session';
import { attempt, isViewOnly, myCentres, useStaff } from '@/lib/staff';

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
  const [adding, setAdding] = useState<'staff' | 'learner' | null>(null);
  if (!s) return null;
  const isOrg = s.role === 'orgAdmin';
  const family = s.org?.kind === 'family';
  const schoolBoss = isViewOnly(s);
  const seats = s.org?.billing.seats ?? 0;
  const learnerCount = (members ?? []).filter((m) => m.data.role === 'student' && m.data.status === 'active').length;
  const visible = (members ?? []).filter((m) => isOrg || m.data.centreIds.some((c) => s.centreIds.includes(c)));
  const shown = visible.filter((m) => filter === 'all' || m.data.role === filter).sort((a, b) => a.data.role.localeCompare(b.data.role) || a.data.displayName.localeCompare(b.data.displayName));
  const centreName = (id: string) => s.centres.find((c) => c.id === id)?.data.name ?? id;

  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle emoji={family ? '🧒🏾' : '👥'} title={family ? 'My children' : 'People'}>
        <div className="flex flex-wrap gap-2">
          {schoolBoss ? null : (
            <Button tone={adding === 'learner' ? 'white' : 'sun'} onClick={() => setAdding(adding === 'learner' ? null : 'learner')}>
              {adding === 'learner' ? 'Close' : family ? '＋ Add a child' : '＋ Add learner'}
            </Button>
          )}
          {family ? null : (
            <Button tone="white" onClick={() => setAdding(adding === 'staff' ? null : 'staff')}>
              {adding === 'staff' ? 'Close' : '＋ Add teacher'}
            </Button>
          )}
        </div>
      </SectionTitle>
      <p className="-mt-3 mb-5 text-muted">
        {family ? 'Add each child with just their name. ' : schoolBoss ? 'Add teachers with just their name. Teachers add their students. ' : isOrg ? 'Add teachers and learners with just their name. ' : 'Add teachers and learners in your own centre with just their name. '}
        <b className="text-ink">
          {learnerCount} of {seats}
        </b>{' '}
        learner places used.
      </p>
      <CodesPanel />
      {adding === 'staff' ? <AddStaff /> : null}
      {adding === 'learner' ? <AdminAddLearner /> : null}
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
              <th className="px-4 py-3">Signs in as</th>
              <th className="px-4 py-3">Contact</th>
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
                <td className="px-4 py-3 font-mono text-xs">
                  {m.data.role === 'orgAdmin' ? 'email + password' : m.data.username ? `${m.data.role === 'student' ? '🎒' : '👩🏾‍🏫'} ${m.data.username}` : '—'}
                </td>
                <td className="px-4 py-3 text-xs text-muted">{[m.data.contact?.phone, m.data.contact?.email].filter(Boolean).join(' · ') || '—'}</td>
                <td className="px-4 py-3 text-muted">{timeAgo(m.data.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** An admin adds a learner to a centre, and optionally straight into a class. */
function AdminAddLearner() {
  const s = useStaff();
  const centres = s ? myCentres(s) : [];
  const [centreId, setCentreId] = useState('');
  const [classId, setClassId] = useState('');
  if (!s) return null;
  const family = s.org?.kind === 'family';
  const centre = centreId || centres[0]?.id || '';
  const classes = s.classes.filter((k) => k.data.centreId === centre);
  const cls = classes.find((k) => k.id === classId);
  return (
    <div>
      {family || (centres.length < 2 && !classes.length) ? null : (
        <div className="mb-3 flex flex-wrap gap-3">
          {centres.length > 1 ? (
            <Field label={s.org?.centreWord ?? 'Centre'}>
              <select className={inputCls} value={centre} onChange={(e) => (setCentreId(e.target.value), setClassId(''))}>
                {centres.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.data.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="Put them in a class (optional)">
            <select className={inputCls} value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">No class yet</option>
              {classes.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.data.emoji} {k.data.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
      <AddLearner
        key={centre + classId}
        centreId={centre}
        level={cls?.data.level ?? 'P4'}
        classId={family ? undefined : classId || undefined}
        title={family ? 'Add a child' : cls ? `Add a learner to ${cls.data.name}` : 'Add a learner'}
      />
    </div>
  );
}

/** Add a teacher (or centre admin): a name is enough. Email and phone are optional. */
function AddStaff() {
  const s = useStaff();
  const { backend } = useSession();
  const roles = s ? creatableRoles(s.role).filter((r) => r !== 'student') : [];
  const centres = s ? myCentres(s) : [];
  const [role, setRole] = useState<Role>(roles.includes('teacher') ? 'teacher' : roles[0] ?? 'teacher');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [more, setMore] = useState(false);
  const [centreIds, setCentreIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ name: string; username: string } | null>(null);
  if (!s || !backend) return null;
  const chosen = centreIds.length ? centreIds : centres[0] ? [centres[0].id] : [];

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await attempt(
      () => backend.call('createMember', { orgId: s.orgId, role, centreIds: chosen, displayName: name, email: email || undefined, phone: phone || undefined }),
      setError,
    );
    setBusy(false);
    if (!r) return;
    setMade({ name: r.displayName, username: r.username });
    setName('');
    setEmail('');
    setPhone('');
  };

  return (
    <Card tone="sun" className="animate-pop mb-6">
      {made ? <LoginCard name={made.name} code={s.staffCode} username={made.username} teacher /> : null}
      <h2 className="text-xl font-bold">Add a teacher</h2>
      <form
        className="mt-3 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && chosen.length) void submit();
        }}
      >
        <div className="min-w-[14rem] flex-1">
          <Field label="Name" hint="As students call them, e.g. Mr Yaw Darko">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mr Yaw Darko" />
          </Field>
        </div>
        {roles.length > 1 ? (
          <Field label="Role">
            <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        {more ? (
          <>
            <Field label="Phone" hint="Optional">
              <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="024 123 4567" />
            </Field>
            <Field label="Email" hint="Optional">
              <input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="yaw@yourschool.org" />
            </Field>
          </>
        ) : null}
        <Button tone="leaf" busy={busy} disabled={!name.trim() || !chosen.length}>
          ➕ Add
        </Button>
      </form>
      {!more ? (
        <button type="button" className="mt-2 text-xs font-bold text-sky underline" onClick={() => setMore(true)}>
          + Phone or email (optional)
        </button>
      ) : null}
      {centres.length > 1 ? (
        <div className="mt-4">
          <div className="mb-1 text-sm font-bold">{s.org?.centreWord ?? 'Centre'}</div>
          <div className="flex flex-wrap gap-2">
            {centres.map((c) => {
              const on = chosen.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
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
      ) : null}
      <ErrorNote error={error} />
    </Card>
  );
}
