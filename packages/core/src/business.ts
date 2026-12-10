import { SubmitDecisionInput, paths } from '@funpath/shared';
import {
  newVenture,
  reconcile,
  resolveRound,
  scoreClass,
  SimError,
  tomatoChallenge,
  validateDecision,
  type LedgerEntry,
} from '@funpath/sim';
import { z } from 'zod';
import { awardXp } from './learning';
import { newId, parse, requireClassStaff, requireMember } from './guards';
import { CoreError, docId, type Ctx } from './store';
import type { BizChallengeDoc, DecisionDoc, EnrolmentDoc, VentureDoc } from './types';

const challengePath = paths.bizChallenge;
const venturesCol = (o: string, b: string) => `orgs/${o}/bizChallenges/${b}/ventures`;

async function loadChallenge(ctx: Ctx, orgId: string, challengeId: string): Promise<BizChallengeDoc> {
  const ch = await ctx.store.get<BizChallengeDoc>(challengePath(orgId, challengeId));
  if (!ch) throw new CoreError('not-found', 'Challenge not found.');
  return ch;
}

async function writeEntries(ctx: Ctx, orgId: string, challengeId: string, uid: string, entries: LedgerEntry[]) {
  for (const e of entries) {
    const path = paths.ventureLedger(orgId, challengeId, uid, docId(e.idempotencyKey));
    // The idempotency key is the document id: a retried request cannot post twice.
    if (!(await ctx.store.get(path))) await ctx.store.create(path, e);
  }
}

async function openVenture(ctx: Ctx, orgId: string, challengeId: string, ch: BizChallengeDoc, uid: string, displayName: string) {
  const path = paths.venture(orgId, challengeId, uid);
  const existing = await ctx.store.get<VentureDoc>(path);
  if (existing) return existing;
  const { state, entries } = newVenture(ch.config, uid);
  // A late joiner starts at the class's current round with untouched capital.
  state.round = Math.min(ch.round, ch.config.rounds + 1);
  const doc: VentureDoc = { uid, displayName, state, updatedAt: ctx.now };
  await ctx.store.create(path, doc);
  await writeEntries(ctx, orgId, challengeId, uid, entries);
  return doc;
}

export async function createBizChallenge(ctx: Ctx, input: unknown) {
  const data = parse(
    z.object({
      orgId: z.string(),
      classId: z.string(),
      title: z.string().trim().min(1).max(80).nullish().transform((v) => v ?? undefined),
      seed: z.string().max(64).nullish().transform((v) => v ?? undefined),
      rounds: z.number().int().min(6).max(10).default(8),
      startingCoins: z.number().int().min(50).max(500).default(100),
      sensitivityScale: z.number().min(0.5).max(2).default(1),
    }),
    input,
  );
  const { claims } = await requireClassStaff(ctx, data.orgId, data.classId);
  const base = tomatoChallenge();
  const config = tomatoChallenge({
    seed: data.seed ?? newId(ctx),
    rounds: data.rounds,
    startingCash: data.startingCoins * 100,
    title: data.title ?? base.title,
    markets: base.markets.map((m) => ({ ...m, sensitivity: Math.round(m.sensitivity * data.sensitivityScale * 100) / 100 })),
  });
  const challengeId = newId(ctx, 'b_');
  const doc: BizChallengeDoc = {
    classId: data.classId,
    title: config.title,
    config,
    round: 1,
    status: 'open',
    createdBy: claims.uid,
    createdAt: ctx.now,
    leaderboard: [],
  };
  await ctx.store.create(challengePath(data.orgId, challengeId), doc);

  const roster = await ctx.store.list<EnrolmentDoc>(`orgs/${data.orgId}/classes/${data.classId}/enrolments`, [['status', '==', 'active']]);
  for (const e of roster) await openVenture(ctx, data.orgId, challengeId, doc, e.id, e.data.displayName);
  await rebuildLeaderboard(ctx, data.orgId, challengeId);
  return { challengeId, seed: config.seed };
}

/** Submitting again before the round closes replaces the earlier decision. */
export async function submitDecision(ctx: Ctx, input: unknown) {
  const data = parse(SubmitDecisionInput, input);
  const me = requireMember(ctx, data.orgId, ['student']);
  const ch = await loadChallenge(ctx, data.orgId, data.challengeId);
  if (ch.status !== 'open') throw new CoreError('failed-precondition', 'This challenge has finished.');
  if (data.round !== ch.round) throw new CoreError('failed-precondition', `Round ${data.round} is closed. The class is on round ${ch.round}.`);
  const enrolled = await ctx.store.get<EnrolmentDoc>(paths.enrolment(data.orgId, ch.classId, me.uid));
  if (!enrolled || enrolled.status !== 'active') throw new CoreError('permission-denied', 'You are not in this class.');
  try {
    validateDecision(ch.config, data.decision);
  } catch (e) {
    if (e instanceof SimError) throw new CoreError('invalid-argument', e.message);
    throw e;
  }
  await openVenture(ctx, data.orgId, data.challengeId, ch, me.uid, enrolled.displayName);
  const doc: DecisionDoc = { round: data.round, decision: data.decision, submittedAt: ctx.now };
  await ctx.store.set(paths.ventureDecision(data.orgId, data.challengeId, me.uid, data.round), doc);
  return { ok: true, round: data.round };
}

