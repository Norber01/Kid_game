import { createMember, signupOrg } from './accounts';
import { codeSignIn, rotateCode } from './codes';
import { claimPlatformAdmin, confirmPayment, grantAccess, requirePaidOrg, startCheckout } from './billing';
import { refreshRollup } from './analytics';
import { advanceRound, auditVentures, createBizChallenge, submitDecision } from './business';
import { archiveClass, assignTeacher, createAssignment, createClass, enrolLearner, joinClass, postAnnouncement } from './classes';
import { completeLesson, saveQuiz, startGame, startQuiz, submitGame, submitQuiz } from './learning';
import { setPet, setTeamGoal, submitDaily } from './fun';
import { hideItem, react, removeProjectPhoto, reportItem, reviewProject, saveProject, submitProject } from './studio';
import type { Ctx } from './store';

export * from './store';
export * from './types';
export * from './memory';
export { testGateway } from './payments';
export { buildRollup } from './analytics';
export { pseudonymFor, dayKey } from './guards';
export { REACTIONS } from './studio';
export { emptyProgress } from './accounts';
export { applyVerifiedPayment, requirePaidOrg, PLATFORM_ORG } from './billing';

type Handler = (ctx: Ctx, input: unknown) => Promise<unknown>;

/** Nothing works for an organisation's people until it has paid. */
const paid =
  <H extends Handler>(h: H) =>
  async (ctx: Ctx, input: unknown): Promise<Awaited<ReturnType<H>>> => {
    await requirePaidOrg(ctx);
    return (await h(ctx, input)) as Awaited<ReturnType<H>>;
  };

/**
 * Every trusted action, by callable name. Cloud Functions export one callable
 * per entry; the demo backend calls the same handlers in the browser.
 * Only signing up and paying work before an organisation has paid.
 */
export const handlers = {
  // open to unpaid organisations
  signupOrg,
  startCheckout,
  confirmPayment,
  grantAccess,
  claimPlatformAdmin,
  codeSignIn,
  rotateCode,
  // paid organisations only
  createMember: paid(createMember),
  createClass: paid(createClass),
  joinClass: paid(joinClass),
  enrolLearner: paid(enrolLearner),
  assignTeacher: paid(assignTeacher),
  postAnnouncement: paid(postAnnouncement),
  createAssignment: paid(createAssignment),
  archiveClass: paid(archiveClass),
  completeLesson: paid(completeLesson),
  startQuiz: paid(startQuiz),
  submitQuiz: paid(submitQuiz),
  saveQuiz: paid(saveQuiz),
  startGame: paid(startGame),
  submitGame: paid(submitGame),
  createBizChallenge: paid(createBizChallenge),
  submitDecision: paid(submitDecision),
  advanceRound: paid(advanceRound),
  auditVentures: paid(auditVentures),
  saveProject: paid(saveProject),
  submitProject: paid(submitProject),
  reviewProject: paid(reviewProject),
  removeProjectPhoto: paid(removeProjectPhoto),
  react: paid(react),
  reportItem: paid(reportItem),
  hideItem: paid(hideItem),
  refreshRollup: paid(refreshRollup),
  setPet: paid(setPet),
  submitDaily: paid(submitDaily),
  setTeamGoal: paid(setTeamGoal),
} satisfies Record<string, Handler>;

export type Handlers = typeof handlers;
export type HandlerName = keyof Handlers;
export type HandlerResult<N extends HandlerName> = Awaited<ReturnType<Handlers[N]>>;
