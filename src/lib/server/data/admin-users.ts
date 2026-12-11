// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { prisma } from '@/prisma';

export const ADMIN_USERS_PAGE_SIZE = 50;

export type AdminUserListRow = {
  readonly id: string;
  readonly username: string | null;
  readonly role: string;
  readonly createdAt: Date;
};

export async function listUsersForAdmin(): Promise<
  readonly AdminUserListRow[]
> {
  return prisma.user.findMany({
    select: {
      id: true,
      username: true,
      role: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: ADMIN_USERS_PAGE_SIZE,
  });
}
