import { headers } from 'next/headers';
import { NextResponse } from 'next/server';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { dayjs } from '@/utils/dayjs';
import { lower } from '@/utils/normalize';
import { safeStringify } from '@/utils/safeStringify';

import { validateSession } from '@/features/auth/utils/getSponsorSession';

export async function GET /* nosemgrep: christex.scs.rule1.deny-by-default -- validateSession gates this route */(
  _: Request,
  props: { params: Promise<{ slug: string }> },
) {
  const sessionResult = await validateSession(await headers());
  if ('error' in sessionResult) {
    return sessionResult.error;
  }

  const { slug } = await props.params;

  logger.debug(`Request for bounty template with slug: ${slug}`);

  try {
    logger.debug(`Fetching bounty template with slug: ${slug}`);
    const result = await prisma.bountiesTemplates.findFirst({
      where: {
        slug: lower(slug),
        isActive: true,
      },
      include: {
        poc: true,
        sponsor: true,
      },
    });

    if (!result) {
      logger.warn(`No bounty template found with slug: ${slug}`);
      return NextResponse.json(
        {
          message: `No bounty template found with slug=${slug}.`,
        },
        { status: 404 },
      );
    }

    result.deadline = dayjs(new Date()).add(6, 'days').toDate();

    logger.info(`Successfully fetched bounty template for slug: ${slug}`);
    return NextResponse.json(result, { status: 200 });
  } catch (error: any) {
    logger.error(
      `Error occurred while fetching bounty template with slug=${slug}: ${safeStringify(error)}`,
    );
    return NextResponse.json(internalErrorBody(error), { status: 500 });
  }
}
