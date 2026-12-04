import { prisma } from '@/prisma';
import {
  Prisma,
  type Payment,
  type PaymentMethod,
  type PaymentRecorderRole,
  type PaymentStatus,
} from '@/prisma/client';

export type PaymentDetailsItem = {
  readonly txId: string;
  readonly amount: number;
  readonly tranche: number;
};

export type RecordPaymentInput = {
  readonly submissionId: string;
  readonly tranche: number;
  readonly amount: number;
  readonly currency: string;
  readonly method: PaymentMethod;
  readonly externalRef: string | null;
  readonly recordedById: string;
  readonly recordedByRole: PaymentRecorderRole;
  readonly status: Exclude<PaymentStatus, 'VOIDED'>;
};

export class PaymentError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'PaymentError';
    this.statusCode = statusCode;
  }
}

/**
 * Maps live Payment rows to the dashboard's historical paymentDetails array.
 */
export function toPaymentDetails(
  payments: ReadonlyArray<{
    readonly externalRef: string | null;
    readonly amount: { toString(): string } | number | string;
    readonly tranche: number;
    readonly status: PaymentStatus | string;
  }>,
): PaymentDetailsItem[] {
  return payments
    .filter((row) => row.status !== 'VOIDED')
    .map((row) => ({
      txId: row.externalRef ?? '',
      amount: Number(row.amount),
      tranche: row.tranche,
    }));
}

function winnerReward(
  rewards: unknown,
  winnerPosition: number | null,
): number | null {
  if (winnerPosition === null || rewards === null || typeof rewards !== 'object') {
    return null;
  }
  const value = (rewards as Record<string, unknown>)[String(winnerPosition)];
  return typeof value === 'number' ? value : null;
}

async function assertRecorder(
  recordedById: string,
  recordedByRole: PaymentRecorderRole,
  sponsorId: string,
): Promise<void> {
  if (recordedByRole === 'ADMIN') {
    return;
  }
  const recorder = await prisma.user.findUnique({
    where: { id: recordedById },
    select: { currentSponsorId: true, role: true },
  });
  if (!recorder) {
    throw new PaymentError(403, 'Recorder not found');
  }
  if (recorder.currentSponsorId !== sponsorId) {
    throw new PaymentError(
      403,
      'A business member can record a payment only for their own business',
    );
  }
}

/**
 * Inserts a Payment row and syncs Submission.isPaid in one transaction.
 * A live row for the same tranche is voided and audit-logged (correction).
 */
export async function recordPayment(
  input: RecordPaymentInput,
): Promise<{
  readonly payment: Payment;
  readonly isPaid: boolean;
  readonly payments: Payment[];
}> {
  if (input.method === 'CRYPTO' && input.status !== 'CONFIRMED') {
    throw new PaymentError(
      400,
      'A crypto payment is stored only after on-chain confirmation',
    );
  }
  if (input.method === 'CRYPTO' && !input.externalRef) {
    throw new PaymentError(400, 'A crypto payment needs a transaction hash');
  }

  const submission = await prisma.submission.findUnique({
    where: { id: input.submissionId },
    include: { listing: true, payments: true },
  });
  if (!submission) {
    throw new PaymentError(404, 'Submission not found');
  }

  await assertRecorder(
    input.recordedById,
    input.recordedByRole,
    submission.listing.sponsorId,
  );

  const reward = winnerReward(
    submission.listing.rewards,
    submission.winnerPosition,
  );
  if (reward === null) {
    throw new PaymentError(400, 'Winner position has no reward');
  }

  try {
    return await prisma.$transaction(async (tx) => {
    const live = await tx.payment.findFirst({
      where: {
        submissionId: input.submissionId,
        tranche: input.tranche,
        status: { not: 'VOIDED' },
      },
    });

    if (live) {
      await tx.payment.update({
        where: { id: live.id },
        data: { status: 'VOIDED' },
      });
      await tx.auditLog.create({
        data: {
          actorId: input.recordedById,
          action: 'payment.correct',
          entity: 'Payment',
          entityId: live.id,
          meta: {
            submissionId: input.submissionId,
            tranche: input.tranche,
            previousAmount: live.amount.toString(),
            previousCurrency: live.currency,
            previousMethod: live.method,
            previousExternalRef: live.externalRef,
            previousStatus: live.status,
          },
        },
      });
    }

    const payment = await tx.payment.create({
      data: {
        submissionId: input.submissionId,
        tranche: input.tranche,
        amount: input.amount,
        currency: input.currency,
        method: input.method,
        externalRef: input.externalRef,
        recordedById: input.recordedById,
        recordedByRole: input.recordedByRole,
        status: input.status,
      },
    });

    const payments = await tx.payment.findMany({
      where: { submissionId: input.submissionId },
      orderBy: [{ tranche: 'asc' }, { recordedAt: 'asc' }],
    });
    const total = payments
      .filter((row) => row.status !== 'VOIDED')
      .reduce((sum, row) => sum + Number(row.amount), 0);
    const isPaid = total >= reward;

    await tx.submission.update({
      where: { id: input.submissionId },
      data: { isPaid },
    });

    return { payment, isPaid, payments };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new PaymentError(400, 'Transaction reference already used');
    }
    throw error;
  }
}

/**
 * Voids a payment and inserts a correcting row. Original values stay on the voided row.
 */
export async function correctPayment(input: {
  readonly paymentId: string;
  readonly recordedById: string;
  readonly recordedByRole: PaymentRecorderRole;
  readonly amount: number;
  readonly currency: string;
  readonly method: PaymentMethod;
  readonly externalRef: string | null;
  readonly status: Exclude<PaymentStatus, 'VOIDED'>;
}): Promise<{
  readonly payment: Payment;
  readonly isPaid: boolean;
  readonly payments: Payment[];
}> {
  const original = await prisma.payment.findUnique({
    where: { id: input.paymentId },
  });
  if (!original) {
    throw new PaymentError(404, 'Payment not found');
  }
  if (original.status === 'VOIDED') {
    throw new PaymentError(400, 'Payment is already voided');
  }
  return recordPayment({
    submissionId: original.submissionId,
    tranche: original.tranche,
    amount: input.amount,
    currency: input.currency,
    method: input.method,
    externalRef: input.externalRef,
    recordedById: input.recordedById,
    recordedByRole: input.recordedByRole,
    status: input.status,
  });
}
