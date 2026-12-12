import type { NextApiRequest, NextApiResponse } from 'next';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/features/auth/utils/withSponsorAuth', () => ({
  withSponsorAuth: (handler: Function) => handler,
}));

vi.mock('@/features/auth/utils/withAuth', () => ({
  withAuth: (handler: Function) => handler,
}));

import { prisma } from '@/prisma';
import deleteComment from '@/pages/api/comment/[id]/delete';
import removeMember from '@/pages/api/sponsor-dashboard/members/remove';

import {
  createListing,
  createSponsor,
  createSubmission,
  createUser,
  dbId,
  pagesResponse,
} from './helpers';

describe('delete paths under real foreign keys', () => {
  const deletesCommentAndReplies = async (): Promise<void> => {
    const sponsor = await createSponsor();
    const author = await createUser({ currentSponsorId: sponsor.id });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: author.id,
    });
    const parent = await prisma.comment.create({
      data: {
        authorId: author.id,
        refType: 'BOUNTY',
        refId: listing.id,
        message: 'parent',
      },
    });
    const reply = await prisma.comment.create({
      data: {
        authorId: author.id,
        refType: 'BOUNTY',
        refId: listing.id,
        replyToId: parent.id,
        message: 'reply',
      },
    });
    const response = pagesResponse();
    await deleteComment(
      {
        method: 'DELETE',
        userId: author.id,
        query: { id: parent.id },
        headers: {},
        cookies: {},
      } as unknown as NextApiRequest,
      response as unknown as NextApiResponse,
    );
    expect(response.statusCode || 200).toBe(200);
    expect(
      await prisma.comment.findUnique({ where: { id: parent.id } }),
    ).toBeNull();
    expect(
      await prisma.comment.findUnique({ where: { id: reply.id } }),
    ).toBeNull();
  };

  it('[AC:I112-2] deletes a comment and its replies', deletesCommentAndReplies);
  it('[AC:I145-3] deletes a comment and its replies', deletesCommentAndReplies);

  const deletesPowLeavesComments = async (): Promise<void> => {
    const user = await createUser();
    const pow = await prisma.poW.create({
      data: {
        userId: user.id,
        title: 'Sample',
        description: 'Work',
        skills: ['Design'],
        subSkills: ['Graphic Design'],
        link: 'https://example.invalid/pow',
      },
    });
    const comment = await prisma.comment.create({
      data: {
        authorId: user.id,
        refType: 'POW',
        refId: pow.id,
        message: 'nice',
      },
    });
    await prisma.poW.delete({ where: { id: pow.id } });
    const leftover = await prisma.comment.findUnique({
      where: { id: comment.id },
    });
    expect(leftover).toBeTruthy();
    expect(leftover?.refId).toBe(pow.id);
  };

  it(
    '[AC:I112-2] deletes proof of work and leaves comments on that refId',
    deletesPowLeavesComments,
  );
  it(
    '[AC:I145-3] deletes proof of work and leaves comments on that refId',
    deletesPowLeavesComments,
  );

  const deletesScoutsInvitesEmailSettings = async (): Promise<void> => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const talent = await createUser();
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
    });
    const scout = await prisma.scouts.create({
      data: {
        userId: talent.id,
        listingId: listing.id,
        dollarsEarned: 0,
        score: 1,
        invited: false,
        skills: [],
      },
    });
    await prisma.scouts.delete({ where: { id: scout.id } });
    expect(
      await prisma.scouts.findUnique({ where: { id: scout.id } }),
    ).toBeNull();

    const invite = await prisma.userInvites.create({
      data: {
        email: `invite-${dbId()}@example.com`,
        senderId: poc.id,
        sponsorId: sponsor.id,
        memberType: 'MEMBER',
        token: `token-${dbId()}`,
        expires: new Date(Date.now() + 86_400_000),
      },
    });
    await prisma.userInvites.delete({ where: { id: invite.id } });
    expect(
      await prisma.userInvites.findUnique({ where: { id: invite.id } }),
    ).toBeNull();

    await prisma.emailSettings.create({
      data: { userId: talent.id, category: 'scoutInvite' },
    });
    await prisma.emailSettings.deleteMany({ where: { userId: talent.id } });
    expect(
      await prisma.emailSettings.count({ where: { userId: talent.id } }),
    ).toBe(0);
  };

  it(
    '[AC:I112-2] deletes scouts, user invites and email settings',
    deletesScoutsInvitesEmailSettings,
  );
  it(
    '[AC:I145-3] deletes scouts, user invites and email settings',
    deletesScoutsInvitesEmailSettings,
  );

  const removesBusinessMember = async (): Promise<void> => {
    const sponsor = await createSponsor();
    const admin = await createUser({
      currentSponsorId: sponsor.id,
      role: 'GOD',
    });
    const member = await createUser({ currentSponsorId: sponsor.id });
    await prisma.userSponsors.create({
      data: { userId: admin.id, sponsorId: sponsor.id, role: 'ADMIN' },
    });
    await prisma.userSponsors.create({
      data: { userId: member.id, sponsorId: sponsor.id, role: 'MEMBER' },
    });
    const response = pagesResponse();
    await removeMember(
      {
        method: 'POST',
        userId: admin.id,
        userSponsorId: sponsor.id,
        role: 'GOD',
        body: { id: member.id },
        query: {},
        headers: {},
        cookies: {},
      } as unknown as NextApiRequest,
      response as unknown as NextApiResponse,
    );
    expect(response.statusCode || 200).toBe(200);
    expect(
      await prisma.userSponsors.findUnique({
        where: {
          userId_sponsorId: { userId: member.id, sponsorId: sponsor.id },
        },
      }),
    ).toBeNull();
  };

  it('[AC:I112-2] removes a business member', removesBusinessMember);
  it('[AC:I145-3] removes a business member', removesBusinessMember);

  const restrictsDeletesWhenChildrenExist = async (): Promise<void> => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
    });
    const talent = await createUser();
    const submission = await createSubmission({
      userId: talent.id,
      listingId: listing.id,
    });
    await prisma.creditLedger.create({
      data: {
        userId: talent.id,
        submissionId: submission.id,
        type: 'SUBMISSION',
        change: -1,
        effectiveMonth: new Date('2026-01-01T00:00:00.000Z'),
      },
    });
    await expect(
      prisma.submission.delete({ where: { id: submission.id } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      prisma.bounties.delete({ where: { id: listing.id } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      prisma.sponsors.delete({ where: { id: sponsor.id } }),
    ).rejects.toMatchObject({ code: 'P2003' });
  };

  it(
    '[AC:I112-2] restricts listing, business and submission deletes when children exist',
    restrictsDeletesWhenChildrenExist,
  );
  it(
    '[AC:I145-3] restricts listing, business and submission deletes when children exist',
    restrictsDeletesWhenChildrenExist,
  );

  const deletesListingWithCascadeChildren = async (): Promise<void> => {
    const sponsor = await createSponsor();
    const poc = await createUser({ currentSponsorId: sponsor.id });
    const listing = await createListing({
      sponsorId: sponsor.id,
      pocId: poc.id,
    });
    await prisma.subscribeBounty.create({
      data: { userId: poc.id, bountyId: listing.id },
    });
    await prisma.bounties.delete({ where: { id: listing.id } });
    expect(
      await prisma.bounties.findUnique({ where: { id: listing.id } }),
    ).toBeNull();
    expect(
      await prisma.subscribeBounty.count({ where: { bountyId: listing.id } }),
    ).toBe(0);
  };

  it(
    '[AC:I112-2] deletes a listing that only has cascade children',
    deletesListingWithCascadeChildren,
  );
  it(
    '[AC:I145-3] deletes a listing that only has cascade children',
    deletesListingWithCascadeChildren,
  );
});
