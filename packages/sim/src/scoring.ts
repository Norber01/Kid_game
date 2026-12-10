import { eventSchedule, formatCoins, netWorth } from './engine';
import type { ChallengeConfig, RoundRecord, ScoreWeights, Units, VentureState } from './types';

export type MeasureKey = keyof ScoreWeights;

export const MEASURE_LABELS: Record<MeasureKey, string> = {
  roi: 'Return on investment',
  netProfit: 'Net profit',
  satisfaction: 'Customer satisfaction',
  waste: 'Waste control',
  debt: 'Debt management',
  news: 'Response to news',
};

export interface RawMeasures {
  roi: number;
  netProfit: Units;
  satisfaction: number;
  waste: number;
  debt: number;
  news: number;
}

export interface MeasureScore {
  raw: number;
  scaled: number;
  sentence: string;
}

export interface VentureScore {
  ventureId: string;
  measures: Record<MeasureKey, MeasureScore>;
  total: number;
  rank: number;
}

function totals(history: RoundRecord[]) {
  return history.reduce(
    (t, r) => ({
      revenue: t.revenue + r.revenue,
      costs: t.costs + r.costs,
      bought: t.bought + r.bought,
      sold: t.sold + r.sold,
      spoiled: t.spoiled + r.spoiled,
      spoiledValue: t.spoiledValue + r.spoiledValue,
    }),
    { revenue: 0, costs: 0, bought: 0, sold: 0, spoiled: 0, spoiledValue: 0 },
  );
}

function roundSatisfaction(r: RoundRecord): number {
  const unmet = r.demand > 0 ? (r.demand - r.sold) / r.demand : r.bought === 0 && r.sold === 0 ? 1 : 0;
  const overprice = Math.max(0, (r.decision.sellPrice - r.refPrice) / r.refPrice);
  return Math.max(0, Math.min(100, 100 - 60 * unmet - 100 * overprice));
}

/** Did each news event get the response a careful trader would give? */
export function newsChecks(config: ChallengeConfig, state: VentureState) {
  const schedule = eventSchedule(config);
  const checks: { round: number; eventId: string; headline: string; met: boolean }[] = [];
  for (const r of state.history) {
    const events = schedule[r.round] ?? [];
    const prev = state.history.find((h) => h.round === r.round - 1);
    for (const e of events) {
      if (e.expectation === 'none') continue;
      const d = r.decision;
      const p = prev?.decision;
      let met: boolean;
      switch (e.expectation) {
        case 'buyMore':
          met = !!p && d.buyQty > p.buyQty;
          break;
        case 'buyLess':
          met = !!p && d.buyQty < p.buyQty;
          break;
        case 'raisePrice':
          met = !!p && d.sellPrice > p.sellPrice;
          break;
        case 'lowerPrice':
          met = !!p && d.sellPrice < p.sellPrice;
          break;
        case 'useCoolStorage':
          met = d.storage === 'cool';
          break;
      }
      checks.push({ round: r.round, eventId: e.id, headline: e.headline, met: met && !r.carriedForward });
    }
  }
  return checks;
}

export function rawMeasures(config: ChallengeConfig, state: VentureState): RawMeasures {
  const t = totals(state.history);
  const rounds = state.history.length || 1;
  const satisfaction = state.history.reduce((s, r) => s + roundSatisfaction(r), 0) / rounds;
  const handled = t.sold + t.spoiled;
  const waste = handled > 0 ? (t.sold / handled) * 100 : 0;
  const arrearsRounds = state.history.filter((r) => r.rentArrears > 0).length;
  const debt = 100 - (arrearsRounds / rounds) * 100;
  const checks = newsChecks(config, state);
  const news = checks.length ? (checks.filter((c) => c.met).length / checks.length) * 100 : 100;
  return {
    roi: (netWorth(state) - config.startingCash) / config.startingCash,
    netProfit: t.revenue - t.costs,
    satisfaction,
    waste,
    debt,
    news,
  };
}

function sentence(key: MeasureKey, raw: RawMeasures, config: ChallengeConfig, state: VentureState): string {
  switch (key) {
    case 'roi':
      return `You turned ${formatCoins(config.startingCash)} coins into ${formatCoins(netWorth(state))} (${raw.roi >= 0 ? '+' : ''}${Math.round(raw.roi * 100)}%).`;
    case 'netProfit':
      return `Sales minus every cost came to ${formatCoins(raw.netProfit)} coins.`;
    case 'satisfaction':
      return `Shoppers were ${Math.round(raw.satisfaction)}% happy: stock-outs and high prices lower this.`;
    case 'waste':
      return `${Math.round(raw.waste)}% of the crates you handled were sold rather than spoiled.`;
    case 'debt':
      return raw.debt === 100 ? 'You always paid your rent on time. Full marks!' : `You fell behind on rent in some weeks.`;
    case 'news':
      return `You reacted well to ${Math.round(raw.news)}% of the news headlines.`;
  }
}

