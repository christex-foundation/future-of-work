import axios from 'axios';

import { joinSitePath } from '@/lib/site-url';

export async function fetchTokenUSDValue(mintAddress: string): Promise<number> {
  try {
    if (!mintAddress) {
      throw new Error('Mint address is required');
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    if (!siteUrl) {
      throw new Error('NEXT_PUBLIC_SITE_URL is required');
    }

    const priceUrl = new URL(joinSitePath(siteUrl, '/api/wallet/price'));
    priceUrl.searchParams.set('mintAddress', mintAddress);

    const { data } = await axios.get(priceUrl.href);

    return data.price;
  } catch (error) {
    console.error('Error fetching token price:', error);
    throw error;
  }
}
