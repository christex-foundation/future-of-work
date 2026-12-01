import axios from 'axios';
import type { NextApiRequest, NextApiResponse } from 'next';

import logger from '@/lib/logger';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: 'Email is required' });
  }

  // Boot refuses this flag when APP_ENV is production. See src/lib/env.ts.
  if (process.env.SKIP_EMAIL_VALIDATION === 'true') {
    return res.status(200).json({ isValid: true });
  }

  try {
    const { data } = await axios.get(
      `https://api.zerobounce.net/v2/validate?api_key=${process.env.ZEROBOUNCE_API_KEY}&email=${encodeURIComponent(email)}`,
    );

    const emailIsValid = data.status === 'valid';
    const isRoleBased =
      data.status === 'do_not_mail' && data.sub_status === 'role_based';

    const isValid = emailIsValid || isRoleBased;

    return res.status(200).json({ isValid });
  } catch (error) {
    logger.error('Error validating email:', error);
    return res.status(500).json({ message: 'Error validating email' });
  }
}
