/**
 * Business World types. All money is an integer number of units,
 * where 1 coin = 100 units, so there are never rounding errors.
 */

export type Units = number;

export type Expectation =
  | 'buyMore'
  | 'buyLess'
  | 'raisePrice'
  | 'lowerPrice'
  | 'useCoolStorage'
  | 'none';

export interface Supplier {
  id: string;
  name: string;
  /** Base buy price per crate, in units. */
  price: Units;
  /** Percentage points added to (or, if negative, removed from) the spoil rate. */
  freshness: number;
  blurb: string;
}

export interface Market {
  id: string;
  name: string;
  /** D0: base demand in crates per round. */
  baseDemand: number;
  /** p_ref: market reference price per crate, in units. */
  refPrice: Units;
  /** e: price sensitivity. */
  sensitivity: number;
  /** Transport cost per crate taken to this market, in units. */
  transport: Units;
  blurb: string;
}

export type StorageKind = 'basic' | 'cool';

export interface StorageOption {
  kind: StorageKind;
  name: string;
  /** Fixed fee per round, in units. */
  fee: Units;
  /** Percentage of unsold stock lost each round. */
  spoilPct: number;
}

export interface MarketEvent {
  id: string;
  headline: string;
  detail: string;
  icon: string;
  /** Multiplier on every supplier's buy price. */
  buyPriceMult?: number;
  /** m_event: multiplier on base demand. */
  demandMult?: number;
  /** Multiplier on market reference price. */
  refPriceMult?: number;
  /** Multiplier on transport cost. */
  transportMult?: number;
  /** Extra spoilage percentage points (skipped with cool storage). */
  spoilBonusPct?: number;
  /** Restrict the effect to one market; omitted = all markets. */
  marketId?: string;
  /** What a learner who read the news would do (for "Response to news"). */
  expectation: Expectation;
}

export interface ScoreWeights {
  roi: number;
  netProfit: number;
  satisfaction: number;
  waste: number;
  debt: number;
  news: number;
}

export interface ChallengeConfig {
  templateId: 'tomato-trading';
  title: string;
  seed: string;
  rounds: number;
  startingCash: Units;
  /** Fixed rent per round, in units. */
  rent: Units;
  suppliers: Supplier[];
  markets: Market[];
  storage: StorageOption[];
  /** Number of events drawn from the library. */
  eventCount: number;
  eventLibrary: MarketEvent[];
  weights: ScoreWeights;
  /** Largest number of crates one purchase may contain. */
  maxBuy: number;
}

export interface Decision {
  supplierId: string;
  buyQty: number;
  marketId: string;
  /** Selling price per crate, in units. */
  sellPrice: Units;
  storage: StorageKind;
}

export type LedgerKind =
  | 'opening'
  | 'purchase'
  | 'transport'
  | 'sale'
  | 'storage'
  | 'rent'
  | 'spoilage'
  | 'loanDrawn'
  | 'interest';

export interface LedgerEntry {
  /** Unique per venture and round: a retried request never posts twice. */
  idempotencyKey: string;
  round: number;
  kind: LedgerKind;
  /** Signed cash change in units (spoilage is 0 cash, value lost is in memo). */
  amount: Units;
  balanceAfter: Units;
  memo: string;
  /** Crates involved, if any. */
  qty?: number;
}

export interface RoundRecord {
  round: number;
  decision: Decision;
  carriedForward: boolean;
  eventIds: string[];
  buyPrice: Units;
  refPrice: Units;
  demand: number;
  bought: number;
  purchaseRefused: boolean;
  sold: number;
  stockout: boolean;
  spoiled: number;
  spoiledValue: Units;
  revenue: Units;
  costs: Units;
  rentArrears: Units;
  cashAfter: Units;
  stockAfter: number;
  feedback: string[];
}

export interface VentureState {
  ventureId: string;
  /** Next round to be played (1-based). round > config.rounds means finished. */
  round: number;
  cash: Units;
  stock: number;
  /** Average cost per crate held in stock, in units (for net worth). */
  stockUnitCost: Units;
  /** Unpaid rent owed (the only debt in v1, since loans are off). */
  rentArrears: Units;
  history: RoundRecord[];
}

export interface RoundView {
  round: number;
  events: MarketEvent[];
  supplierPrices: Record<string, Units>;
  markets: Record<string, { refPrice: Units; transport: Units; expectedDemand: number }>;
}
