// used for api route, dont add use client here.

import slugify from 'slugify';

import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { lower } from '@/utils/normalize';
import type { BountiesGetPayload } from '@/prisma/models/Bounties';
import { safeStringify } from '@/utils/safeStringify';

import { fetchSlugCheck } from '../queries/slug-check';
import { omitUndefined } from './omit-undefined';

export const checkSlug = async (
  slug: string,
  id?: string,
): Promise<boolean> => {
  try {
    const existingBounty = await prisma.bounties.findFirst({
      where: {
        slug: lower(slug),
        ...(id ? { NOT: { id } } : {}),
      },
      select: { id: true },
    });
    return !!existingBounty;
  } catch (error) {
    logger.error(`Error checking slug: ${slug}`, safeStringify(error));
    throw new Error('Error checking slug');
  }
};

export const generateUniqueSlug = async (
  title: string,
  id?: string,
): Promise<string> => {
  const baseSlug = slugify(title, { lower: true, strict: true });

  const existingSlugs = await prisma.bounties
    .findMany({
      where: {
        slug: {
          startsWith: baseSlug,
          mode: 'insensitive',
        },
        ...(id ? { NOT: { id } } : {}),
      },
      select: { slug: true },
    })
    .then((bounties) => bounties.map((bounty) => bounty.slug));

  if (!existingSlugs.includes(baseSlug)) {
    return baseSlug;
  }

  let i = 1;
  let newSlug = '';

  do {
    newSlug = `${baseSlug}-${i}`;
    i++;
  } while (existingSlugs.includes(newSlug));

  return newSlug;
};

export async function getValidSlug({
  id,
  title,
  slug,
  listing,
}: {
  id?: string | undefined;
  title?: string | undefined;
  slug?: string | undefined;
  listing?:
    | BountiesGetPayload<{
        include: {
          sponsor: true;
        };
      }>
    | undefined;
}): Promise<string> {
  const reTitle = title || 'Untitled Draft';
  let reSlug = slug;
  if (reSlug && id && reSlug !== listing?.slug) {
    try {
      await fetchSlugCheck(
        omitUndefined({
          slug: reSlug,
          id: id || undefined,
          check: true,
        }),
      );
    } catch (error) {
      // If slug is already used, fallback to previous slug
      reSlug = listing?.slug;
    }
  }
  const uniqueSlug = id
    ? reSlug
    : reSlug
      ? await generateUniqueSlug(reSlug)
      : await generateUniqueSlug(reTitle);
  return lower(uniqueSlug || `untitled-draft-${Date.now()}`);
}
