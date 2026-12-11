// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { prisma } from '@/prisma';

export type PrivilegedAuthUserRow = {
  readonly id: string;
  readonly role: string;
  readonly privyDid: string;
  readonly isBlocked: boolean;
};

export async function findUserForPrivilegedAuth(
  privyDid: string,
): Promise<PrivilegedAuthUserRow | null> {
  return prisma.user.findUnique({
    where: { privyDid },
    select: { id: true, role: true, privyDid: true, isBlocked: true },
  });
}
