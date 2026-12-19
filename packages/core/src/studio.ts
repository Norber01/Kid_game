import { checkSitePhotos, paths } from '@funpath/shared';
import { z } from 'zod';
import { awardXp } from './learning';
import { audit, newId, parse, pseudonymFor, requireClassStaff, requireMember } from './guards';
import { CoreError, type Ctx } from './store';
import type { GalleryDoc, MemberDoc, ProjectDoc } from './types';

/** Reactions come from a fixed set: no free-text comments between learners. */
export const REACTIONS = ['👏', '😍', '🤩', '😂', '💡', '🔥'] as const;

const BLOCKED_WORDS = ['stupid', 'idiot', 'kill', 'hate', 'sex', 'drugs'];

function cleanTitle(title: string): string {
  const t = title.trim().slice(0, 60);
  if (BLOCKED_WORDS.some((w) => t.toLowerCase().includes(w))) throw new CoreError('invalid-argument', 'Please choose a kinder title.');
  return t;
}

export async function saveProject(ctx: Ctx, input: unknown) {
  const data = parse(
    z.object({
      orgId: z.string(),
      projectId: z.string().nullish().transform((v) => v ?? undefined),
      classId: z.string().nullable().default(null),
      type: z.enum(['game', 'website']),
      title: z.string().min(1).max(60),
      data: z.unknown(),
    }),
    input,
  );
  const me = requireMember(ctx, data.orgId, ['student']);
  if (JSON.stringify(data.data ?? null).length > 200_000) throw new CoreError('invalid-argument', 'Project is too large.');
  if (data.type === 'website') {
    const bad = checkSitePhotos(data.data);
    if (bad) throw new CoreError('invalid-argument', bad);
  }
  const projectId = data.projectId ?? newId(ctx, 'p_');
  const path = paths.project(data.orgId, projectId);
  const existing = await ctx.store.get<ProjectDoc>(path);
  if (existing && existing.ownerUid !== me.uid) throw new CoreError('permission-denied', 'Not your project.');
  if (existing && existing.status === 'submitted') throw new CoreError('failed-precondition', 'Wait for your teacher to review it first.');
  const member = await ctx.store.get<MemberDoc>(paths.member(data.orgId, me.uid));
  const doc: ProjectDoc = {
    ownerUid: me.uid,
    ownerName: member?.displayName ?? 'Learner',
    pseudonym: pseudonymFor(me.uid),
    classId: data.classId,
    type: data.type,
    title: cleanTitle(data.title),
    status: existing?.status === 'approved' ? 'approved' : 'draft',
    data: data.data,
    updatedAt: ctx.now,
  };
  await ctx.store.set(path, doc);
  return { projectId };
}

export async function submitProject(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), projectId: z.string() }), input);
  const me = requireMember(ctx, data.orgId, ['student']);
  const path = paths.project(data.orgId, data.projectId);
  const p = await ctx.store.get<ProjectDoc>(path);
  if (!p || p.ownerUid !== me.uid) throw new CoreError('not-found', 'Project not found.');
  if (!p.classId) throw new CoreError('failed-precondition', 'Pick a class so a teacher can review it.');
  await ctx.store.set(path, { ...p, status: 'submitted', updatedAt: ctx.now });
  await awardXp(ctx, data.orgId, me.uid, 'project', 30, `project_${data.projectId}`, `Submitted "${p.title}"`, (pr) => {
    if (!pr.badges.includes('maker')) pr.badges.push('maker');
  });
  return { ok: true };
}

/** Teacher approval is the only way into the gallery, and it publishes a pseudonym, never a name. */
export async function reviewProject(ctx: Ctx, input: unknown) {
  const data = parse(
    z.object({ orgId: z.string(), projectId: z.string(), approve: z.boolean(), feedback: z.string().max(500).default('') }),
    input,
  );
  const path = paths.project(data.orgId, data.projectId);
  const p = await ctx.store.get<ProjectDoc>(path);
  if (!p || !p.classId) throw new CoreError('not-found', 'Project not found.');
  const { claims } = await requireClassStaff(ctx, data.orgId, p.classId);
  if (p.status !== 'submitted') throw new CoreError('failed-precondition', 'Only submitted projects can be reviewed.');
  await ctx.store.set(path, { ...p, status: data.approve ? 'approved' : 'changesRequested', feedback: data.feedback, updatedAt: ctx.now });
  if (data.approve) {
    const g: GalleryDoc = {
      orgId: data.orgId,
      projectId: data.projectId,
      pseudonym: p.pseudonym,
      title: p.title,
      type: p.type,
      scope: 'org',
      data: p.data,
      reactions: {},
      approvedBy: claims.uid,
      approvedAt: ctx.now,
      hidden: false,
    };
    await ctx.store.set(paths.gallery(`${data.orgId}_${data.projectId}`), g);
  }
  await audit(ctx, data.orgId, data.approve ? 'project.approve' : 'project.changes', path);
  return { ok: true };
}

export async function react(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), itemId: z.string(), emoji: z.enum(REACTIONS) }), input);
  const me = requireMember(ctx, data.orgId);
  const path = paths.gallery(data.itemId);
  const g = await ctx.store.get<GalleryDoc>(path);
  if (!g || g.hidden || (g.scope === 'org' && g.orgId !== data.orgId)) throw new CoreError('not-found', 'Item not found.');
  const mark = `${path}/reactors/${me.uid}`;
  if (await ctx.store.get(mark)) throw new CoreError('already-exists', 'You already reacted.');
  await ctx.store.create(mark, { emoji: data.emoji, at: ctx.now });
  await ctx.store.set(path, { ...g, reactions: { ...g.reactions, [data.emoji]: (g.reactions[data.emoji] ?? 0) + 1 } });
  return { ok: true };
}

export async function reportItem(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), itemId: z.string(), reason: z.enum(['unkind', 'unsafe', 'personal-info', 'other']) }), input);
  const me = requireMember(ctx, data.orgId);
  await ctx.store.create(paths.report(newId(ctx, 'r_')), { itemId: data.itemId, orgId: data.orgId, reason: data.reason, by: me.uid, at: ctx.now, status: 'open' });
  return { ok: true };
}

/** One-click takedown by staff. */
export async function hideItem(ctx: Ctx, input: unknown) {
  const data = parse(z.object({ orgId: z.string(), itemId: z.string() }), input);
  requireMember(ctx, data.orgId, ['teacher', 'centreAdmin', 'orgAdmin']);
  const path = paths.gallery(data.itemId);
  const g = await ctx.store.get<GalleryDoc>(path);
  if (!g || g.orgId !== data.orgId) throw new CoreError('not-found', 'Item not found.');
  await ctx.store.set(path, { ...g, hidden: true });
  await audit(ctx, data.orgId, 'gallery.hide', path);
  return { ok: true };
}
