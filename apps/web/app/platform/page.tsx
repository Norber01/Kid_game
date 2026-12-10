'use client';

import type { OrgDoc } from '@funpath/core';
import { isPaid, planById, plansFor } from '@funpath/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Card, ErrorNote, inputCls, Logo, Pill, SectionTitle, Toast } from '@/components/ui';
import { useList, useSession } from '@/lib/session';
import { attempt } from '@/lib/staff';

const fmtDate = (ms: number) => (ms ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** For the people who run FuNPath: every school and family, and opening one by hand. */
export default function PlatformPage() {
  const { user, loading, backend } = useSession();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading) return null;

  const staff = user?.claims?.role === 'superAdmin';
  return (
    <div className="dots min-h-screen px-4 py-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between">
          <Link href="/">
            <Logo />
          </Link>
          {user ? (
            <button className="text-sm font-bold underline" onClick={() => backend?.signOut().then(() => router.replace('/signin/'))}>
              Sign out
            </button>
          ) : null}
        </div>
        {staff ? (
          <Orgs />
        ) : (
          <Card className="mx-auto mt-10 max-w-lg">
            <h1 className="text-2xl font-extrabold">🛡️ FuNPath staff</h1>
            {!user ? (
              <p className="mt-2 text-muted">
                Sign in first (School / Parent door, with your FuNPath email), then come back here.{' '}
                <Link className="font-bold text-sky underline" href="/signin/">
                  Sign in
                </Link>
              </p>
            ) : (
              <>
                <p className="mt-2 text-muted">
                  If your email is on the FuNPath staff list, claim staff access once. In the live app, confirm your email first.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {backend?.verifyEmail ? (
                    <Button
                      tone="white"
                      busy={busy}
                      onClick={async () => {
                        setBusy(true);
                        const r = await attempt(() => backend.verifyEmail!(), setError);
                        setBusy(false);
                        if (r === 'sent') setNote('We sent you an email. Open the link, then press “Claim staff access”.');
                        if (r === 'verified') setNote('Your email is confirmed.');
                      }}
                    >
                      ✉️ Confirm my email
                    </Button>
                  ) : null}
                  <Button
                    busy={busy}
                    onClick={async () => {
                      if (!backend) return;
                      setBusy(true);
                      setError(null);
                      const r = await attempt(() => backend.call('claimPlatformAdmin', {}), setError);
                      setBusy(false);
                      if (r) setNote('Done. Welcome to the FuNPath team.');
                    }}
                  >
                    Claim staff access
                  </Button>
                </div>
                {note ? <p className="mt-3 text-sm font-bold text-leaf">{note}</p> : null}
                <ErrorNote error={error} />
              </>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}

function Orgs() {
  const { backend } = useSession();
  const orgs = useList<OrgDoc>('orgs');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const now = Date.now();
  const list = (orgs ?? [])
    .filter((o) => !q || `${o.data.name} ${o.data.slug}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.data.createdAt - a.data.createdAt);
  const paidCount = (orgs ?? []).filter((o) => isPaid(o.data.billing, now)).length;

  return (
    <div className="mt-6">
      <SectionTitle emoji="🛡️" title="All schools and families" />
      <p className="-mt-3 mb-4 text-muted">
        {orgs?.length ?? 0} accounts · {paidCount} paid and open · {(orgs?.length ?? 0) - paidCount} waiting for payment
      </p>
      <input className={`${inputCls} mb-4 max-w-sm`} placeholder="Search by name or code" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="overflow-x-auto rounded-[22px] border-2 border-ink bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-sun-soft text-xs tracking-wider uppercase">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Short name</th>
              <th className="px-4 py-3">Kind</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Paid until</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {list.map((o) => {
              const paid = isPaid(o.data.billing, now);
              return (
                <tr key={o.id} className="border-t border-ink/10 align-top">
                  <td className="px-4 py-3 font-bold">{o.data.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{o.data.slug}</td>
                  <td className="px-4 py-3">{o.data.kind === 'family' ? '👨🏾‍👩🏾‍👧🏾 Family' : '🏫 School'}</td>
                  <td className="px-4 py-3">{planById(o.data.billing?.planId)?.name ?? '—'}</td>
                  <td className="px-4 py-3">
                    <Pill tone={paid ? 'leaf' : 'tomato'}>{paid ? fmtDate(o.data.billing.paidUntil) : 'Not paid'}</Pill>
                  </td>
                  <td className="px-4 py-3">
                    {open === o.id ? (
                      <Grant
                        org={o.data}
                        orgId={o.id}
                        onDone={(m) => {
                          setOpen(null);
                          setToast(m);
                        }}
                      />
                    ) : (
                      <Button size="sm" tone="white" onClick={() => setOpen(o.id)} disabled={!backend}>
                        Open by hand
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function Grant({ org, orgId, onDone }: { org: OrgDoc; orgId: string; onDone: (m: string) => void }) {
  const { backend } = useSession();
  const plans = plansFor(org.kind);
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [months, setMonths] = useState(plans[0]?.months ?? 4);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="w-64 space-y-2">
      <select className={inputCls} value={planId} onChange={(e) => setPlanId(e.target.value)}>
        {plans.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} ({p.seats} learners)
          </option>
        ))}
      </select>
      <select className={inputCls} value={months} onChange={(e) => setMonths(Number(e.target.value))}>
        {[1, 2, 3, 4, 6, 8, 12].map((m) => (
          <option key={m} value={m}>
            {m} month{m > 1 ? 's' : ''}
          </option>
        ))}
      </select>
      <input className={inputCls} placeholder="Note, e.g. paid cash, receipt 104" value={note} onChange={(e) => setNote(e.target.value)} />
      <Button
        size="sm"
        tone="leaf"
        busy={busy}
        onClick={async () => {
          if (!backend) return;
          setBusy(true);
          const r = await attempt(() => backend.call('grantAccess', { orgId, planId, months, note }), setError);
          setBusy(false);
          if (r) onDone(`${org.name} is open until ${fmtDate(r.paidUntil)}`);
        }}
      >
        Open {org.name}
      </Button>
      <ErrorNote error={error} />
    </div>
  );
}
