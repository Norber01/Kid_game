'use client';

import type { BizChallengeDoc, DecisionDoc, VentureDoc } from '@funpath/core';
import {
  demandFor,
  formatCoins,
  MEASURE_LABELS,
  reflect,
  roundView,
  type Decision,
  type LedgerEntry,
  type MeasureKey,
} from '@funpath/sim';
import { useEffect, useMemo, useState } from 'react';
import { LearnerShell } from '@/components/shell';
import { Button, Card, Coins, Confetti, Empty, ErrorNote, Pill, Ring, SectionTitle, Toast } from '@/components/ui';
import { useLearner } from '@/lib/learner';
import { useData, useSession } from '@/lib/session';

export default function BusinessPage() {
  return (
    <LearnerShell>
      <Business />
    </LearnerShell>
  );
}

function Business() {
  const me = useLearner();
  const { backend } = useSession();
  const data = useData(
    async (b) => {
      if (!me) return null;
      for (const c of me.classes) {
        const list = await b.list<BizChallengeDoc>(`orgs/${me.orgId}/bizChallenges`, [['classId', '==', c.id]]);
        const ch = list.sort((a, b2) => b2.data.createdAt - a.data.createdAt)[0];
        if (!ch) continue;
        const base = `orgs/${me.orgId}/bizChallenges/${ch.id}/ventures/${me.uid}`;
        const venture = await b.get<VentureDoc>(base);
        const decision = await b.get<DecisionDoc>(`${base}/decisions/${ch.data.round}`);
        const ledger = (await b.list<LedgerEntry>(`${base}/ledger`)).map((d) => d.data);
        return { id: ch.id, ch: ch.data, venture, decision, ledger };
      }
      return null;
    },
    [me?.orgId, me?.classes.length],
  ).data;

  if (!me || data === undefined) return null;
  if (!data) {
    return (
      <div className="mx-auto max-w-4xl">
        <SectionTitle emoji="🍅" title="Business World" />
        <Empty emoji="🧺" title="No market is open yet">
          When your teacher starts a challenge, you will run your own tomato business here.
        </Empty>
      </div>
    );
  }

  const { ch, venture } = data;
  const finished = ch.status === 'finished';
  const state = venture?.state;
  const rank = ch.leaderboard.find((l) => l.ventureId === me.uid);

  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle emoji="🍅" title={ch.title}>
        <Pill tone={finished ? 'leaf' : 'sun'} className="!text-sm">
          {finished ? '🏁 Challenge finished' : `Week ${ch.round} of ${ch.config.rounds}`}
        </Pill>
      </SectionTitle>

      {/* Dashboard strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Cash" emoji="🪙" tone="bg-sun-soft">
          <Coins units={state?.cash ?? ch.config.startingCash} className="text-3xl" />
        </Stat>
        <Stat label="Crates in stock" emoji="📦" tone="bg-sky-soft">
          <span className="font-display text-3xl font-bold">{state?.stock ?? 0}</span>
        </Stat>
        <Stat label="Class rank" emoji="🏆" tone="bg-leaf-soft">
          <span className="font-display text-3xl font-bold">
            #{rank?.rank ?? '–'}
            <span className="text-base text-muted"> of {ch.leaderboard.length}</span>
          </span>
        </Stat>
        <Stat label="Score" emoji="📈" tone="bg-plum-soft">
          <span className="font-display text-3xl font-bold">{venture?.score?.total ?? '–'}<span className="text-base text-muted">/100</span></span>
        </Stat>
      </div>

      {finished && state ? (
        <Reflection ch={ch} venture={venture!} />
      ) : (
        <DecisionDesk
          key={ch.round}
          challengeId={data.id}
          orgId={me.orgId}
          ch={ch}
          cash={state?.cash ?? ch.config.startingCash}
          stock={state?.stock ?? 0}
          submitted={data.decision}
          last={state?.history.at(-1)?.decision}
          onSubmit={(d) => backend!.call('submitDecision', { orgId: me.orgId, challengeId: data.id, round: ch.round, decision: d })}
        />
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <h2 className="text-2xl font-bold">📒 My weeks so far</h2>
          {state?.history.length ? (
            <>
              <CashChart start={ch.config.startingCash} history={state.history.map((h) => h.cashAfter)} />
              <div className="mt-4 space-y-2">
                {[...state.history].reverse().map((h) => (
                  <details key={h.round} className="rounded-2xl border-2 border-ink/10 bg-paper p-3" open={h.round === state.history.length}>
                    <summary className="flex cursor-pointer items-center gap-2 font-bold">
                      <span>Week {h.round}</span>
                      {h.eventIds.length ? <Pill tone="sun">📰 news</Pill> : null}
                      {h.carriedForward ? <Pill tone="tomato">late</Pill> : null}
                      <span className={`ml-auto ${h.revenue - h.costs >= 0 ? 'text-leaf' : 'text-tomato'}`}>
                        {h.revenue - h.costs >= 0 ? '+' : ''}
                        {formatCoins(h.revenue - h.costs)}
                      </span>
                    </summary>
                    <ul className="mt-2 space-y-1 text-sm">
                      {h.feedback.map((f, i) => (
                        <li key={i}>• {f}</li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
            </>
          ) : (
            <p className="mt-2 text-muted">Your first week&apos;s results appear when your teacher closes the week.</p>
          )}
        </Card>
        <div className="space-y-5">
          <Card>
            <h2 className="text-2xl font-bold">🏆 Leaderboard</h2>
            <p className="text-xs text-muted">Ranked by a mix of profit, ROI, happy customers, low waste and reacting to news.</p>
            <ol className="mt-3 space-y-1.5">
              {ch.leaderboard.slice(0, 8).map((l) => (
                <li key={l.ventureId} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${l.ventureId === me.uid ? 'border-2 border-ink bg-sun' : 'bg-paper'}`}>
                  <span className="w-6 font-display font-bold">{l.rank <= 3 ? ['🥇', '🥈', '🥉'][l.rank - 1] : `#${l.rank}`}</span>
                  <span className="flex-1 font-bold">{l.ventureId === me.uid ? 'You' : l.displayName}</span>
                  <span className="font-display font-bold">{l.total}</span>
                </li>
              ))}
            </ol>
          </Card>
          <Card>
            <h2 className="text-2xl font-bold">🧾 Coin ledger</h2>
            <p className="text-xs text-muted">Every coin in or out, recorded by the server. It always adds up to your cash.</p>
            <div className="mt-2 max-h-72 overflow-y-auto text-sm">
              <table className="w-full">
                <tbody>
                  {[...data.ledger]
                    .sort((a, b) => b.round - a.round || b.balanceAfter - a.balanceAfter)
                    .slice(0, 40)
                    .map((e) => (
                      <tr key={e.idempotencyKey} className="border-b border-ink/5">
                        <td className="py-1 pr-2 text-muted">W{e.round}</td>
                        <td className="py-1">{e.memo}</td>
                        <td className={`py-1 text-right font-bold tabular-nums ${e.amount > 0 ? 'text-leaf' : e.amount < 0 ? 'text-tomato' : 'text-muted'}`}>
                          {e.amount === 0 ? '—' : `${e.amount > 0 ? '+' : ''}${formatCoins(e.amount)}`}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, emoji, tone, children }: { label: string; emoji: string; tone: string; children: React.ReactNode }) {
  return (
    <div className={`rounded-[24px] border-2 border-ink p-4 shadow-[0_4px_0_0_#142050] ${tone}`}>
      <div className="text-sm font-bold text-muted">
        {emoji} {label}
      </div>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function DecisionDesk({
  ch,
  cash,
  stock,
  submitted,
  last,
  onSubmit,
}: {
  challengeId: string;
  orgId: string;
  ch: BizChallengeDoc;
  cash: number;
  stock: number;
  submitted: DecisionDoc | null;
  last?: Decision;
  onSubmit: (d: Decision) => Promise<unknown>;
}) {
  const cfg = ch.config;
  const view = useMemo(() => roundView(cfg, ch.round), [cfg, ch.round]);
  const initial: Decision = submitted?.decision ??
    last ?? { supplierId: cfg.suppliers[0]!.id, buyQty: 10, marketId: cfg.markets[0]!.id, sellPrice: cfg.markets[0]!.refPrice, storage: 'basic' };
  const [d, setD] = useState<Decision>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sent, setSent] = useState(!!submitted);
  useEffect(() => setSent(!!submitted), [submitted]);

  const market = cfg.markets.find((m) => m.id === d.marketId)!;
  const mv = view.markets[d.marketId]!;
  const buy = view.supplierPrices[d.supplierId]!;
  const storage = cfg.storage.find((s) => s.kind === d.storage)!;
  // Preview only: the browser runs the same engine, but the server's result always wins.
  const demandMult = view.events.filter((e) => !e.marketId || e.marketId === d.marketId).reduce((x, e) => x * (e.demandMult ?? 1), 1);
  const expectedSold = Math.min(stock + d.buyQty, demandFor(market.baseDemand, demandMult, market.sensitivity, d.sellPrice, mv.refPrice));
  const spend = d.buyQty * (buy + mv.transport) + storage.fee + cfg.rent;
  const income = expectedSold * d.sellPrice;
  const overdraw = d.buyQty * (buy + mv.transport) > cash - storage.fee - cfg.rent;
  const set = (patch: Partial<Decision>) => {
    setD({ ...d, ...patch });
    setSent(false);
  };

  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.4fr]">
      <div className="space-y-4">
        <div className="rounded-[26px] border-2 border-ink bg-ink p-5 text-white shadow-[0_5px_0_0_#FF7A1A]">
          <div className="text-xs font-extrabold tracking-wider text-sun">📰 MARKET NEWS · WEEK {ch.round}</div>
          {view.events.length ? (
            view.events.map((e) => (
              <div key={e.id} className="mt-2">
                <div className="font-display text-2xl font-bold">
                  {e.icon} {e.headline}
                </div>
                <p className="mt-1 text-white/80">{e.detail}</p>
              </div>
            ))
          ) : (
            <p className="mt-2 font-display text-xl font-bold">A calm, normal week at the market. ☀️</p>
          )}
        </div>
        <Card>
          <h3 className="text-lg font-bold">This week&apos;s prices</h3>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {cfg.suppliers.map((s) => (
                <tr key={s.id} className="border-b border-ink/5">
                  <td className="py-1.5">🚚 {s.name}</td>
                  <td className="text-right font-bold">
                    buy <Coins units={view.supplierPrices[s.id]!} />
                  </td>
                </tr>
              ))}
              {cfg.markets.map((m) => (
                <tr key={m.id} className="border-b border-ink/5">
                  <td className="py-1.5">🏪 {m.name}</td>
                  <td className="text-right">
                    sells ~<Coins units={view.markets[m.id]!.refPrice} /> · ~{view.markets[m.id]!.expectedDemand} crates
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted">Stall rent: {formatCoins(cfg.rent)} coins a week.</p>
        </Card>
      </div>

      <Card className="!p-6">
        <h2 className="text-2xl font-extrabold">🧠 Plan week {ch.round}</h2>
        <div className="mt-4 space-y-5">
          <div>
            <div className="mb-2 font-bold">1. Choose a supplier</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {cfg.suppliers.map((s) => (
                <button key={s.id} onClick={() => set({ supplierId: s.id })} className={`rounded-2xl border-2 p-3 text-left ${d.supplierId === s.id ? 'border-ink bg-sun-soft shadow-[0_3px_0_0_#142050]' : 'border-ink/15'}`}>
                  <div className="font-bold">{s.name}</div>
                  <div className="text-xs text-muted">{s.blurb}</div>
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 flex justify-between font-bold">
              <span>2. How many crates to buy?</span>
              <span className="font-display text-2xl">{d.buyQty} 📦</span>
            </div>
            <input type="range" min={0} max={cfg.maxBuy} value={d.buyQty} onChange={(e) => set({ buyQty: Number(e.target.value) })} className="w-full accent-[#FF7A1A]" />
          </div>
          <div>
            <div className="mb-2 font-bold">3. Which market?</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {cfg.markets.map((m) => (
                <button key={m.id} onClick={() => set({ marketId: m.id })} className={`rounded-2xl border-2 p-3 text-left ${d.marketId === m.id ? 'border-ink bg-sky-soft shadow-[0_3px_0_0_#142050]' : 'border-ink/15'}`}>
                  <div className="font-bold">{m.name}</div>
                  <div className="text-xs text-muted">{m.blurb}</div>
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 flex justify-between font-bold">
              <span>4. Selling price per crate</span>
              <Coins units={d.sellPrice} className="text-2xl" />
            </div>
            <input
              type="range"
              min={Math.round(mv.refPrice * 0.5)}
              max={Math.round(mv.refPrice * 1.8)}
              step={10}
              value={d.sellPrice}
              onChange={(e) => set({ sellPrice: Number(e.target.value) })}
              className="w-full accent-[#14B8A6]"
            />
            <div className="flex justify-between text-xs text-muted">
              <span>cheap</span>
              <span>market price {formatCoins(mv.refPrice)}</span>
              <span>pricey</span>
            </div>
          </div>
          <div>
            <div className="mb-2 font-bold">5. Storage</div>
            <div className="grid grid-cols-2 gap-2">
              {cfg.storage.map((s) => (
                <button key={s.kind} onClick={() => set({ storage: s.kind })} className={`rounded-2xl border-2 p-3 text-left ${d.storage === s.kind ? 'border-ink bg-leaf-soft shadow-[0_3px_0_0_#142050]' : 'border-ink/15'}`}>
                  <div className="font-bold">
                    {s.kind === 'cool' ? '❄️' : '🌴'} {s.name}
                  </div>
                  <div className="text-xs text-muted">
                    {s.fee ? `${formatCoins(s.fee)} coins/week` : 'free'} · {s.spoilPct}% of leftovers spoil
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-paper p-3 text-center text-sm">
          <div>
            <div className="text-muted">You spend</div>
            <Coins units={spend} className="text-lg text-tomato" />
          </div>
          <div>
            <div className="text-muted">Expect to sell</div>
            <div className="font-display text-lg font-bold">{expectedSold} crates</div>
          </div>
          <div>
            <div className="text-muted">Expected sales</div>
            <Coins units={income} className="text-lg text-leaf" />
          </div>
        </div>
        {overdraw ? <p className="mt-2 text-sm font-bold text-tomato">⚠️ You cannot afford that many crates after rent. The purchase would be refused.</p> : null}
        <ErrorNote error={error} />
        <Button
          size="lg"
          tone={sent ? 'leaf' : 'sun'}
          className="mt-4 w-full"
          busy={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await onSubmit(d);
              setSent(true);
              setToast('Plan sent! Your teacher closes the week. 🍅');
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {sent ? '✓ Plan submitted (you can still change it)' : `Submit my plan for week ${ch.round}`}
        </Button>
        <p className="mt-2 text-center text-xs text-muted">This is a preview. The server works out the real result when the week closes.</p>
      </Card>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function CashChart({ start, history }: { start: number; history: number[] }) {
  const values = [start, ...history];
  const max = Math.max(...values) * 1.1;
  const w = 100 / values.length;
  return (
    <div className="mt-4 flex h-40 items-end gap-1.5 rounded-2xl bg-paper p-3" role="img" aria-label="Cash at the end of each week">
      {values.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1" style={{ width: `${w}%` }}>
          <span className="text-[10px] font-bold">{Math.round(v / 100)}</span>
          <div className={`w-full rounded-t-lg border-2 border-ink ${v >= start ? 'bg-teal' : 'bg-orange'}`} style={{ height: `${(v / max) * 100}px` }} />
          <span className="text-[10px] text-muted">{i === 0 ? 'Start' : `W${i}`}</span>
        </div>
      ))}
    </div>
  );
}

function Reflection({ ch, venture }: { ch: BizChallengeDoc; venture: VentureDoc }) {
  const r = reflect(ch.config, venture.state);
  const score = venture.score;
  return (
    <div className="mt-6 space-y-5">
      <Confetti show />
      <Card tone="sun">
        <h2 className="text-3xl font-extrabold">🏁 Your business story</h2>
        <ol className="mt-4 space-y-2">
          {r.timeline.map((t) => (
            <li key={t.round} className="flex gap-3 rounded-2xl bg-white p-3">
              <span className="font-display font-bold">W{t.round}</span>
              <span className="flex-1">{t.tag}</span>
              <span className={t.profit >= 0 ? 'font-bold text-leaf' : 'font-bold text-tomato'}>{t.profit >= 0 ? '📈' : '📉'}</span>
            </li>
          ))}
        </ol>
      </Card>
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <h3 className="text-xl font-bold">Income statement</h3>
          <table className="mt-2 w-full">
            <tbody>
              {r.incomeStatement.map((l) => (
                <tr key={l.label} className={`border-b border-ink/5 ${l.label === 'Net profit' ? 'font-extrabold' : ''}`}>
                  <td className="py-1.5">{l.label}</td>
                  <td className="text-right">
                    <Coins units={l.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="mt-5 text-xl font-bold">💡 Next time</h3>
          <ul className="mt-2 space-y-2">
            {r.suggestions.map((s) => (
              <li key={s} className="rounded-xl bg-sky-soft p-2 text-sm font-bold">
                {s}
              </li>
            ))}
          </ul>
        </Card>
        {score ? (
          <Card>
            <h3 className="text-xl font-bold">How your score was worked out</h3>
            <div className="mt-3 space-y-3">
              {(Object.keys(MEASURE_LABELS) as MeasureKey[]).map((k) => (
                <div key={k} className="flex items-center gap-3">
                  <Ring value={score.measures[k].scaled} size={48} label={`${score.measures[k].scaled}`} />
                  <div>
                    <div className="font-bold">
                      {MEASURE_LABELS[k]} <span className="text-xs text-muted">({ch.config.weights[k]}%)</span>
                    </div>
                    <div className="text-sm text-muted">{score.measures[k].sentence}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
