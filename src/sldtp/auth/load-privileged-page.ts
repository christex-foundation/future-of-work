// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { GetServerSidePropsContext } from 'next';

import { findUserForPrivilegedAuth } from '@/lib/server/data/privileged-users';

import { systemClock, verifyStepUpCookieValue } from './cookie';
import { StepUpCookieSecretError } from './secret';
import { getVerifiedPrivySession } from './session';
import type {
  PrivilegedPageState,
  PrivilegedRole,
  StepUpFreshness,
} from './types';
import { STEP_UP_COOKIE, roleSatisfies } from './types';

export async function loadPrivilegedPage(
  context: GetServerSidePropsContext,
  roles: readonly PrivilegedRole[],
  freshness: StepUpFreshness = 'standard',
): Promise<PrivilegedPageState> {
  const session = await getVerifiedPrivySession(context.req);
  if (session === null) {
    return { kind: 'unauthenticated' };
  }

  const user = await findUserForPrivilegedAuth(session.userId);

  if (user === null || user.isBlocked || !roleSatisfies(user.role, roles)) {
    return { kind: 'forbidden' };
  }

  const result = verifyStepUpCookieValue(
    context.req.cookies[STEP_UP_COOKIE],
    { privyDid: session.userId, sessionId: session.sessionId },
    freshness,
    systemClock,
  );

  if (!result.ok) {
    if (result.reason === 'secret') {
      throw new StepUpCookieSecretError();
    }
    return { kind: 'step_up_required' };
  }

  return {
    kind: 'ok',
    user: { id: user.id, role: user.role, privyDid: user.privyDid },
  };
}
