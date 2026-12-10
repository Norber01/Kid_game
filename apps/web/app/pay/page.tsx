'use client';

import { formatMoney } from '@funpath/shared';
import { useState } from 'react';
import { Button, Card, Logo } from '@/components/ui';
import { useParam } from '@/lib/session';

/**
 * A pretend checkout for the demo and local testing. Nobody is charged.
 * In the live app the Pay button goes to Paystack instead of here.
 */
export default function FakeCheckout() {
  const reference = useParam('reference');
  const amount = Number(useParam('amount') ?? 0);
  const back = useParam('back');
  const [network, setNetwork] = useState('MTN MoMo');
  const [busy, setBusy] = useState(false);
  // The live app pays through Paystack; this practice page only works in the demo and local tests.
  const practice = process.env.NEXT_PUBLIC_FUNPATH_MODE !== 'firebase' || process.env.NEXT_PUBLIC_USE_EMULATORS === 'true';
  if (!practice)
    return (
      <div className="dots grid min-h-screen place-items-center px-4">
        <Card className="max-w-md text-center">
          <p>Payments happen on Paystack. Go back to Plan &amp; billing and press Pay.</p>
        </Card>
      </div>
    );

  const done = () => {
    if (!back || !reference) return;
    // Only ever return to this same site.
    const url = new URL(back, window.location.origin);
    if (url.origin !== window.location.origin) return;
    url.searchParams.set('reference', reference);
    setBusy(true);
    setTimeout(() => (window.location.href = url.toString()), 900);
  };

  return (
    <div className="dots grid min-h-screen place-items-center px-4">
      <Card className="w-full max-w-md">
        <div className="flex items-center justify-between">
          <Logo height={28} />
          <span className="rounded-full border-2 border-ink bg-plum px-2 py-0.5 text-xs font-bold text-white">TEST PAYMENT</span>
        </div>
        <p className="mt-4 text-sm text-muted">This is a practice checkout. No money moves. The live app opens Paystack here.</p>
        <div className="mt-4 rounded-2xl bg-paper p-4 text-center">
          <div className="text-sm text-muted">Amount</div>
          <div className="font-display text-4xl font-extrabold">{amount ? formatMoney(amount) : '—'}</div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {['MTN MoMo', 'Telecel Cash', 'AirtelTigo Money', 'Card'].map((n) => (
            <button
              key={n}
              onClick={() => setNetwork(n)}
              className={`rounded-xl border-2 p-2 text-sm font-bold ${network === n ? 'border-ink bg-sun-soft' : 'border-ink/20 bg-white'}`}
            >
              {n === 'Card' ? '💳' : '📱'} {n}
            </button>
          ))}
        </div>
        <Button className="mt-5 w-full" size="lg" tone="leaf" busy={busy} disabled={!reference} onClick={done}>
          Pay with {network}
        </Button>
        <button className="mt-3 w-full text-sm text-muted underline" onClick={() => history.back()}>
          Cancel
        </button>
      </Card>
    </div>
  );
}
