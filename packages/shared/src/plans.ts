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

// ---------------- Sign-in codes ----------------

const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** A code like HILLTOP-K7QP2M: the school's name, so it is easy to recognise, plus 6 random characters (a billion choices). */
export function makeLoginCode(orgName: string, rng: () => number): string {
  // The first real word of the name: "The Sunrise Learning Hub" -> SUNRISE.
  const words = orgName.toUpperCase().normalize('NFD').replace(/[^A-Z ]/g, '').split(' ').filter((w) => w && w !== 'THE');
  const prefix = (words[0] ?? 'FUNPATH').slice(0, 8);
  const tail = Array.from({ length: 6 }, () => CODE_ABC[Math.floor(rng() * CODE_ABC.length)]).join('');
  return `${prefix}-${tail}`;
}

/** What people type is forgiving: any case, spaces or dashes. */
export function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'madam', 'dr', 'sir', 'rev', 'prof', 'auntie', 'uncle', 'teacher']);

/** "Kofi Mensah" -> "kofi". People sign in with this, so it stays short. */
export function usernameFrom(name: string): string {
  const words = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  // "Mr Boateng" becomes "mrboateng", not "mr".
  const first = TITLES.has(words[0] ?? '') && words[1] ? words[0]! + words[1] : words[0];
  return (first ?? 'learner').slice(0, 20);
}

/** Usernames ignore case and spaces at sign-in. */
export function normalizeUsername(u: string): string {
  return u.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s.]+/g, '');
}