/** Scale each measure 0–100 within the class, weight it and rank. */
export function scoreClass(
  config: ChallengeConfig,
  ventures: VentureState[],
  weights: ScoreWeights = config.weights,
): VentureScore[] {
  const keys = Object.keys(MEASURE_LABELS) as MeasureKey[];
  const raws = ventures.map((v) => rawMeasures(config, v));
  const ranges = Object.fromEntries(
    keys.map((k) => {
      const vals = raws.map((r) => r[k]);
      return [k, { min: Math.min(...vals), max: Math.max(...vals) }];
    }),
  ) as Record<MeasureKey, { min: number; max: number }>;
  const weightSum = keys.reduce((s, k) => s + weights[k], 0) || 1;

  const scores = ventures.map((v, i) => {
    const raw = raws[i]!;
    const measures = Object.fromEntries(
      keys.map((k) => {
        const { min, max } = ranges[k];
        // Absolute measures (already 0–100) keep their own scale when everyone ties.
        const scaled = max === min ? 100 : ((raw[k] - min) / (max - min)) * 100;
        return [k, { raw: raw[k], scaled: Math.round(scaled), sentence: sentence(k, raw, config, v) }];
      }),
    ) as Record<MeasureKey, MeasureScore>;
    const total = Math.round(keys.reduce((s, k) => s + measures[k].scaled * weights[k], 0) / weightSum);
    return { ventureId: v.ventureId, measures, total, rank: 0 };
  });

  const sorted = [...scores].sort((a, b) => b.total - a.total || a.ventureId.localeCompare(b.ventureId));
  sorted.forEach((s, i) => {
    s.rank = i > 0 && sorted[i - 1]!.total === s.total ? sorted[i - 1]!.rank : i + 1;
  });
  return scores;
}

export interface Reflection {
  timeline: { round: number; tag: string; profit: Units; headline?: string }[];
  incomeStatement: { label: string; amount: Units }[];
  suggestions: string[];
}

/** The end-of-challenge reflection a learner (and their teacher) sees. */
export function reflect(config: ChallengeConfig, state: VentureState): Reflection {
  const schedule = eventSchedule(config);
  const timeline = state.history.map((r) => {
    const profit = r.revenue - r.costs;
    const next = schedule[r.round + 1]?.[0];
    const now = schedule[r.round]?.[0];
    const sign = profit >= 0 ? '+' : '';
    let tag: string;
    if (r.purchaseRefused) tag = `Tried to buy ${r.decision.buyQty} crates but could not afford them`;
    else if (r.bought === 0) tag = 'Bought nothing this week';
    else tag = `Bought ${r.bought} crates, sold ${r.sold} at ${formatCoins(r.decision.sellPrice)}`;
    if (now) tag += ` during "${now.headline.toLowerCase()}"`;
    else if (next) tag += ` before "${next.headline.toLowerCase()}"`;
    return { round: r.round, tag: `${tag}: ${sign}${formatCoins(profit)} coins`, profit, headline: now?.headline };
  });

  const t = totals(state.history);
  const purchases = state.history.reduce((s, r) => s + r.bought * r.buyPrice, 0);
  const other = t.costs - purchases;
  const incomeStatement = [
    { label: 'Sales revenue', amount: t.revenue },
    { label: 'Cost of tomatoes bought', amount: -purchases },
    { label: 'Transport, storage and rent', amount: -other },
    { label: 'Net profit', amount: t.revenue - t.costs },
    { label: 'Value of tomatoes that spoiled', amount: -t.spoiledValue },
  ];

  const suggestions: string[] = [];
  const stockouts = state.history.filter((r) => r.stockout && r.demand > 0).length;
  const spoilRounds = state.history.filter((r) => r.spoiled > 0).length;
  const overpriced = state.history.filter((r) => r.decision.sellPrice > r.refPrice * 1.2).length;
  const underpriced = state.history.filter((r) => r.decision.sellPrice < r.refPrice * 0.85 && r.stockout).length;
  const missed = newsChecks(config, state).filter((c) => !c.met);
  const coolUsed = state.history.some((r) => r.decision.storage === 'cool');

  if (t.spoiled > t.sold * 0.15)
    suggestions.push(
      coolUsed
        ? 'Many crates spoiled. Try buying close to the expected demand shown each week.'
        : 'Many crates spoiled. Try the cool room in hot weeks, or buy closer to the expected demand.',
    );
  if (stockouts >= Math.ceil(state.history.length / 3))
    suggestions.push(`You sold out in ${stockouts} weeks. Buying a few more crates could have earned more.`);
  if (overpriced) suggestions.push(`Your price was far above the market in ${overpriced} weeks. Stay within about 20% of the market price.`);
  if (underpriced) suggestions.push(`You sold out at low prices in ${underpriced} weeks. When you sell out, try raising your price a little.`);
  if (missed.length) suggestions.push(`Read the news first: "${missed[0]!.headline}" was a signal to change your plan.`);
  if (spoilRounds === 0 && stockouts === 0) suggestions.push('Your buying matched demand well. Next time, test a slightly higher price.');
  suggestions.push('Compare both markets: Makola is busier, but Kaneshie has cheaper transport and calmer shoppers.');
  suggestions.push('Keep some cash back each week so rent never catches you short.');

  return { timeline, incomeStatement, suggestions: suggestions.slice(0, 3) };
}
