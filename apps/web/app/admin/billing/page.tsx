'use client';

import Link from 'next/link';
import type { Doc, PaymentDoc } from '@funpath/core';
import { formatMoney, isPaid, planById, plansFor } from '@funpath/shared';
import { useEffect, useRef, useState } from 'react';
import { AdminShell } from '@/components/shell';
import { Button, Card, Confetti, ErrorNote, Pill, SectionTitle } from '@/components/ui';
import { useList, useParam, useSession } from '@/lib/session';
import { attempt, useStaff } from '@/lib/staff';

export default function BillingPage() {
  return (
    <AdminShell>
      <Billing />
    </AdminShell>
  );
}

const fmtDate = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function Billing() {
  const s = useStaff();
  const { backend } = useSession();
  const reference = useParam('reference');
  const payments = useList<PaymentDoc>(s?.role === 'orgAdmin' ? `orgs/${s.orgId}/payments` : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<'paid' | 'pending' | 'failed' | null>(null);
  const confirmed = useRef(false);

  // Back from the payment page: check the payment with the server.
  useEffect(() => {
    if (!s || !backend || !reference || confirmed.current) return;
    confirmed.current = true;
    setBusy('confirm');
    attempt(() => backend.call('confirmPayment', { orgId: s.orgId, reference }), setError).then((r) => {
      setBusy(null);
      if (r) setResult(r.status);
      window.history.replaceState(null, '', window.location.pathname);
    });
  }, [s, backend, reference]);

  if (!s?.org || !backend) return null;
  const org = s.org;
  const family = org.kind === 'family';
  const paid = isPaid(org.billing, Date.now());
  const current = planById(org.billing.planId);
  const isOrgAdmin = s.role === 'orgAdmin';

  const pay = async (planId: string) => {
    setBusy(planId);
    setError(null);
    const r = await attempt(
      () => backend.call('startCheckout', { orgId: s.orgId, planId, callbackUrl: `${window.location.origin}/admin/billing/` }),
      setError,
    );
    if (r) window.location.href = r.authorizationUrl;
    else setBusy(null);
  };

  return (
    <div className="mx-auto max-w-5xl">
      <Confetti show={result === 'paid'} />
      <SectionTitle emoji="💳" title="Plan & billing" />

      {result === 'paid' ? (
        <Card tone="leaf" className="animate-pop mb-6">
          <h2 className="text-2xl font-extrabold">🎉 Payment received. {org.name} is open!</h2>
          <p className="mt-1">
            {family
              ? 'Now add your children on the “My children” page (a name is enough) and give them the family code.'
              : 'Now add your teachers and students on the People page (a name is enough) and share the codes. Teachers can create classes and add their own students.'}
          </p>
        </Card>
      ) : result === 'pending' ? (
        <Card tone="sun" className="mb-6">⏳ Your payment is still being processed (Mobile Money can take a minute). Refresh this page shortly.</Card>
      ) : result === 'failed' ? (
        <Card tone="tomato" className="mb-6">The payment did not go through. Nothing was charged; please try again.</Card>
      ) : busy === 'confirm' ? (
        <Card className="mb-6">Checking your payment…</Card>
      ) : null}

      <Card className="mb-6 flex flex-wrap items-center gap-4">
        <div className="text-5xl">{paid ? '✅' : '🔒'}</div>
        <div className="min-w-0 flex-1">
          <div className="font-display text-2xl font-bold">
            {paid ? `${current?.name ?? 'Paid'} plan · open` : `${org.name} is not open yet`}
          </div>
          <div className="text-sm text-muted">
            {paid
              ? `Paid until ${fmtDate(org.billing.paidUntil)}. ${org.billing.seats} learner places.`
              : family
                ? 'Choose the family plan below. Your children can sign in as soon as it is paid.'
                : 'Choose a plan below. Until it is paid, your teachers and learners cannot sign in.'}
          </div>
          <div className="mt-2 text-sm">
            🔑 Sign-in codes are on the{' '}
            <Link className="font-bold text-sky underline" href="/admin/people/">
              {family ? 'My children' : 'People'} page
            </Link>
            .
          </div>
        </div>
        <Pill tone={paid ? 'leaf' : 'tomato'}>{paid ? 'Active' : 'Not paid'}</Pill>
      </Card>

      {isOrgAdmin ? (
        <>
          <h2 className="mb-3 text-xl font-bold">{paid ? 'Renew or upgrade' : 'Choose a plan'}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {plansFor(org.kind).map((p) => (
              <Card key={p.id} tone={p.id === current?.id && paid ? 'sky' : undefined} className="flex flex-col">
                <div className="font-display text-2xl font-extrabold">{p.name}</div>
                <div className="mt-1 text-3xl font-extrabold text-tomato">
                  {formatMoney(p.pricePesewas)}
                  <span className="text-base font-bold text-muted"> / term ({p.months} months)</span>
                </div>
                <p className="mt-2 flex-1 text-sm text-muted">{p.blurb}</p>
                <ul className="mt-2 space-y-1 text-sm">
                  <li>✔ All lessons, quizzes and games</li>
                  <li>✔ Business World and Create Studio</li>
                  <li>✔ Progress for {family ? 'parents' : 'teachers and admins'}</li>
                </ul>
                <Button className="mt-4" busy={busy === p.id} disabled={!!busy} onClick={() => pay(p.id)}>
                  {paid && p.id === current?.id ? 'Add another term' : `Pay ${formatMoney(p.pricePesewas)}`}
                </Button>
              </Card>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">
            📱 Pay with MTN MoMo, Telecel Cash, AirtelTigo Money, card or bank, securely through Paystack. Paying early adds time on to the end of your plan.
            Prefer cash or a bank transfer? Contact FuNPath and we will open your account by hand.
          </p>
          <ErrorNote error={error} />

          {payments && payments.length ? (
            <div className="mt-8">
              <h2 className="mb-3 text-xl font-bold">Payment history</h2>
              <div className="overflow-x-auto rounded-[22px] border-2 border-ink bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="bg-sun-soft text-xs tracking-wider uppercase">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">How</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...payments].sort((a: Doc<PaymentDoc>, b: Doc<PaymentDoc>) => b.data.createdAt - a.data.createdAt).map((p) => (
                      <tr key={p.id} className="border-t border-ink/10">
                        <td className="px-4 py-3">{fmtDate(p.data.createdAt)}</td>
                        <td className="px-4 py-3">{planById(p.data.planId)?.name ?? p.data.planId}</td>
                        <td className="px-4 py-3">{p.data.method === 'manual' ? '—' : formatMoney(p.data.amountPesewas)}</td>
                        <td className="px-4 py-3">{p.data.method === 'manual' ? `By FuNPath${p.data.note ? `: ${p.data.note}` : ''}` : p.data.method === 'test' ? 'Test payment' : 'Paystack'}</td>
                        <td className="px-4 py-3">
                          <Pill tone={p.data.status === 'paid' ? 'leaf' : p.data.status === 'failed' ? 'tomato' : 'sun'}>{p.data.status}</Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <p className="text-muted">Your organisation admin manages the plan and payments.</p>
      )}
    </div>
  );
}
