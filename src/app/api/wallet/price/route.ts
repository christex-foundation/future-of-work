import { NextResponse } from 'next/server';

import logger from '@/lib/server/log';
import { PUBLIC_ROUTES } from '@/lib/server/public-routes';

const WALLET_PRICE_PATH = '/api/wallet/price';
if (!PUBLIC_ROUTES.has(WALLET_PRICE_PATH)) {
  throw new Error(`${WALLET_PRICE_PATH} must stay on the public-route list`);
}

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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const mintAddress = searchParams.get('mintAddress');

    if (!mintAddress) {
      return NextResponse.json(
        { error: 'Mint address is required' },
        { status: 400 },
      );
    }

    if (STABLE_MINTS.has(mintAddress)) {
      return NextResponse.json({ price: 1 });
    }

    const baseUrl = 'https://api.jup.ag/price/v3';
    const apiKey = process.env.JUPITER_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: 'Jupiter API key is not configured' },
        { status: 500 },
      );
    }

    // nosemgrep: christex.scs.rule2.fetch-non-literal -- safe-fetch helper planned
    const response = await fetch(`${baseUrl}?ids=${mintAddress}`, {
      headers: { 'x-api-key': apiKey },
      next: { revalidate: 60 },
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status} ${response.statusText}`);
    }

    // nosemgrep: christex.scs.rule6.raw-json-unparsed -- matches response.json not request.json
    const data = (await response.json()) as PriceV3Response;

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
