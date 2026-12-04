import { describe, expect, it } from 'vitest';

import {
  listingIdsWithParentSkills,
  listingIdsWithSubskills,
  submissionIdsWithPaymentTx,
  userIdsWithParentSkills,
} from '@/lib/server/data/json-filters';
import { prisma } from '@/prisma';

import {
  createListing,
  createSponsor,
  createSubmission,
  createUser,
  dbId,
} from './helpers';

describe('jsonb skill and payment filters', () => {
  it('matches a listing by parent skill and subskill', async () => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      skills: [{ skills: 'Frontend', subskills: ['React'] }],
    });
    const other = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      skills: [{ skills: 'Design', subskills: ['Graphic Design'] }],
    });

    const parentIds = await listingIdsWithParentSkills(['Frontend']);
    const subIds = await listingIdsWithSubskills(['React']);

    expect(parentIds).toContain(listing.id);
    expect(parentIds).not.toContain(other.id);
    expect(subIds).toContain(listing.id);
    expect(subIds).not.toContain(other.id);
  });

  it('does not match a parent skill with different case (same as MySQL JSON_CONTAINS)', async () => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      skills: [{ skills: 'Frontend', subskills: ['React'] }],
    });

    const ids = await listingIdsWithParentSkills(['frontend']);
    expect(ids).not.toContain(listing.id);
  });

  it('matches a user by parent skill for boost estimates', async () => {
    const user = await createUser({
      skills: [{ skills: 'Design', subskills: ['Graphic Design'] }],
    });
    const ids = await userIdsWithParentSkills(['Design']);
    expect(ids).toContain(user.id);
  });

  it('finds a payment tx id and keeps duplicates visible', async () => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      isWinnersAnnounced: true,
    });
    const winner = await createUser();
    const txId = `dup-tx-${dbId()}`;
    const first = await createSubmission({
      userId: winner.id,
      listingId: listing.id,
      isWinner: true,
      winnerPosition: 1,
    });
    await prisma.payment.create({
      data: {
        submissionId: first.id,
        tranche: 1,
        amount: 10,
        currency: 'USDC',
        method: 'CRYPTO',
        externalRef: txId,
        recordedById: poc.id,
        recordedByRole: 'BUSINESS_MEMBER',
        status: 'CONFIRMED',
      },
    });

    const ids = await submissionIdsWithPaymentTx([txId]);
    expect(ids).toEqual([first.id]);
  });
});

describe('query-builder skill ids', () => {
  it('returns listings for the Design category via listingIdsWithParentSkills', async () => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
      skills: [{ skills: 'Design', subskills: ['Graphic Design'] }],
    });
    const ids = await listingIdsWithParentSkills(['Design']);
    expect(ids).toContain(listing.id);
    await expect(
      prisma.bounties.findMany({ where: { id: { in: ids } } }),
    ).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: listing.id })]),
    );
  });
});
