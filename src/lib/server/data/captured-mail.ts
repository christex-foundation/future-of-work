// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { CAPTURED_MAIL_STATUS } from '@/lib/mail-capture';
import { prisma } from '@/prisma';

export type CapturedMailWrite = {
  readonly to: string;
  readonly subject: string;
  readonly body: string;
  readonly template: string;
};

export type CapturedMailRow = {
  readonly id: string;
  readonly email: string;
  readonly subject: string;
  readonly body: string | null;
  readonly template: string | null;
  readonly createdAt: Date;
};

const READ_LIMIT = 20;

export async function insertCapturedMail(
  input: CapturedMailWrite,
): Promise<void> {
  await prisma.resendLogs.create({
    data: {
      email: input.to,
      subject: input.subject,
      body: input.body,
      template: input.template,
      status: CAPTURED_MAIL_STATUS,
    },
  });
}

export async function listCapturedMailByTo(
  to: string,
): Promise<readonly CapturedMailRow[]> {
  return prisma.resendLogs.findMany({
    where: {
      email: to,
      status: CAPTURED_MAIL_STATUS,
    },
    orderBy: { createdAt: 'desc' },
    take: READ_LIMIT,
    select: {
      id: true,
      email: true,
      subject: true,
      body: true,
      template: true,
      createdAt: true,
    },
  });
}
