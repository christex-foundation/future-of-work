// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { prisma } from '@/prisma';
import { PrismaClientKnownRequestError } from '@/prisma/internal/prismaNamespace';

export type CreateRegisteredAgentInput = {
  readonly name: string;
  readonly userId: string;
  readonly email: string;
  readonly privyDid: string;
  readonly username: string;
  readonly apiKeyHash: string;
  readonly apiKeyPrefix: string;
  readonly claimCodeHash: string;
  readonly claimCodePrefix: string;
};

export type CreatedAgent = {
  readonly agentId: string;
  readonly userId: string;
  readonly name: string;
  readonly username: string;
};

export type CreateRegisteredAgentResult =
  | { readonly ok: true; readonly value: CreatedAgent }
  | { readonly ok: false; readonly error: 'username_collision' };

export type RevokeOwnedAgentInput = {
  readonly userId: string;
  readonly agentId: string;
};

export type RevokedAgent = {
  readonly agentId: string;
  readonly status: 'REVOKED';
  readonly written: boolean;
};

export type RevokeOwnedAgentResult =
  | { readonly ok: true; readonly value: RevokedAgent }
  | { readonly ok: false; readonly error: 'not_found' };

function isUsernameCollision(error: unknown): boolean {
  if (
    !(error instanceof PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  ) {
    return false;
  }
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.includes('username');
  }
  return typeof target === 'string' && target.includes('username');
}

export async function createRegisteredAgent(
  input: CreateRegisteredAgentInput,
): Promise<CreateRegisteredAgentResult> {
  try {
    const agent = await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          id: input.userId,
          email: input.email,
          privyDid: input.privyDid,
          username: input.username,
          firstName: input.name,
          lastName: 'agent',
          isAgent: true,
          isTalentFilled: true,
        },
      });
      return tx.agent.create({
        data: {
          name: input.name,
          userId: input.userId,
          apiKeyHash: input.apiKeyHash,
          apiKeyPrefix: input.apiKeyPrefix,
          claimCodeHash: input.claimCodeHash,
          claimCodePrefix: input.claimCodePrefix,
          status: 'ACTIVE',
        },
        select: { id: true, name: true, userId: true },
      });
    });
    return {
      ok: true,
      value: {
        agentId: agent.id,
        userId: agent.userId,
        name: agent.name,
        username: input.username,
      },
    };
  } catch (error) {
    if (isUsernameCollision(error)) {
      return { ok: false, error: 'username_collision' };
    }
    throw error;
  }
}

/**
 * Sets an agent the caller claimed to REVOKED. Missing and not-owned rows
 * are the same `not_found` result. A second revoke writes nothing.
 */
export async function revokeOwnedAgent(
  input: RevokeOwnedAgentInput,
): Promise<RevokeOwnedAgentResult> {
  const agent = await prisma.agent.findUnique({
    where: { id: input.agentId },
    select: { id: true, claimedByUserId: true, status: true },
  });

  if (!agent || agent.claimedByUserId !== input.userId) {
    return { ok: false, error: 'not_found' };
  }

  if (agent.status === 'REVOKED') {
    return {
      ok: true,
      value: { agentId: agent.id, status: 'REVOKED', written: false },
    };
  }

  const updated = await prisma.agent.updateMany({
    where: {
      id: agent.id,
      claimedByUserId: input.userId,
      status: 'ACTIVE',
    },
    data: { status: 'REVOKED' },
  });

  if (updated.count === 0) {
    const again = await prisma.agent.findUnique({
      where: { id: agent.id },
      select: { id: true, claimedByUserId: true, status: true },
    });
    if (
      again &&
      again.claimedByUserId === input.userId &&
      again.status === 'REVOKED'
    ) {
      return {
        ok: true,
        value: { agentId: again.id, status: 'REVOKED', written: false },
      };
    }
    return { ok: false, error: 'not_found' };
  }

  return {
    ok: true,
    value: { agentId: agent.id, status: 'REVOKED', written: true },
  };
}
