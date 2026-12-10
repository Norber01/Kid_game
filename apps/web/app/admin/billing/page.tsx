'use client';

import { AdminShell } from '@/components/shell';
import { Card, ComingSoon, Pill, SectionTitle } from '@/components/ui';
import { useStaff } from '@/lib/staff';

export default function BillingPage() {
  return (
    <AdminShell>
      <Billing />
    </AdminShell>
  );
}

function Billing() {
  const s = useStaff();
  return (
    <div className="mx-auto max-w-4xl">
      <SectionTitle emoji="💳" title="Plan & billing" />
      {s?.org ? (
        <Card className="mb-6 flex flex-wrap items-center gap-4">
          <div className="text-5xl">🌱</div>
          <div className="flex-1">
            <div className="font-display text-2xl font-bold capitalize">{s.org.plan} plan</div>
            <div className="text-sm text-muted">Up to {s.org.limits.seats} learner seats. Pilot organisations use FuNPath free while we test together.</div>
          </div>
          <Pill tone={s.org.status === 'active' ? 'leaf' : 'tomato'}>{s.org.status === 'active' ? 'Active' : 'Read-only'}</Pill>
        </Card>
      ) : null}
      <ComingSoon emoji="📱" title="Pay with Mobile Money" milestone="M11">
        Plans, invoices and Mobile Money payments (MTN MoMo, Telecel Cash, AirtelTigo Money) through Paystack. Until then, your organisation stays on the free pilot plan.
      </ComingSoon>
    </div>
  );
}
