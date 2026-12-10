import { createRng, shuffle } from './rng';
import type {
  ChallengeConfig,
  Decision,
  LedgerEntry,
  LedgerKind,
  MarketEvent,
  RoundRecord,
  RoundView,
  Units,
  VentureState,
} from './types';

export class SimError extends Error {
  constructor(
    public readonly code: 'invalid-decision' | 'round-mismatch' | 'finished',
    message: string,
  ) {
    super(message);
    this.name = 'SimError';
  }
}

/** Format integer units (hundredths) as a coin string, e.g. 18240 → "182.40". */
export function formatCoins(units: Units): string {
  const sign = units < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(units));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/**
 * The seeded news schedule: which event lands in which round. One event per
 * round at most, and round 1 is kept quiet whenever there is room, so learners
 * have a normal week to compare against.
 */
export function eventSchedule(config: ChallengeConfig): Record<number, MarketEvent[]> {
  const rng = createRng(`${config.seed}:events`);
  const count = Math.min(config.eventCount, config.eventLibrary.length, config.rounds);
  const events = shuffle(config.eventLibrary, rng).slice(0, count);
  const candidateRounds = Array.from({ length: config.rounds }, (_, i) => i + 1).filter(
    (r) => count >= config.rounds || r > 1,
  );
  const rounds = shuffle(candidateRounds, rng)
    .slice(0, count)
    .sort((a, b) => a - b);
  const schedule: Record<number, MarketEvent[]> = {};
  rounds.forEach((round, i) => {
    schedule[round] = [events[i] as MarketEvent];
  });
  return schedule;
}

function applies(event: MarketEvent, marketId: string): boolean {
  return !event.marketId || event.marketId === marketId;
}

/** What learners see at the start of a round: prices, news and expected demand. */
export function roundView(config: ChallengeConfig, round: number): RoundView {
  const events = eventSchedule(config)[round] ?? [];
  const buyMult = events.reduce((m, e) => m * (e.buyPriceMult ?? 1), 1);
  const supplierPrices: Record<string, Units> = {};
  for (const s of config.suppliers) supplierPrices[s.id] = Math.round(s.price * buyMult);
  const markets: RoundView['markets'] = {};
  for (const m of config.markets) {
    const scoped = events.filter((e) => applies(e, m.id));
    const refMult = scoped.reduce((x, e) => x * (e.refPriceMult ?? 1), 1);
    const demandMult = scoped.reduce((x, e) => x * (e.demandMult ?? 1), 1);
    const transportMult = scoped.reduce((x, e) => x * (e.transportMult ?? 1), 1);
    markets[m.id] = {
      refPrice: Math.round(m.refPrice * refMult),
      transport: Math.round(m.transport * transportMult),
      expectedDemand: Math.floor(m.baseDemand * demandMult),
    };
  }
  return { round, events, supplierPrices, markets };
}

/**
 * Crates sold this round:
 * sold = min(stock, D0 · m_event · max(0, 1 − e · (p − p_ref) / p_ref))
 */
export function demandFor(
  baseDemand: number,
  eventMult: number,
  sensitivity: number,
  price: Units,
  refPrice: Units,
): number {
  const factor = Math.max(0, 1 - (sensitivity * (price - refPrice)) / refPrice);
  return Math.floor(baseDemand * eventMult * factor);
}

export function defaultDecision(config: ChallengeConfig): Decision {
  const market = config.markets[0]!;
  return {
    supplierId: config.suppliers[0]!.id,
    buyQty: 0,
    marketId: market.id,
    sellPrice: market.refPrice,
    storage: 'basic',
  };
}

export function newVenture(config: ChallengeConfig, ventureId: string): {
  state: VentureState;
  entries: LedgerEntry[];
} {
  return {
    state: {
      ventureId,
      round: 1,
      cash: config.startingCash,
      stock: 0,
      stockUnitCost: 0,
      rentArrears: 0,
      history: [],
    },
    entries: [
      {
        idempotencyKey: `${ventureId}:r0:opening`,
        round: 0,
        kind: 'opening',
        amount: config.startingCash,
        balanceAfter: config.startingCash,
        memo: `Starting capital: ${formatCoins(config.startingCash)} coins`,
      },
    ],
  };
}

