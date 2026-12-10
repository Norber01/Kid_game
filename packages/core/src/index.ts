import { createMember, signupOrg } from './accounts';
import { refreshRollup } from './analytics';
import { advanceRound, auditVentures, createBizChallenge, submitDecision } from './business';
import { archiveClass, assignTeacher, createAssignment, createClass, enrolLearner, joinClass, postAnnouncement } from './classes';
import { completeLesson, saveQuiz, startGame, startQuiz, submitGame, submitQuiz } from './learning';
import { hideItem, react, reportItem, reviewProject, saveProject, submitProject } from './studio';
import type { Ctx } from './store';

export * from './store';
export * from './types';
export * from './memory';
export { buildRollup } from './analytics';
export { pseudonymFor, dayKey } from './guards';
export { REACTIONS } from './studio';
export { emptyProgress } from './accounts';

/**
 * Every trusted action, by callable name. Cloud Functions export one callable
 * per entry; the demo backend calls the same handlers in the browser.
 */
export const handlers = {
  signupOrg,
  createMember,
  createClass,
  joinClass,
  enrolLearner,
  assignTeacher,
  postAnnouncement,
  createAssignment,
  archiveClass,
  completeLesson,
  startQuiz,
  submitQuiz,
  saveQuiz,
  startGame,
  submitGame,
  createBizChallenge,
  submitDecision,
  advanceRound,
  auditVentures,
  saveProject,
  submitProject,
  reviewProject,
  react,
  reportItem,
  hideItem,
  refreshRollup,
} satisfies Record<string, (ctx: Ctx, input: unknown) => Promise<unknown>>;

export type Handlers = typeof handlers;
export type HandlerName = keyof Handlers;
export type HandlerResult<N extends HandlerName> = Awaited<ReturnType<Handlers[N]>>;
