import type { NextApiRequest, NextApiResponse } from 'next';

import logger from '@/lib/server/log';
import { safeFetch } from '@/lib/server/safe-fetch';
import type { JupiterToken } from '@/server/tokenList';
import {
  addVerifiedJupiterToken,
  getTokenList,
  normalizeTokenIcon,
  searchTokenList,
} from '@/server/tokenList';
import { setCacheHeaders } from '@/utils/cacheControl';
import { sortJupiterTokenSearchResults } from '@/utils/tokenSearch';

import { withSponsorAuth } from '@/features/auth/utils/withSponsorAuth';

async function searchJupiterTokens(
  query: string,
  options?: { normalizeIcons?: boolean },
): Promise<JupiterToken[]> {
  const response = await safeFetch(
    `https://api.jup.ag/tokens/v2/search?query=${encodeURIComponent(query)}`,
    { allowHosts: ['api.jup.ag'] },
  );

  if (!response.ok) {
    throw new Error('Failed to search Jupiter tokens');
  }

  const tokens = (await response.json()) as JupiterToken[]; // nosemgrep: christex.scs.rule6.raw-json-unparsed -- remote response.json, not request.json
  if (!Array.isArray(tokens)) return [];

  const normalizedTokens =
    options?.normalizeIcons === false
      ? tokens
      : tokens.map((token) => ({
          ...token,
          icon: normalizeTokenIcon(token.icon),
        }));

  return sortJupiterTokenSearchResults(normalizedTokens, query);
}

const handleError = (error: unknown, res: NextApiResponse) => {
  logger.error('Failed to load token metadata', error);
  return res.status(500).json({ error: 'Failed to load token metadata' });
};

const handlePost = withSponsorAuth(async (req, res) => {
  try {
    const mintAddress =
      typeof req.body?.mintAddress === 'string'
        ? req.body.mintAddress.trim()
        : '';

    if (!mintAddress) {
      return res.status(400).json({ error: 'Mint address is required' });
    }

    const jupiterTokens = await searchJupiterTokens(mintAddress, {
      normalizeIcons: false,
    });
    const jupiterToken = jupiterTokens.find(
      (token) => token.id === mintAddress,
    );

    if (!jupiterToken) {
      return res.status(404).json({ error: 'Token not found on Jupiter' });
    }

    const result = await addVerifiedJupiterToken(jupiterToken);

    if (result.type === 'unverified-token') {
      return res.status(400).json({ error: 'Token is not verified' });
    }

    if (result.type === 'symbol-conflict') {
      return res.status(409).json({ error: 'Token symbol already exists' });
    }

    return res.status(200).json({ token: result.token });
  } catch (error) {
    return handleError(error, res);
  }
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  try {
    setCacheHeaders(res, {
      private: true,
      noStore: true,
    });

    if (req.method === 'GET') {
      const query =
        typeof req.query.query === 'string' ? req.query.query.trim() : '';

      if (query) {
        const [tokens, jupiterTokens] = await Promise.all([
          searchTokenList(query),
          searchJupiterTokens(query),
        ]);

        return res.status(200).json({ tokens, jupiterTokens });
      }

      const tokens = await getTokenList();
      return res.status(200).json({ tokens });
    }

    if (req.method === 'POST') {
      return handlePost(req, res);
    }

    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return handleError(error, res);
  }
}
