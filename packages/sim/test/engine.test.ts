import { describe, expect, it } from 'vitest';
import {
  demandFor,
  eventSchedule,
  formatCoins,
  newVenture,
  reconcile,
  reflect,
  resolveRound,
  roundView,
  scoreClass,
  SimError,
  simulate,
  tomatoChallenge,
  type Decision,
  type RoundView,
  type VentureState,
} from '../src';

const config = tomatoChallenge({ seed: 'class-7b-term-1' });

/** A sensible trader: buys near expected demand, prices near reference, reads the news. */
function smartTrader(view: RoundView): Decision {
  const best = Object.entries(view.markets).sort((a, b) => b[1].expectedDemand - a[1].expectedDemand)[0]!;
  const heat = view.events.some((e) => e.spoilBonusPct);
  return {
    supplierId: 'akumadan',
    buyQty: best[1].expectedDemand,
    marketId: best[0],
    sellPrice: best[1].refPrice,
    storage: heat ? 'cool' : 'basic',
  };
}

/** Thirty learners, each with their own deterministic quirk. */
function learnerStrategy(i: number) {
  return (view: RoundView): Decision => {
    const marketId = i % 2 === 0 ? 'makola' : 'kaneshie';
    const m = view.markets[marketId]!;
    return {
      supplierId: i % 3 === 0 ? 'techiman' : 'akumadan',
      buyQty: Math.min(60, Math.max(0, m.expectedDemand + (i % 7) - 3)),
      marketId,
      sellPrice: Math.round(m.refPrice * (0.85 + (i % 5) * 0.08)),
      storage: i % 4 === 0 ? 'cool' : 'basic',
    };
  };
}

describe('formatCoins', () => {
  it('formats hundredths', () => {
    expect(formatCoins(10000)).toBe('100.00');
    expect(formatCoins(1805)).toBe('18.05');
    expect(formatCoins(-250)).toBe('-2.50');
    expect(formatCoins(7)).toBe('0.07');
  });
});

describe('demand formula', () => {
  it('sells base demand at the reference price', () => {
    expect(demandFor(16, 1, 1.3, 720, 720)).toBe(16);
  });
  it('falls as price rises and never goes negative', () => {
    expect(demandFor(16, 1, 1.3, 900, 720)).toBeLessThan(16);
    expect(demandFor(16, 1, 1.3, 5000, 720)).toBe(0);
  });
  it('applies the event multiplier', () => {
    expect(demandFor(10, 1.6, 1, 500, 500)).toBe(16);
  });
});

describe('event schedule', () => {
  it('is identical for the same seed', () => {
    expect(eventSchedule(config)).toEqual(eventSchedule(tomatoChallenge({ seed: 'class-7b-term-1' })));
  });
  it('differs for a different seed', () => {
    const a = JSON.stringify(eventSchedule(config));
    const b = JSON.stringify(eventSchedule(tomatoChallenge({ seed: 'another-class' })));
    expect(a).not.toBe(b);
  });
  it('places six events and keeps round 1 quiet', () => {
    const s = eventSchedule(config);
    expect(Object.keys(s)).toHaveLength(6);
    expect(s[1]).toBeUndefined();
  });
});

describe('M6 done-when: 30 simulated learners with the same seed', () => {
  const runs = Array.from({ length: 30 }, (_, i) => simulate(config, `learner-${i}`, learnerStrategy(i)));

  it('see identical markets every round', () => {
    for (let r = 1; r <= config.rounds; r++) {
      const views = runs.map(() => JSON.stringify(roundView(config, r)));
      expect(new Set(views).size).toBe(1);
    }
  });

  it('always reconcile the ledger to the balance, and never go below zero', () => {
    for (const run of runs) {
      expect(reconcile(run.entries, run.state)).toBe(true);
      expect(run.entries.every((e) => e.balanceAfter >= 0)).toBe(true);
      expect(Number.isInteger(run.state.cash)).toBe(true);
    }
  });

  it('give the same result when replayed', () => {
    const again = simulate(config, 'learner-4', learnerStrategy(4));
    expect(again).toEqual(runs[4]);
  });

  it('rank the class with scores between 0 and 100', () => {
    const scores = scoreClass(config, runs.map((r) => r.state));
    expect(scores).toHaveLength(30);
    for (const s of scores) {
      expect(s.total).toBeGreaterThanOrEqual(0);
      expect(s.total).toBeLessThanOrEqual(100);
      expect(Object.values(s.measures).every((m) => m.sentence.length > 0)).toBe(true);
    }
    expect(scores.some((s) => s.rank === 1)).toBe(true);
  });
});

