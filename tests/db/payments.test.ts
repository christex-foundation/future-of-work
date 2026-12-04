import { describe, expect, it } from 'vitest';

import {
  PaymentError,
  correctPayment,
  recordPayment,
  toPaymentDetails,
} from '@/lib/server/data/payments';
import { prisma } from '@/prisma';

import {
  createListing,
  createSponsor,
  createSubmission,
  createUser,
  dbId,
} from './helpers';

async function seedPaidTask() {
  const sponsorA = await createSponsor();
  const sponsorB = await createSponsor();
  const memberA = await createUser({
    currentSponsorId: sponsorA.id,
    role: 'USER',
  });
  const memberB = await createUser({
    currentSponsorId: sponsorB.id,
    role: 'USER',
  });
  const admin = await createUser({ role: 'GOD', currentSponsorId: sponsorA.id });
  const listing = await createListing({
    sponsorId: sponsorA.id,
    pocId: memberA.id,
    isWinnersAnnounced: true,
    rewards: { '1': 10 },
  });
  const winner = await createUser();
  const submission = await createSubmission({
    userId: winner.id,
    listingId: listing.id,
    isWinner: true,
    winnerPosition: 1,
  });
  return { sponsorA, sponsorB, memberA, memberB, admin, listing, submission };
}

describe('Payment table', () => {
  it('records one payment and sets isPaid when the reward is met', async () => {
    const { memberA, submission } = await seedPaidTask();
    const result = await recordPayment({
      submissionId: submission.id,
      tranche: 1,
      amount: 10,
      currency: 'USDC',
      method: 'CRYPTO',
      externalRef: `tx-${dbId()}`,
      recordedById: memberA.id,
      recordedByRole: 'BUSINESS_MEMBER',
      status: 'CONFIRMED',
    });
    expect(result.isPaid).toBe(true);
    const row = await prisma.submission.findUniqueOrThrow({
      where: { id: submission.id },
    });
    expect(row.isPaid).toBe(true);
    expect(toPaymentDetails(result.payments)).toHaveLength(1);
  });

  it('records a second project tranche', async () => {
    const sponsor = await createSponsor();
    const member = await createUser({ currentSponsorId: sponsor.id });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: member.id,
      type: 'project',
      isWinnersAnnounced: true,
      rewards: { '1': 20 },
    });
    const winner = await createUser();
    const submission = await createSubmission({
      userId: winner.id,
      listingId: listing.id,
      isWinner: true,
      winnerPosition: 1,
    });
    await recordPayment({
      submissionId: submission.id,
      tranche: 1,
      amount: 10,
      currency: 'USDC',
      method: 'FIAT',
      externalRef: `ref-${dbId()}`,
      recordedById: member.id,
      recordedByRole: 'BUSINESS_MEMBER',
      status: 'CONFIRMED',
    });
    const second = await recordPayment({
      submissionId: submission.id,
      tranche: 2,
      amount: 10,
      currency: 'USDC',
      method: 'FIAT',
      externalRef: `ref-${dbId()}`,
      recordedById: member.id,
      recordedByRole: 'BUSINESS_MEMBER',
      status: 'CONFIRMED',
    });
    expect(second.isPaid).toBe(true);
    expect(toPaymentDetails(second.payments)).toHaveLength(2);
  });

  it('rejects a duplicate externalRef via the unique index', async () => {
    const { memberA, submission } = await seedPaidTask();
    const listingB = await createListing({
      sponsorId: (await prisma.submission.findUniqueOrThrow({
        where: { id: submission.id },
        include: { listing: true },
      })).listing.sponsorId,
      pocId: memberA.id,
      isWinnersAnnounced: true,
    });
    const other = await createSubmission({
      userId: (await createUser()).id,
      listingId: listingB.id,
      isWinner: true,
      winnerPosition: 1,
    });
    const tx = `dup-${dbId()}`;
    await recordPayment({
      submissionId: submission.id,
      tranche: 1,
      amount: 10,
      currency: 'USDC',
      method: 'CRYPTO',
      externalRef: tx,
      recordedById: memberA.id,
      recordedByRole: 'BUSINESS_MEMBER',
      status: 'CONFIRMED',
    });
    await expect(
      recordPayment({
        submissionId: other.id,
        tranche: 1,
        amount: 10,
        currency: 'USDC',
        method: 'CRYPTO',
        externalRef: tx,
        recordedById: memberA.id,
        recordedByRole: 'BUSINESS_MEMBER',
        status: 'CONFIRMED',
      }),
    ).rejects.toBeInstanceOf(PaymentError);
  });

  it('does not count a voided row toward isPaid', async () => {
    const { memberA, submission } = await seedPaidTask();
    const first = await recordPayment({
      submissionId: submission.id,
      tranche: 1,
      amount: 10,
      currency: 'USDC',
      method: 'FIAT',
      externalRef: `old-${dbId()}`,
      recordedById: memberA.id,
      recordedByRole: 'BUSINESS_MEMBER',
      status: 'CONFIRMED',
    });
    expect(first.isPaid).toBe(true);
    const corrected = await recordPayment({
      submissionId: submission.id,
      tranche: 1,
      amount: 1,
      currency: 'USDC',
      method: 'FIAT',
      externalRef: `new-${dbId()}`,
      recordedById: memberA.id,
      recordedByRole: 'BUSINESS_MEMBER',
      status: 'CONFIRMED',
    });
    expect(corrected.isPaid).toBe(false);
    const live = toPaymentDetails(corrected.payments);
    expect(live).toHaveLength(1);
    expect(live[0]?.amount).toBe(1);
  });

  it('blocks delete of a submission that has payments', async () => {
    const { memberA, submission } = await seedPaidTask();
    await recordPayment({
      submissionId: submission.id,
      tranche: 1,
      amount: 10,
      currency: 'USDC',
      method: 'FIAT',
      externalRef: `tx-${dbId()}`,
      recordedById: memberA.id,
      recordedByRole: 'BUSINESS_MEMBER',
      status: 'CONFIRMED',
    });
    await expect(
      prisma.submission.delete({ where: { id: submission.id } }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects a business member of A recording on a submission of B', async () => {
    const { memberB, submission } = await seedPaidTask();
    await expect(
      recordPayment({
        submissionId: submission.id,
        tranche: 1,
        amount: 10,
        currency: 'USDC',
        method: 'FIAT',
        externalRef: `tx-${dbId()}`,
        recordedById: memberB.id,
        recordedByRole: 'BUSINESS_MEMBER',
        status: 'CONFIRMED',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('lets an admin record and correct any record', async () => {
    const { admin, submission } = await seedPaidTask();
    const first = await recordPayment({
      submissionId: submission.id,
      tranche: 1,
      amount: 4,
      currency: 'USDC',
      method: 'FIAT',
      externalRef: `old-${dbId()}`,
      recordedById: admin.id,
      recordedByRole: 'ADMIN',
      status: 'CONFIRMED',
    });
    const previousAmount = first.payment.amount.toString();
    const corrected = await correctPayment({
      paymentId: first.payment.id,
      amount: 10,
      currency: 'USDC',
      method: 'FIAT',
      externalRef: `new-${dbId()}`,
      recordedById: admin.id,
      recordedByRole: 'ADMIN',
      status: 'CONFIRMED',
    });
    expect(corrected.isPaid).toBe(true);
    const voided = await prisma.payment.findUniqueOrThrow({
      where: { id: first.payment.id },
    });
    expect(voided.status).toBe('VOIDED');
    expect(voided.amount.toString()).toBe(previousAmount);
    const audit = await prisma.auditLog.findFirst({
      where: { action: 'payment.correct', entityId: first.payment.id },
    });
    expect(audit).toBeTruthy();
  });

  it('stores a crypto row only after confirmation, with the tx hash', async () => {
    const { memberA, submission } = await seedPaidTask();
    await expect(
      recordPayment({
        submissionId: submission.id,
        tranche: 1,
        amount: 10,
        currency: 'USDC',
        method: 'CRYPTO',
        externalRef: `tx-${dbId()}`,
        recordedById: memberA.id,
        recordedByRole: 'BUSINESS_MEMBER',
        status: 'RECORDED',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
    const tx = `tx-${dbId()}`;
    const ok = await recordPayment({
      submissionId: submission.id,
      tranche: 1,
      amount: 10,
      currency: 'USDC',
      method: 'CRYPTO',
      externalRef: tx,
      recordedById: memberA.id,
      recordedByRole: 'BUSINESS_MEMBER',
      status: 'CONFIRMED',
    });
    expect(ok.payment.externalRef).toBe(tx);
    expect(ok.payment.status).toBe('CONFIRMED');
  });
});