/**
 * Close the round: resolve every venture with the shared engine, post ledger
 * entries, rebuild the leaderboard. Passing the expected round makes a
 * double-click (or a retried request) harmless.
 */
export async function advanceRound(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), challengeId: z.string(), expectedRound: z.number().int() }), input);
  const ch = await loadChallenge(ctx, data.orgId, data.challengeId);
  await requireClassStaff(ctx, data.orgId, ch.classId);
  if (ch.status !== 'open' || ch.round !== data.expectedRound) return { round: ch.round, status: ch.status, alreadyDone: true };

  const ventures = await ctx.store.list<VentureDoc>(venturesCol(data.orgId, data.challengeId));
  let submitted = 0;
  for (const v of ventures) {
    if (v.data.state.round !== ch.round) continue;
    const d = await ctx.store.get<DecisionDoc>(paths.ventureDecision(data.orgId, data.challengeId, v.id, ch.round));
    if (d) submitted++;
    const result = resolveRound(ch.config, v.data.state, d?.decision ?? null, ch.round);
    await writeEntries(ctx, data.orgId, data.challengeId, v.id, result.entries);
    await ctx.store.set(paths.venture(data.orgId, data.challengeId, v.id), { ...v.data, state: result.state, updatedAt: ctx.now });
  }

  const nextRound = ch.round + 1;
  const finished = nextRound > ch.config.rounds;
  await ctx.store.set(challengePath(data.orgId, data.challengeId), {
    ...ch,
    round: nextRound,
    status: finished ? 'finished' : 'open',
  } satisfies BizChallengeDoc);
  await rebuildLeaderboard(ctx, data.orgId, data.challengeId);

  if (finished) {
    for (const v of ventures) {
      const fresh = await ctx.store.get<VentureDoc>(paths.venture(data.orgId, data.challengeId, v.id));
      if (fresh && fresh.state.cash > ch.config.startingCash) {
        await awardXp(ctx, data.orgId, v.id, 'business', 50, `biz_${data.challengeId}`, `Finished "${ch.title}" in profit`, (p) => {
          if (!p.badges.includes('trader')) p.badges.push('trader');
        });
      }
    }
  }
  return { round: nextRound, status: finished ? 'finished' : 'open', resolved: ventures.length, submitted, alreadyDone: false };
}

async function rebuildLeaderboard(ctx: Ctx, orgId: string, challengeId: string) {
  const ch = await loadChallenge(ctx, orgId, challengeId);
  const ventures = await ctx.store.list<VentureDoc>(venturesCol(orgId, challengeId));
  if (!ventures.length) return;
  const scores = scoreClass(ch.config, ventures.map((v) => v.data.state));
  for (const [i, v] of ventures.entries()) {
    await ctx.store.set(paths.venture(orgId, challengeId, v.id), { ...v.data, score: scores[i] });
  }
  const leaderboard = ventures
    .map((v, i) => ({ ventureId: v.id, displayName: v.data.displayName, total: scores[i]!.total, rank: scores[i]!.rank, cash: v.data.state.cash }))
    .sort((a, b) => a.rank - b.rank);
  await ctx.store.set(challengePath(orgId, challengeId), { ...ch, leaderboard });
}

/** Audit helper for tests and the teacher view: does every ledger add up? */
export async function auditVentures(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), challengeId: z.string() }), input);
  const ch = await loadChallenge(ctx, data.orgId, data.challengeId);
  await requireClassStaff(ctx, data.orgId, ch.classId);
  const ventures = await ctx.store.list<VentureDoc>(venturesCol(data.orgId, data.challengeId));
  const results: { uid: string; ok: boolean }[] = [];
  for (const v of ventures) {
    const entries = await ctx.store.list<LedgerEntry>(`${paths.venture(data.orgId, data.challengeId, v.id)}/ledger`);
    entries.sort((a, b) => a.data.round - b.data.round || order(a.data.kind) - order(b.data.kind));
    results.push({ uid: v.id, ok: reconcile(entries.map((e) => e.data), v.data.state) });
  }
  return { ok: results.every((r) => r.ok), results };
}

const KIND_ORDER = ['opening', 'storage', 'rent', 'purchase', 'transport', 'sale', 'spoilage'];
const order = (k: string) => KIND_ORDER.indexOf(k);
