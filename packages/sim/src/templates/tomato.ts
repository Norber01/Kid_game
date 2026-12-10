import type { ChallengeConfig, MarketEvent } from '../types';

export const TOMATO_EVENTS: MarketEvent[] = [
  {
    id: 'heavy-rain',
    icon: '🌧️',
    headline: 'Heavy rain cuts tomato supply',
    detail: 'Farm roads are flooded. Buy prices are up 25%, and shoppers expect to pay a little more.',
    buyPriceMult: 1.25,
    refPriceMult: 1.15,
    expectation: 'raisePrice',
  },
  {
    id: 'fuel-up',
    icon: '⛽',
    headline: 'Fuel prices up: transport +15%',
    detail: 'Every trotro and truck costs more this week. Moving each crate to market costs 15% more.',
    transportMult: 1.15,
    expectation: 'raisePrice',
  },
  {
    id: 'festival',
    icon: '🥁',
    headline: 'Festival week packs Makola Market',
    detail: 'Families are cooking for the festival. Demand at Makola is up 60%.',
    demandMult: 1.6,
    marketId: 'makola',
    expectation: 'buyMore',
  },
  {
    id: 'heatwave',
    icon: '🔥',
    headline: 'Heatwave! Tomatoes go soft fast',
    detail: 'Unsold tomatoes in basic storage spoil 20 points faster. Cool storage is not affected.',
    spoilBonusPct: 20,
    expectation: 'useCoolStorage',
  },
  {
    id: 'bumper-harvest',
    icon: '🌱',
    headline: 'Bumper harvest in the north',
    detail: 'Farms have more tomatoes than they can sell. Buy prices fall 20% and market prices fall 10%.',
    buyPriceMult: 0.8,
    refPriceMult: 0.9,
    expectation: 'buyMore',
  },
  {
    id: 'school-holiday',
    icon: '🎒',
    headline: 'School holidays: families travel',
    detail: 'Many families are away visiting relatives. Demand is down 25% everywhere.',
    demandMult: 0.75,
    expectation: 'buyLess',
  },
  {
    id: 'new-stall',
    icon: '🏪',
    headline: 'A big new stall opens at Kaneshie',
    detail: 'A rival sells cheap tomatoes at Kaneshie. Shoppers there expect prices 15% lower.',
    refPriceMult: 0.85,
    marketId: 'kaneshie',
    expectation: 'lowerPrice',
  },
  {
    id: 'cooking-show',
    icon: '📺',
    headline: 'TV cooking show features jollof',
    detail: 'Everyone wants to cook jollof this week! Demand is up 30% everywhere.',
    demandMult: 1.3,
    expectation: 'buyMore',
  },
];

/** The v1 template: tomato trading, 100 starting coins, two markets, storage choice. */
export function tomatoChallenge(overrides: Partial<ChallengeConfig> = {}): ChallengeConfig {
  return {
    templateId: 'tomato-trading',
    title: 'Tomato Traders of Accra',
    seed: 'funpath-demo',
    rounds: 8,
    startingCash: 10_000,
    rent: 300,
    maxBuy: 60,
    eventCount: 6,
    eventLibrary: TOMATO_EVENTS,
    suppliers: [
      {
        id: 'akumadan',
        name: 'Akumadan Farms',
        price: 380,
        freshness: 0,
        blurb: 'Cheapest crates. A long trip, so tomatoes arrive a bit tired.',
      },
      {
        id: 'techiman',
        name: 'Techiman Co-op',
        price: 430,
        freshness: -8,
        blurb: 'Costs more, but fresher tomatoes spoil 8 points slower.',
      },
    ],
    markets: [
      {
        id: 'makola',
        name: 'Makola Market',
        baseDemand: 16,
        refPrice: 720,
        sensitivity: 1.3,
        transport: 60,
        blurb: 'Busy and big. Shoppers notice when you charge too much.',
      },
      {
        id: 'kaneshie',
        name: 'Kaneshie Market',
        baseDemand: 11,
        refPrice: 660,
        sensitivity: 0.9,
        transport: 30,
        blurb: 'Smaller and close by. Loyal customers, cheaper transport.',
      },
    ],
    storage: [
      { kind: 'basic', name: 'Basic shade', fee: 0, spoilPct: 30 },
      { kind: 'cool', name: 'Cool room', fee: 250, spoilPct: 10 },
    ],
    weights: { roi: 30, netProfit: 20, satisfaction: 15, waste: 15, debt: 10, news: 10 },
    ...overrides,
  };
}
