import logger from '@/lib/server/log';
import { type SponsorsModel } from '@/prisma/models/Sponsors';

import { type ListingFormData } from '../types';

interface IsFndnPayingCheckProps {
  readonly sponsor: SponsorsModel;
  readonly validatedListing: ListingFormData;
}
export const isFndnPayingCheck = ({
  sponsor,
  validatedListing,
}: IsFndnPayingCheckProps): boolean => {
  const { type, isFndnPaying: rawIsFndnPaying } = validatedListing;
  const isFndnPaying = false;
  logger.info('Is Foundation Paying', {
    isFndnPaying,
    sponsorSlug: sponsor?.slug,
    type,
    rawIsFndnPaying,
  });
  return isFndnPaying;
};
