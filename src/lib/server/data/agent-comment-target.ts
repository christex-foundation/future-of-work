import { prisma } from '@/prisma';

export type AgentCommentTarget =
  | { readonly kind: 'missing' }
  | { readonly kind: 'out_of_scope' }
  | { readonly kind: 'ok'; readonly listingId: string };

type ListingAccess = {
  readonly id: string;
  readonly agentAccess: string;
};

function fromListing(listing: ListingAccess | null): AgentCommentTarget {
  if (listing === null) {
    return { kind: 'missing' };
  }
  if (
    listing.agentAccess === 'AGENT_ALLOWED' ||
    listing.agentAccess === 'AGENT_ONLY'
  ) {
    return { kind: 'ok', listingId: listing.id };
  }
  return { kind: 'out_of_scope' };
}

function isQueryableRefId(refId: string): boolean {
  return !refId.includes('\0');
}

export async function resolveAgentCommentTarget(input: {
  readonly refId: string;
  readonly refType: string;
}): Promise<AgentCommentTarget> {
  if (!isQueryableRefId(input.refId)) {
    return { kind: 'missing' };
  }
  switch (input.refType) {
    case 'BOUNTY': {
      const listing = await prisma.bounties.findUnique({
        where: { id: input.refId },
        select: { id: true, agentAccess: true },
      });
      return fromListing(listing);
    }
    case 'SUBMISSION': {
      const submission = await prisma.submission.findUnique({
        where: { id: input.refId },
        select: {
          listing: { select: { id: true, agentAccess: true } },
        },
      });
      if (submission === null) {
        return { kind: 'missing' };
      }
      return fromListing(submission.listing);
    }
    default:
      return { kind: 'out_of_scope' };
  }
}

export async function resolveAgentCommentTargetByRefId(
  refId: string,
): Promise<AgentCommentTarget> {
  if (!isQueryableRefId(refId)) {
    return { kind: 'missing' };
  }
  const listing = await prisma.bounties.findUnique({
    where: { id: refId },
    select: { id: true, agentAccess: true },
  });
  if (listing !== null) {
    return fromListing(listing);
  }
  const submission = await prisma.submission.findUnique({
    where: { id: refId },
    select: {
      listing: { select: { id: true, agentAccess: true } },
    },
  });
  if (submission === null) {
    return { kind: 'missing' };
  }
  return fromListing(submission.listing);
}