describe('money rules', () => {
  it('refuses a purchase that would overdraw', () => {
    const { state } = newVenture(config, 'v');
    const greedy: Decision = { supplierId: 'techiman', buyQty: 60, marketId: 'makola', sellPrice: 720, storage: 'basic' };
    const r = resolveRound(config, state, greedy);
    expect(r.record.purchaseRefused).toBe(true);
    expect(r.record.bought).toBe(0);
    expect(r.state.cash).toBeGreaterThanOrEqual(0);
  });

  it('gives every ledger entry a unique idempotency key', () => {
    const run = simulate(config, 'keys', smartTrader);
    const keys = run.entries.map((e) => e.idempotencyKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('rejects a forged decision', () => {
    const { state } = newVenture(config, 'v');
    const bad = { supplierId: 'akumadan', buyQty: 2.5, marketId: 'makola', sellPrice: 720, storage: 'basic' } as Decision;
    expect(() => resolveRound(config, state, bad)).toThrow(SimError);
    expect(() => resolveRound(config, state, { ...bad, buyQty: 5, marketId: 'mars' })).toThrow(SimError);
  });

  it('refuses to resolve the wrong round', () => {
    const { state } = newVenture(config, 'v');
    expect(() => resolveRound(config, state, null, 3)).toThrow(/round 1/);
  });

  it('carries the last decision forward for late learners', () => {
    let state: VentureState = newVenture(config, 'late').state;
    const d: Decision = { supplierId: 'akumadan', buyQty: 8, marketId: 'kaneshie', sellPrice: 650, storage: 'basic' };
    state = resolveRound(config, state, d).state;
    const r = resolveRound(config, state, null);
    expect(r.record.carriedForward).toBe(true);
    expect(r.record.decision.buyQty).toBe(8);
  });

  it('records rent arrears instead of going negative', () => {
    const broke = tomatoChallenge({ startingCash: 100, rent: 300 });
    const { state } = newVenture(broke, 'b');
    const r = resolveRound(broke, state, null);
    expect(r.state.cash).toBe(0);
    expect(r.state.rentArrears).toBe(200);
  });
});

describe('scoring and reflection', () => {
  it('rewards a smart trader over a careless one', () => {
    const smart = simulate(config, 'smart', smartTrader).state;
    const careless = simulate(config, 'careless', (view) => ({
      supplierId: 'techiman',
      buyQty: 18,
      marketId: 'makola',
      sellPrice: Math.round(view.markets.makola!.refPrice * 1.6),
      storage: 'basic',
    })).state;
    const [s, c] = scoreClass(config, [smart, careless]);
    expect(s!.total).toBeGreaterThan(c!.total);
    expect(s!.rank).toBe(1);
  });

  it('produces a timeline, income statement and three suggestions', () => {
    const state = simulate(config, 'r', smartTrader).state;
    const ref = reflect(config, state);
    expect(ref.timeline).toHaveLength(config.rounds);
    expect(ref.suggestions).toHaveLength(3);
    const net = ref.incomeStatement.find((l) => l.label === 'Net profit')!;
    const parts = ref.incomeStatement.slice(0, 3).reduce((s, l) => s + l.amount, 0);
    expect(net.amount).toBe(parts);
  });
});
