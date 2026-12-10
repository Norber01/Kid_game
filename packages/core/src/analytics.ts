import { paths } from '@funpath/shared';
import { z } from 'zod';
import { dayKey, parse, requireMember } from './guards';
import type { Ctx } from './store';
import type { AttemptDoc, CentreDoc, ProgressDoc, RollupDoc } from './types';

/**
 * Daily rollup. In production a scheduled function runs this for every org at
 * night; dashboards read only the rollup, never raw attempts, to keep reads low.
 */
export async function buildRollup(ctx: Ctx, orgId: string): Promise<RollupDoc> {
  const centres = await ctx.store.list<CentreDoc>(`orgs/${orgId}/centres`);
  const progress = await ctx.store.list<ProgressDoc>(`orgs/${orgId}/progress`);
  const quizzes = await ctx.store.list<AttemptDoc>(`orgs/${orgId}/attempts`, [['kind', '==', 'quiz']]);
  const today = dayKey(ctx.now);
  const centreOf = new Map(progress.map((p) => [p.id, p.data.centreIds[0]]));

  const out: RollupDoc['centres'] = {};
  for (const c of centres) out[c.id] = { name: c.data.name, learners: 0, xp: 0, lessons: 0, avgQuiz: 0, activeToday: 0 };
  for (const p of progress) {
    const row = out[p.data.centreIds[0] ?? ''];
    if (!row) continue;
    row.learners++;
    row.xp += p.data.xp;
    row.lessons += p.data.lessonsDone.length;
    if (p.data.streak.lastDay === today) row.activeToday++;
  }
  const quizSums: Record<string, { sum: number; n: number }> = {};
  for (const a of quizzes) {
    if (a.data.status !== 'graded') continue;
    const c = centreOf.get(a.data.uid);
    if (!c) continue;
    quizSums[c] ??= { sum: 0, n: 0 };
    quizSums[c].sum += a.data.percent ?? 0;
    quizSums[c].n++;
  }
  for (const [c, s] of Object.entries(quizSums)) if (out[c]) out[c].avgQuiz = Math.round(s.sum / s.n);

  const doc: RollupDoc = { day: today, centres: out, builtAt: ctx.now };
  await ctx.store.set(`orgs/${orgId}/rollups/${today}`, doc);
  return doc;
}

/** Org admins can refresh today's rollup on demand. */
export async function refreshRollup(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string() }), input);
  requireMember(ctx, data.orgId, ['orgAdmin']);
  return buildRollup(ctx, data.orgId);
}

