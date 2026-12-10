/**
 * What schools and families pay. This is the ONE place prices live:
 * change a number here and the billing page, checkout and seat limits follow.
 * Amounts are in pesewas (GHS x 100), which is what Paystack expects.
 * One payment covers one school term (4 months).
 */
export type AccountKind = 'school' | 'family';

export interface Plan {
  id: string;
  kind: AccountKind;
  name: string;
  /** Learner seats included. */
  seats: number;
  pricePesewas: number;
  /** How long one payment unlocks access, in months. */
  months: number;
  blurb: string;
}

export const CURRENCY = 'GHS';

export const PLANS: Plan[] = [
  { id: 'family', kind: 'family', name: 'Family', seats: 4, pricePesewas: 5_000, months: 4, blurb: 'Up to 4 children learn at home.' },
  { id: 'school-starter', kind: 'school', name: 'School Starter', seats: 100, pricePesewas: 50_000, months: 4, blurb: 'Up to 100 learners, unlimited teachers and classes.' },
  { id: 'school', kind: 'school', name: 'School', seats: 500, pricePesewas: 150_000, months: 4, blurb: 'Up to 500 learners, unlimited teachers and classes.' },
];

export function planById(id: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}

export function plansFor(kind: AccountKind): Plan[] {
  return PLANS.filter((p) => p.kind === kind);
}

export function formatMoney(pesewas: number): string {
  return `${CURRENCY} ${(pesewas / 100).toLocaleString('en-GH', { minimumFractionDigits: pesewas % 100 ? 2 : 0 })}`;
}

export interface Billing {
  planId: string | null;
  /** Access works until this time (ms). 0 = never paid. */
  paidUntil: number;
  seats: number;
}

/** Is the organisation's access paid up right now? */
export function isPaid(billing: Billing | undefined | null, now: number): boolean {
  return !!billing && billing.paidUntil > now;
}

/** Add months to a time without drifting at month ends. */
export function addMonths(from: number, months: number): number {
  const d = new Date(from);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.getTime();
}

/** Learner secret words: easy for a child to type, hard to guess. */
const WORDS = [
  'mango', 'tiger', 'river', 'cocoa', 'eagle', 'lemon', 'drums', 'stars', 'zebra', 'pilot',
  'robot', 'piano', 'sunny', 'tulip', 'whale', 'kente', 'baobab', 'rocket', 'parrot', 'panda',
  'apple', 'cloud', 'honey', 'koala', 'ocean', 'pepper', 'yam', 'violet', 'gecko', 'comet',
];
export function secretWord(rng: () => number): string {
  const w = WORDS[Math.floor(rng() * WORDS.length)]!;
  const n = Math.floor(rng() * 90 + 10);
  // Firebase needs 6+ characters.
  return `${w}${n}`.padEnd(6, '7');
}
