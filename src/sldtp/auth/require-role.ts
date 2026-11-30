import { type NextApiRequest } from 'next';

import { prisma } from '@/prisma';

import { verifyStepUpCookieValue, systemClock } from './cookie';
import { StepUpCookieSecretError } from './secret';
import { getVerifiedPrivySession } from './session';
import {
  STEP_UP_COOKIE,
  roleSatisfies,
  type PrivilegedRole,
  type RequireRoleFailure,
  type RequireRoleSuccess,
  type StepUpFreshness,
} from './types';

export async function requirePrivilegedUser(
  req: NextApiRequest,
  roles: readonly PrivilegedRole[],
): Promise<RequireRoleSuccess | RequireRoleFailure> {
  const session = await getVerifiedPrivySession(req);
  if (session === null) {
    return { ok: false, status: 401, body: { error: 'unauthorized' } };
  }

  const user = await prisma.user.findUnique({
    where: { privyDid: session.userId },
    select: { id: true, role: true, isBlocked: true, privyDid: true },
  });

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
