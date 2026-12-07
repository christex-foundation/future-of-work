import { headers } from 'next/headers';
import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { createReport } from '@/lib/server/data/reports';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { CreditEventType } from '@/prisma/enums';
import { safeStringify } from '@/utils/safeStringify';
import { getURL } from '@/utils/validUrl';

import { getUserSession } from '@/features/auth/utils/getUserSession';
import { addCreditDispute } from '@/features/credits/utils/allocateCredits';

const spamDisputeSchema = z.object({
  description: z.string().min(10),
  listingType: z.string().min(1),
  submissionId: z.string().min(1),
});

// nosemgrep: christex.scs.rule1.deny-by-default -- session via getUserSession/validateSession; requireAuth later
export async function POST(request: NextRequest) {
  try {
    const headersList = await headers();
    const sessionResponse = await getUserSession(headersList);

    if (sessionResponse.status !== 200 || !sessionResponse.data) {
      return NextResponse.json(
        { error: sessionResponse.error },
        { status: sessionResponse.status },
      );
    }

    const { userId } = sessionResponse.data;

    if (!userId) {
      return NextResponse.json({ error: 'Missing userId' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, id: true },
    });

    if (!user) {
      logger.warn('Invalid token - No email found');
      return NextResponse.json({ error: 'Invalid token' }, { status: 400 });
    }

    const body = await request.json();
    logger.debug(`Request body: ${safeStringify(body)}`);

    const { description, submissionId, listingType } =
      spamDisputeSchema.parse(body);

    const existingDispute = await prisma.creditLedger.findFirst({
      where: {
        submissionId,
        userId,
        type: CreditEventType.SPAM_DISPUTE,
      },
    });

    if (existingDispute) {
      logger.warn(`Duplicate dispute attempt for submission ${submissionId}`);
      return NextResponse.json(
        {
          error: 'A dispute has already been submitted for this submission',
        },
        { status: 400 },
      );
    }

    const spamEntry = await prisma.creditLedger.findFirst({
      where: {
        submissionId,
        userId,
        type: CreditEventType.SPAM_PENALTY,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!spamEntry) {
      logger.warn(`No spam penalty found for submission ${submissionId}`);
      return NextResponse.json(
        {
          error: 'No spam penalty found for this submission',
        },
        { status: 400 },
      );
    }

    const daysSinceSpamEntry = Math.floor(
      (Date.now() - spamEntry.createdAt.getTime()) / (1000 * 60 * 60 * 24),
    );

    if (daysSinceSpamEntry > 7) {
      logger.warn(`Dispute deadline passed for submission ${submissionId}`);
      return NextResponse.json(
        {
          error:
            'The deadline for disputing this spam penalty has passed (7 days)',
        },
        { status: 400 },
      );
    }

    const listing = await prisma.submission.findFirst({
      where: { id: submissionId, userId },
      select: { listing: { select: { title: true, slug: true } } },
    });
    const listingTitle = listing?.listing?.title;
    const listingUrl = `${getURL()}earn/listing/${listing?.listing?.slug}`;

    const payload = {
      listingTitle,
      listingUrl,
      description,
      userEmail: user.email,
      submissionId,
      listingType,
    };

    logger.info('Storing spam dispute', payload);

    try {
      await createReport({
        kind: 'SPAM_DISPUTE',
        reporterEmail: user.email,
        userId: user.id,
        listingTitle: listingTitle ?? null,
        listingUrl,
        listingType,
        submissionId,
        reason: null,
        details: description,
      });
    } catch (insertError) {
      logger.error(
        'Failed to store spam dispute report',
        safeStringify(insertError),
      );
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 },
      );
    }

    await addCreditDispute(
      user?.id,
      CreditEventType.SPAM_DISPUTE,
      submissionId,
    );

    return NextResponse.json({
      success: true,
      message: 'Spam dispute submitted successfully',
    });
  } catch (error) {
    logger.error('Error in spam dispute API:', safeStringify(error));

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid payload', details: error.errors },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}
