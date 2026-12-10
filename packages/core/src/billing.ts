/**
 * Paying for FuNPath. A school or family pays; until then only its admin can
 * sign in, and only to reach the billing page. Teachers and learners are
 * refused by the paid-org gate (index.ts) and by the Firestore rules.
 */
import {
  addMonths,
  ConfirmPaymentInput,
  CURRENCY,
  GrantAccessInput,
  isPaid,
  planById,
  StartCheckoutInput,
  paths,
  type Plan,
} from '@funpath/shared';
import { audit, newId, parse, requireAuth, requireMember } from './guards';
import { CoreError, type Ctx } from './store';
import type { OrgDoc, PaymentDoc } from './types';

const paymentPath = (orgId: string, ref: string) => `orgs/${orgId}/payments/${ref}`;

export const PLATFORM_ORG = 'platform';

async function loadOrg(ctx: Ctx, orgId: string): Promise<OrgDoc> {
  const org = await ctx.store.get<OrgDoc>(paths.org(orgId));
  if (!org) throw new CoreError('not-found', 'Organisation not found.');
  return org;
}

function planFor(org: OrgDoc, planId: string): Plan {
  const plan = planById(planId);
  if (!plan) throw new CoreError('invalid-argument', 'Unknown plan.');
  if (plan.kind !== org.kind) throw new CoreError('invalid-argument', `That plan is for ${plan.kind} accounts.`);
  return plan;
}

/** Throws unless the caller's organisation is paid up. Admins of unpaid orgs only reach billing. */
export async function requirePaidOrg(ctx: Ctx): Promise<void> {
  const c = ctx.claims;
  if (!c || c.role === 'superAdmin') return;
  const org = await ctx.store.get<OrgDoc>(paths.org(c.orgId));
  if (!org) throw new CoreError('not-found', 'Organisation not found.');
  if (!isPaid(org.billing, ctx.now)) {
    throw new CoreError(
      'failed-precondition',
      c.role === 'orgAdmin'
        ? 'Your FuNPath plan is not active. Pay on the billing page to open it for your teachers and learners.'
        : org.kind === 'family'
          ? 'Your family plan is not active yet. Ask your parent or guardian to pay for FuNPath.'
          : 'Your school has not activated FuNPath yet. Ask your school to pay for it.',
    );
  }
}

/** Extend access from whichever is later: now, or the current end date. */
async function applyPlan(ctx: Ctx, orgId: string, org: OrgDoc, plan: Plan, months: number): Promise<number> {
  const from = Math.max(ctx.now, org.billing.paidUntil);
  const paidUntil = addMonths(from, months);
  // Seats never drop below what the org already had on a still-running plan.
  const seats = isPaid(org.billing, ctx.now) ? Math.max(plan.seats, org.billing.seats) : plan.seats;
  await ctx.store.set(paths.org(orgId), { ...org, billing: { planId: plan.id, paidUntil, seats } });
  return paidUntil;
}

/** The admin picks a plan: we record a pending payment and get a payment page link. */
export async function startCheckout(ctx: Ctx, input: unknown) {
  const data = parse(StartCheckoutInput, input);
  requireMember(ctx, data.orgId, ['orgAdmin']);
  const org = await loadOrg(ctx, data.orgId);
  const plan = planFor(org, data.planId);
  if (!ctx.payments) throw new CoreError('failed-precondition', 'Online payment is not switched on yet. Contact FuNPath to pay by Mobile Money or bank.');

  const reference = newId(ctx, 'pay_');
  const payment: PaymentDoc = {
    planId: plan.id,
    amountPesewas: plan.pricePesewas,
    currency: CURRENCY,
    status: 'pending',
    method: ctx.payments.method,
    by: ctx.uid!,
    createdAt: ctx.now,
  };
  await ctx.store.create(paymentPath(data.orgId, reference), payment);
  const { authorizationUrl } = await ctx.payments.initialize({
    reference,
    amountPesewas: plan.pricePesewas,
    currency: CURRENCY,
    email: ctx.email ?? `${data.orgId}@billing.funpath.app`,
    callbackUrl: data.callbackUrl,
    metadata: { orgId: data.orgId, planId: plan.id },
  });
  return { reference, authorizationUrl };
}

