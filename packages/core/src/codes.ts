/**
 * Signing in with a code and a name. Each organisation has a Student code
 * (shared with students; teachers can see it too) and a Teacher code (shared
 * only with staff), so a student who knows their teacher's name still cannot
 * sign in as the teacher. Families have only a Student code.
 */
import { CodeSignInInput, isPaid, makeLoginCode, normalizeCode, normalizeUsername, paths, RotateCodeInput } from '@funpath/shared';
import { audit, parse, requireMember } from './guards';
import { CoreError, type Ctx } from './store';
import type { CodeDoc, LoginCodeDoc, MemberDoc, OrgDoc } from './types';

export type CodeKind = 'student' | 'staff';
export const codePath = (orgId: string, kind: CodeKind) => `orgs/${orgId}/codes/${kind}`;
const indexPath = (code: string) => `loginCodes/${normalizeCode(code)}`;

/** Make (or replace) an organisation's code. The old code stops working at once. */
export async function issueCode(ctx: Ctx, orgId: string, orgName: string, kind: CodeKind): Promise<string> {
  const old = await ctx.store.get<CodeDoc>(codePath(orgId, kind));
  let code = '';
  for (let i = 0; i < 10 && !code; i++) {
    const c = makeLoginCode(orgName, ctx.random);
    if (!(await ctx.store.get(indexPath(c)))) code = c;
  }
  if (!code) throw new CoreError('resource-exhausted', 'Could not make a code. Try again.');
  const entry: LoginCodeDoc = { orgId, kind };
  await ctx.store.create(indexPath(code), entry);
  const doc: CodeDoc = { code, updatedAt: ctx.now };
  await ctx.store.set(codePath(orgId, kind), doc);
  if (old) await ctx.store.delete(indexPath(old.code));
  return code;
}

/** The boss makes a new code, e.g. if the old one was shared too widely. */
export async function rotateCode(ctx: Ctx, input: unknown) {
  const data = parse(RotateCodeInput, input);
  requireMember(ctx, data.orgId, ['orgAdmin']);
  const org = await ctx.store.get<OrgDoc>(paths.org(data.orgId));
  if (!org) throw new CoreError('not-found', 'Organisation not found.');
  if (org.kind === 'family' && data.which === 'staff') throw new CoreError('invalid-argument', 'Families have only a student code.');
  const code = await issueCode(ctx, data.orgId, org.name, data.which);
  await audit(ctx, data.orgId, `code.rotate.${data.which}`, codePath(data.orgId, data.which));
  return { code };
}

/**
 * Teachers and students sign in with their organisation's code and their name.
 * Returns a sign-in token; nothing is given out unless the code, the name and
 * the payment all check out.
 */
export async function codeSignIn(ctx: Ctx, input: unknown) {
  const data = parse(CodeSignInInput, input);
  const wrong = new CoreError('not-found', 'That code and name do not match. Check them with your teacher or school.');
  const entry = await ctx.store.get<LoginCodeDoc>(indexPath(data.code));
  if (!entry) throw wrong;
  const roles = entry.kind === 'student' ? ['student'] : ['teacher', 'centreAdmin'];

  const typed = normalizeUsername(data.username);
  const members = (await ctx.store.list<MemberDoc>(`orgs/${entry.orgId}/members`)).filter(
    (m) => roles.includes(m.data.role) && m.data.status === 'active',
  );
  // Their username ("kofi") or, if it is unique, their full name ("Kofi Mensah").
  let match = members.filter((m) => m.data.username === typed);
  if (!match.length) match = members.filter((m) => normalizeUsername(m.data.displayName) === typed);
  if (match.length !== 1) throw wrong;
  const member = match[0]!;

  const org = await ctx.store.get<OrgDoc>(paths.org(entry.orgId));
  if (!org) throw wrong;
  if (!isPaid(org.billing, ctx.now))
    throw new CoreError(
      'failed-precondition',
      org.kind === 'family'
        ? `${org.name} has not paid for FuNPath yet. Ask your parent or guardian.`
        : `${org.name} has not activated FuNPath yet. Ask your school.`,
    );

  const claims = { orgId: entry.orgId, role: member.data.role, centreIds: member.data.centreIds };
  const token = await ctx.auth.customToken(member.id, claims);
  return { uid: member.id, token, role: member.data.role };
}
