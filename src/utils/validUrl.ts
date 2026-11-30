import { getSiteUrl } from '@/lib/env';

/**
 * Site origin with a trailing slash, for callers that concatenate a path.
 */
export const getURL = (): string => `${getSiteUrl()}/`;