/**
 * Check a payment with the provider and, if it went through, open the org.
 * Safe to call twice (the payer's browser and the provider's webhook both do).
 */
export async function applyVerifiedPayment(ctx: Ctx, orgId: string, reference: string) {
  const path = paymentPath(orgId, reference);
  const payment = await ctx.store.get<PaymentDoc>(path);
  if (!payment) throw new CoreError('not-found', 'Payment not found.');
  const org = await loadOrg(ctx, orgId);
  if (payment.status === 'paid') return { status: 'paid' as const, paidUntil: org.billing.paidUntil };
  if (!ctx.payments) throw new CoreError('failed-precondition', 'Online payment is not switched on.');

  const result = await ctx.payments.verify(reference);
  if (result.status === 'pending') return { status: 'pending' as const, paidUntil: org.billing.paidUntil };
  if (result.status !== 'success' || result.currency !== payment.currency || result.amountPesewas < payment.amountPesewas) {
    await ctx.store.set(path, { ...payment, status: 'failed' });
    return { status: 'failed' as const, paidUntil: org.billing.paidUntil };
  }
  const plan = planFor(org, payment.planId);
  const paidUntil = await applyPlan(ctx, orgId, org, plan, plan.months);
  await ctx.store.set(path, { ...payment, status: 'paid', paidAt: ctx.now, paidUntil });
  await audit(ctx, orgId, 'billing.paid', path);
  return { status: 'paid' as const, paidUntil };
}

export async function confirmPayment(ctx: Ctx, input: unknown) {
  const data = parse(ConfirmPaymentInput, input);
  requireMember(ctx, data.orgId, ['orgAdmin']);
  return applyVerifiedPayment(ctx, data.orgId, data.reference);
}

/** FuNPath staff: open an org after a cash / bank payment, or for a free pilot. */
export async function grantAccess(ctx: Ctx, input: unknown) {
  const data = parse(GrantAccessInput, input);
  requireAuth(ctx);
  if (ctx.claims?.role !== 'superAdmin') throw new CoreError('permission-denied', 'Only FuNPath staff can do this.');
  const org = await loadOrg(ctx, data.orgId);
  const plan = planFor(org, data.planId);
  const paidUntil = await applyPlan(ctx, data.orgId, org, plan, data.months);
  const reference = newId(ctx, 'man_');
  const payment: PaymentDoc = {
    planId: plan.id,
    amountPesewas: 0,
    currency: CURRENCY,
    status: 'paid',
    method: 'manual',
    by: ctx.uid!,
    createdAt: ctx.now,
    paidAt: ctx.now,
    paidUntil,
    note: data.note,
  };
  await ctx.store.create(paymentPath(data.orgId, reference), payment);
  await audit(ctx, data.orgId, 'billing.granted', paymentPath(data.orgId, reference));
  return { paidUntil };
}

/** The people who run FuNPath claim the platform role once, with a verified email on the allow list. */
export async function claimPlatformAdmin(ctx: Ctx) {
  const uid = requireAuth(ctx);
  if (ctx.claims?.role === 'superAdmin') return { ok: true };
  if (ctx.claims?.orgId) throw new CoreError('failed-precondition', 'This account already belongs to an organisation. Use a separate email.');
  const email = ctx.email?.toLowerCase();
  const list = (ctx.platformAdmins ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!email || !list.includes(email)) throw new CoreError('permission-denied', 'This email is not on the FuNPath staff list.');
  if (!ctx.emailVerified) throw new CoreError('failed-precondition', 'Verify your email first (we sent you a link), then try again.');
  await ctx.auth.setClaims(uid, { orgId: PLATFORM_ORG, role: 'superAdmin', centreIds: [] });
  return { ok: true };
}
