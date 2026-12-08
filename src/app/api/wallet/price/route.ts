import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { clientIp } from '@/lib/client-ip';
import { walletPriceRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitApp } from '@/lib/rateLimiterService';
import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';
import { safeFetch } from '@/lib/server/safe-fetch';

const WALLET_PRICE_PATH = '/api/wallet/price';
if (!PUBLIC_ROUTES.has(WALLET_PRICE_PATH)) {
  throw new Error(`${WALLET_PRICE_PATH} must stay on the public-route list`);
}

const SOLANA_BASE58_MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MintQuerySchema = z.object({
  mintAddress: z.string().regex(SOLANA_BASE58_MINT),
});

interface PriceV3Response {
  [key: string]: {
    usdPrice: number;
    blockId: number;
    decimals: number;
    priceChange24h: number;
  };
}

const STABLE_MINTS = new Set<string>([
  // USDC
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  // USDT
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  // USDG
  '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH',
]);

const getRequestIp = (request: NextRequest): string =>
  clientIp({
    headers: request.headers,
    socketAddress: undefined,
  });

export async function GET(request: NextRequest) {
  try {
    const rateLimitResponse = await checkAndApplyRateLimitApp({
      limiter: walletPriceRateLimiter,
      identifier: getRequestIp(request),
      routeName: 'wallet_price',
    });
    if (rateLimitResponse) return rateLimitResponse;

    const { searchParams } = new URL(request.url);
    const parsed = MintQuerySchema.safeParse({
      mintAddress: searchParams.get('mintAddress') ?? '',
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid mint address' },
        { status: 400 },
      );
    }

    const { mintAddress } = parsed.data;

    if (STABLE_MINTS.has(mintAddress)) {
      return NextResponse.json({ price: 1 });
    }

    const apiKey = process.env.JUPITER_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: 'Jupiter API key is not configured' },
        { status: 500 },
      );
    }

    const response = await safeFetch(
      `https://api.jup.ag/price/v3?ids=${encodeURIComponent(mintAddress)}`,
      {
        allowHosts: ['api.jup.ag'],
        headers: { 'x-api-key': apiKey },
        next: { revalidate: 60 },
      },
    );

    if (!response.ok) {
      throw new Error(`API error: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as PriceV3Response; // nosemgrep: christex.scs.rule6.raw-json-unparsed -- remote response.json, not request.json

    if (!data || !data[mintAddress]) {
      return NextResponse.json(
        { error: `No price data found for token: ${mintAddress}` },
        { status: 404 },
      );
    }

    const price = data[mintAddress].usdPrice;

    return NextResponse.json({ price });
  } catch (error) {
    logger.error('Error fetching token price:', error);
    return NextResponse.json(
      { error: 'Failed to fetch token price' },
      { status: 500 },
    );
  }
}