export function validateDecision(config: ChallengeConfig, d: Decision): void {
  const fail = (msg: string) => {
    throw new SimError('invalid-decision', msg);
  };
  if (!config.suppliers.some((s) => s.id === d.supplierId)) fail('Unknown supplier.');
  const market = config.markets.find((m) => m.id === d.marketId);
  if (!market) fail('Unknown market.');
  if (!Number.isInteger(d.buyQty) || d.buyQty < 0 || d.buyQty > config.maxBuy)
    fail(`Buy between 0 and ${config.maxBuy} whole crates.`);
  if (!Number.isInteger(d.sellPrice) || d.sellPrice < 1 || d.sellPrice > market!.refPrice * 5)
    fail('Selling price is out of range.');
  if (!config.storage.some((s) => s.kind === d.storage)) fail('Unknown storage.');
}

export interface RoundResult {
  state: VentureState;
  entries: LedgerEntry[];
  record: RoundRecord;
}

/**
 * Resolve one round for one venture. Pure: same inputs, same outputs.
 * Pass `null` as the decision for a learner who did not submit in time;
 * their last decision is carried forward.
 */
export function resolveRound(
  config: ChallengeConfig,
  prev: VentureState,
  submitted: Decision | null,
  expectedRound: number = prev.round,
): RoundResult {
  if (prev.round > config.rounds) throw new SimError('finished', 'This challenge has finished.');
  if (expectedRound !== prev.round)
    throw new SimError('round-mismatch', `Venture is on round ${prev.round}, not ${expectedRound}.`);

  const round = prev.round;
  const carriedForward = submitted === null;
  const decision: Decision = submitted ?? prev.history.at(-1)?.decision ?? defaultDecision(config);
  validateDecision(config, decision);

  const view = roundView(config, round);
  const supplier = config.suppliers.find((s) => s.id === decision.supplierId)!;
  const market = config.markets.find((m) => m.id === decision.marketId)!;
  const mView = view.markets[market.id]!;
  const scoped = view.events.filter((e) => applies(e, market.id));
  const demandMult = scoped.reduce((x, e) => x * (e.demandMult ?? 1), 1);

  const entries: LedgerEntry[] = [];
  const feedback: string[] = [];
  let cash = prev.cash;
  let costs = 0;
  const post = (kind: LedgerKind, amount: Units, memo: string, qty?: number) => {
    cash += amount;
    if (cash < 0) throw new Error(`Ledger invariant broken: cash below zero after ${kind}`);
    if (amount < 0) costs += -amount;
    entries.push({
      idempotencyKey: `${prev.ventureId}:r${round}:${kind}`,
      round,
      kind,
      amount,
      balanceAfter: cash,
      memo,
      ...(qty !== undefined ? { qty } : {}),
    });
  };

  // 1. Fixed costs. Cool storage needs its fee up front; rent is capped at cash
  //    and any shortfall becomes arrears (the only debt in v1).
  let storage = config.storage.find((s) => s.kind === decision.storage)!;
  if (storage.fee > 0) {
    if (cash >= storage.fee) {
      post('storage', -storage.fee, `${storage.name} for the week`);
    } else {
      storage = config.storage.find((s) => s.kind === 'basic') ?? storage;
      feedback.push(`You could not afford the ${formatCoins(storage.fee)}-coin cool room, so your tomatoes sat in basic shade.`);
    }
  }
  const rentDue = config.rent + prev.rentArrears;
  const rentPaid = Math.min(cash, rentDue);
  const rentArrears = rentDue - rentPaid;
  if (rentPaid > 0) post('rent', -rentPaid, `Stall rent${prev.rentArrears ? ' (including arrears)' : ''}`);
  if (rentArrears > 0) feedback.push(`You still owe ${formatCoins(rentArrears)} coins of rent. Keep some cash back for it.`);

  // 2. Purchase + transport, refused whole if it would overdraw.
  const buyPrice = view.supplierPrices[supplier.id]!;
  const transport = mView.transport;
  const purchaseCost = decision.buyQty * buyPrice;
  const transportCost = decision.buyQty * transport;
  let bought = 0;
  let purchaseRefused = false;
  if (decision.buyQty > 0) {
    if (purchaseCost + transportCost <= cash) {
      bought = decision.buyQty;
      post('purchase', -purchaseCost, `${bought} crates from ${supplier.name} at ${formatCoins(buyPrice)}`, bought);
      post('transport', -transportCost, `${bought} crates to ${market.name}`, bought);
    } else {
      purchaseRefused = true;
      feedback.push(
        `Purchase refused: ${decision.buyQty} crates plus transport cost ${formatCoins(purchaseCost + transportCost)} coins, but you only had ${formatCoins(cash)}.`,
      );
    }
  }

  let stock = prev.stock + bought;
  const stockUnitCost =
    stock > 0
      ? Math.round((prev.stock * prev.stockUnitCost + bought * (buyPrice + transport)) / stock)
      : 0;

  // 3. Sales.
  const demand = demandFor(market.baseDemand, demandMult, market.sensitivity, decision.sellPrice, mView.refPrice);
  const sold = Math.min(stock, demand);
  const stockout = demand > stock;
  const revenue = sold * decision.sellPrice;
  if (sold > 0) post('sale', revenue, `${sold} crates at ${market.name} for ${formatCoins(decision.sellPrice)}`, sold);
  stock -= sold;

  // 4. Spoilage of unsold stock.
  const heat = storage.kind === 'basic' ? view.events.reduce((x, e) => x + (e.spoilBonusPct ?? 0), 0) : 0;
  const spoilPct = Math.min(100, Math.max(0, storage.spoilPct + supplier.freshness + heat));
  const spoiled = Math.round((stock * spoilPct) / 100);
  const spoiledValue = spoiled * stockUnitCost;
  if (spoiled > 0) {
    post('spoilage', 0, `${spoiled} crates spoiled (worth ${formatCoins(spoiledValue)} coins)`, spoiled);
  }
  stock -= spoiled;

  // 5. Plain-language feedback.
  if (stockout && demand > 0) {
    feedback.push(`You sold out! ${demand - sold} more customers wanted tomatoes. Buying more could have earned ${formatCoins((demand - sold) * decision.sellPrice)} coins.`);
  }
  if (decision.sellPrice > mView.refPrice * 1.2) {
    feedback.push(`Your price was well above the ${formatCoins(mView.refPrice)} market price, so many shoppers walked past.`);
  } else if (decision.sellPrice < mView.refPrice * 0.8 && stockout) {
    feedback.push(`You sold out at a low price. Customers would have paid closer to ${formatCoins(mView.refPrice)}.`);
  }
  if (spoiled > 0) {
    feedback.push(`${spoiled} unsold crates went bad (${spoilPct}% spoilage). ${storage.kind === 'basic' ? 'A cool room keeps more fresh.' : 'Try buying closer to demand.'}`);
  }
  const roundProfit = revenue - costs;
  feedback.unshift(
    roundProfit >= 0
      ? `Week ${round}: you made ${formatCoins(roundProfit)} coins profit.`
      : `Week ${round}: you lost ${formatCoins(-roundProfit)} coins.`,
  );
  if (carriedForward) feedback.push('You did not submit in time, so last week\'s plan was used.');

  const record: RoundRecord = {
    round,
    decision: { ...decision, storage: storage.kind },
    carriedForward,
    eventIds: view.events.map((e) => e.id),
    buyPrice,
    refPrice: mView.refPrice,
    demand,
    bought,
    purchaseRefused,
    sold,
    stockout,
    spoiled,
    spoiledValue,
    revenue,
    costs,
    rentArrears,
    cashAfter: cash,
    stockAfter: stock,
    feedback,
  };

  return {
    state: {
      ventureId: prev.ventureId,
      round: round + 1,
      cash,
      stock,
      stockUnitCost: stock > 0 ? stockUnitCost : 0,
      rentArrears,
      history: [...prev.history, record],
    },
    entries,
    record,
  };
}

/** Sum the ledger and check it matches the venture's cash. */
export function reconcile(entries: LedgerEntry[], state: VentureState): boolean {
  const keys = new Set<string>();
  let balance = 0;
  for (const e of entries) {
    if (keys.has(e.idempotencyKey)) return false;
    keys.add(e.idempotencyKey);
    balance += e.amount;
    if (balance !== e.balanceAfter || balance < 0) return false;
  }
  return balance === state.cash;
}

export function netWorth(state: VentureState): Units {
  return state.cash + state.stock * state.stockUnitCost - state.rentArrears;
}

/** Play every round with a fixed strategy: handy for tests and previews. */
export function simulate(
  config: ChallengeConfig,
  ventureId: string,
  strategy: (view: RoundView, state: VentureState) => Decision | null,
): { state: VentureState; entries: LedgerEntry[] } {
  let { state, entries } = newVenture(config, ventureId);
  while (state.round <= config.rounds) {
    const result = resolveRound(config, state, strategy(roundView(config, state.round), state));
    state = result.state;
    entries = [...entries, ...result.entries];
  }
  return { state, entries };
}
