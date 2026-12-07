import { headers } from 'next/headers';
import { NextResponse } from 'next/server';

import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
// nosemgrep: christex.scs.rule1.no-db-in-routes -- ADR-0028 data layer
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

import { validateListingSponsorAuth } from '@/features/auth/utils/checkListingSponsorAuth';
import { validateSession } from '@/features/auth/utils/getSponsorSession';
import { buildListingContext } from '@/features/listing-builder/utils/contextBuilder';
import { validateUpdatePermissions } from '@/features/listing-builder/utils/isListingEditAllowed';
import { transformToPrismaData } from '@/features/listing-builder/utils/listingTransformationPipe';
import { validateListing } from '@/features/listing-builder/utils/listingValidator';
import { handlePostSaveOperations } from '@/features/listing-builder/utils/postListingSaveOperation';
import { handleWinnerResets } from '@/features/listing-builder/utils/winnerResets';

// nosemgrep: christex.scs.rule1.deny-by-default -- session via getUserSession/validateSession; requireAuth later
export async function POST(
  request: Request,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const id = params.id;
  try {
    const sessionResult = await validateSession(await headers());
    if ('error' in sessionResult) {
      return sessionResult.error;
    }
    const { userId, userSponsorId } = sessionResult.session;

    const listingAuthResult = await validateListingSponsorAuth(
      userSponsorId,
      id,
    );
    if ('error' in listingAuthResult) {
      return listingAuthResult.error;
    }
    const listing = listingAuthResult.listing;

    logger.debug(`Request params: ${safeStringify(params)}`);
    // nosemgrep: christex.scs.rule6.raw-json-unparsed -- body validated downstream; Rule 6 schema later
    const data = await request.json();
    logger.debug(`Request body: ${safeStringify(data)}`);

    const { sponsor, user } = await buildListingContext({
      listing,
      userId,
    });

    const updateNotAllowed = validateUpdatePermissions(listing, user);
    if (updateNotAllowed) {
      return updateNotAllowed;
    }

    const validatedData = await validateListing({
      listing,
      sponsor,
      user,
      isEditing: true,
      formData: data,
    });

    const dataToUpdate = await transformToPrismaData({
      validatedListing: validatedData,
      listing,
      sponsor,
      isEditing: true,
    });
    logger.debug(`Updating listing with data: ${safeStringify(dataToUpdate)}`, {
      id,
    });

    // we want reset right before update
    await handleWinnerResets({
      listingId: id,
      validatedListing: validatedData,
    });

    await prisma.bounties.update({
      where: { id: id as string },
      data: dataToUpdate,
    });
    logger.debug(`Update Listing Successful`, { id });

    const result = await prisma.bounties.findUniqueOrThrow({
      where: { id: id as string },
      include: {
        sponsor: true,
      },
    });

    await handlePostSaveOperations({
      result,
      originalListing: listing,
      userId,
      isEditing: true,
      isVerifying: listing.status === 'VERIFYING',
    });

    logger.info(`Listing Updation API Fully Successful with ID: ${id}`);
    return NextResponse.json(result, { status: 200 });
  } catch (error: any) {
    logger.info('error', JSON.stringify(error));
    logger.error(
      `Error occurred while updating listing with id = ${id}: ${safeStringify(error)}`,
    );
    return NextResponse.json(internalErrorBody(error), { status: 500 });
  }
}
