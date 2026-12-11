// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
export {
  buildStepUpClearCookieHeader,
  issueStepUpCookie,
  stepUpCookieIsSecure,
  systemClock,
} from './cookie';
export { loadPrivilegedPage } from './load-privileged-page';
export { initEmailStepUp, verifyEmailStepUp } from './privy-mfa';
export {
  consumeStepUpInitLimit,
  consumeStepUpVerifyLimit,
} from './rate-limit';
export { requirePrivilegedUser, requireRole } from './require-role';
export { getStepUpCookieSecret } from './secret';
export { AUTH_MODULE, type AuthModuleId } from './types';
export type {
  PrivilegedPageState,
  PrivilegedRole,
  RequireRoleFailure,
  RequireRoleSuccess,
  StepUpFreshness,
} from './types';
