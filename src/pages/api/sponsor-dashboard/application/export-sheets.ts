import type { NextApiResponse } from 'next';

import type { NextApiRequestWithSponsor } from '@/features/auth/types';
import { withSponsorAuth } from '@/features/auth/utils/withSponsorAuth';

async function handler(
  _: NextApiRequestWithSponsor,
  res: NextApiResponse,
): Promise<void> {
  res.status(404).json({ error: 'Not found' });
}

export default withSponsorAuth(handler);
