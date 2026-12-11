// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { NextApiRequest } from 'next';

import { findUserForPrivilegedAuth } from '@/lib/server/data/privileged-users';

import { systemClock, verifyStepUpCookieValue } from './cookie';
import { StepUpCookieSecretError } from './secret';
import { getVerifiedPrivySession } from './session';
import type {
  PrivilegedRole,
  RequireRoleFailure,
  RequireRoleSuccess,
  StepUpFreshness,
} from './types';
import { STEP_UP_COOKIE, roleSatisfies } from './types';

export async function requirePrivilegedUser(
  req: NextApiRequest,
  roles: readonly PrivilegedRole[],
): Promise<RequireRoleSuccess | RequireRoleFailure> {
  const session = await getVerifiedPrivySession(req);
  if (session === null) {
    return { ok: false, status: 401, body: { error: 'unauthorized' } };
  }

  const user = await findUserForPrivilegedAuth(session.userId);

  if (user === null || user.isBlocked || !roleSatisfies(user.role, roles)) {
    return { ok: false, status: 403, body: { error: 'forbidden' } };
  }

  return {
    ok: true,
    user: { id: user.id, role: user.role, privyDid: user.privyDid },
    session,
  };
}

export async function requireRole(
  req: NextApiRequest,
  roles: readonly PrivilegedRole[],
  freshness: StepUpFreshness = 'standard',
): Promise<RequireRoleSuccess | RequireRoleFailure> {
  const access = await requirePrivilegedUser(req, roles);
  if (!access.ok) {
    return access;
  }

  const result = verifyStepUpCookieValue(
    req.cookies[STEP_UP_COOKIE],
    { privyDid: access.session.userId, sessionId: access.session.sessionId },
    freshness,
    systemClock,
  );

  if (!result.ok) {
    if (result.reason === 'secret') {
      throw new StepUpCookieSecretError();
    }
    return { ok: false, status: 403, body: { error: 'step_up_required' } };
  }

  return access;
}
