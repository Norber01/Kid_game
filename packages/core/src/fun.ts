/**
 * The fun layer on the server: the learner's pet, the daily challenge with
 * its prize wheel, and the class team goal. Answers, prizes and unlocks are
 * all worked out here from saved progress, never taken from the phone.
 */
import {
  ACCESSORIES,
  checkPet,
  DAILY_QUESTIONS,
  dailyQuestions,
  dailyXp,
  DEFAULT_TEAM_GOAL,
  DEFAULT_TEAM_REWARD,
  funStats,
  GHANA_LEVELS,
  paths,
  PETS,
  spinWheel,
  type PetState,
  type TeamGoal,
} from '@funpath/shared';
import { z } from 'zod';
import { emptyProgress } from './accounts';
import { dayKey, parse, requireClassStaff, requireMember } from './guards';
import { awardXp } from './learning';
import { CoreError, type Ctx } from './store';
import type { ClassDoc, MemberDoc, ProgressDoc } from './types';

async function progressOf(ctx: Ctx, orgId: string, uid: string): Promise<ProgressDoc> {
  const p = await ctx.store.get<ProgressDoc>(paths.progress(orgId, uid));
  if (p) return p;
  const m = await ctx.store.get<MemberDoc>(paths.member(orgId, uid));
  return emptyProgress(uid, m?.displayName ?? 'Learner', m?.centreIds ?? [], ctx.now);
}

/** Choose, name and dress the pet. Only things the learner has unlocked can be worn. */
export async function setPet(ctx: Ctx, input: unknown) {
  const data = parse(
    z.object({
      orgId: z.string(),
      pet: z.object({
        kind: z.enum(PETS.map((p) => p.id) as [string, ...string[]]),
        name: z.string().max(40),
        wear: z.array(z.enum(ACCESSORIES.map((a) => a.id) as [string, ...string[]])).max(3),
      }),
    }),
    input,
  );
  const me = requireMember(ctx, data.orgId, ['student']);
  const progress = await progressOf(ctx, data.orgId, me.uid);
  const pet: PetState = { kind: data.pet.kind as PetState['kind'], name: data.pet.name.trim(), wear: [...new Set(data.pet.wear)] };
  const problem = checkPet(pet, funStats(progress));
  if (problem) throw new CoreError('invalid-argument', problem);
  progress.pet = pet;
  progress.updatedAt = ctx.now;
  await ctx.store.set(paths.progress(data.orgId, me.uid), progress);
  return { pet };
}

/**
 * Today's challenge: five questions from the learner's class lessons, graded
 * here, then the prize wheel. Once a day; the wheel's stop is fixed per learner
 * per day, so trying again cannot win more.
 */
export async function submitDaily(ctx: Ctx, input: unknown) {
  const data = parse(
    z.object({
      orgId: z.string(),
      level: z.enum(GHANA_LEVELS).nullish().transform((v) => v ?? undefined),
      answers: z.array(z.string().max(200)).length(DAILY_QUESTIONS),
    }),
    input,
  );
  const me = requireMember(ctx, data.orgId, ['student']);
  const today = dayKey(ctx.now);
  const before = await progressOf(ctx, data.orgId, me.uid);
  if (before.daily?.lastDay === today) throw new CoreError('failed-precondition', 'You did today’s challenge already. Come back tomorrow for a new one!');

  const questions = dailyQuestions(data.level, today);
  const right = questions.map((q, i) => data.answers[i] === q.answer);
  const correct = right.filter(Boolean).length;
  const wheel = spinWheel(me.uid, today, before.stickers ?? []);
  const xp = await awardXp(ctx, data.orgId, me.uid, 'daily', dailyXp(correct) + wheel.xp, `daily_${today}`, `Daily challenge: ${correct}/${questions.length}`, (p) => {
    p.daily = { lastDay: today, count: (p.daily?.count ?? 0) + 1, lastScore: correct };
    if (wheel.sticker) p.stickers = [...new Set([...(p.stickers ?? []), wheel.sticker])];
  });
  return {
    correct,
    total: questions.length,
    right,
    answers: questions.map((q) => q.answer),
    wheel,
    xp: xp.awarded,
    newBadges: xp.newBadges,
    streak: xp.progress.streak.days,
  };
}

const freshTeam = (now: number, goal = DEFAULT_TEAM_GOAL, reward = DEFAULT_TEAM_REWARD): TeamGoal => ({ goal, reward, xp: 0, startedAt: now });

/** A teacher sets the class's shared XP goal and what the class gets for reaching it. Starts the count again. */
export async function setTeamGoal(ctx: Ctx, input: unknown) {
  const data = parse(
    z.object({ orgId: z.string(), classId: z.string(), goal: z.number().int().min(50).max(100_000), reward: z.string().trim().min(2).max(80) }),
    input,
  );
  const { cls } = await requireClassStaff(ctx, data.orgId, data.classId);
  const team = freshTeam(ctx.now, data.goal, data.reward);
  await ctx.store.set<ClassDoc>(paths.class(data.orgId, data.classId), { ...cls, team });
  return { team };
}

/** Add a learner's new XP to every class they are in. */
export async function addTeamXp(ctx: Ctx, orgId: string, uid: string, amount: number): Promise<void> {
  if (amount <= 0) return;
  const member = await ctx.store.get<MemberDoc>(paths.member(orgId, uid));
  for (const classId of member?.classIds ?? []) {
    const path = paths.class(orgId, classId);
    const cls = await ctx.store.get<ClassDoc>(path);
    if (!cls || cls.archived) continue;
    const team = { ...(cls.team ?? freshTeam(ctx.now)) };
    team.xp += amount;
    if (!team.reachedAt && team.xp >= team.goal) team.reachedAt = ctx.now;
    await ctx.store.set(path, { team }, { merge: true });
  }
}
