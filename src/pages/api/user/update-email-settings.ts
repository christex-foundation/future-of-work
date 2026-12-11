import type { NextApiResponse } from 'next';

import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import { safeStringify } from '@/utils/safeStringify';

import type { NextApiRequestWithUser } from '@/features/auth/types';
import { withAuth } from '@/features/auth/utils/withAuth';

async function handler(req: NextApiRequestWithUser, res: NextApiResponse) {
  const { categories } = req.body;
  const userId = req.userId;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  logger.debug(`Request body: ${safeStringify(req.body)}`);

  try {
    logger.debug(`Deleting existing email settings for user ID: ${userId}`);
    await prisma.emailSettings.deleteMany({
      where: {
        userId,
      },
    });

    logger.debug(
      `Creating new email settings for categories: ${safeStringify(categories)}`,
    );
    await Promise.all(
      categories.map((category: any) =>
        prisma.emailSettings.create({
          data: {
            userId,
            category,
          },
        }),
      ),
    );

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });

    if (user && user.email && categories.length > 0) {
      // Convert email to lowercase to ensure consistency
      const normalizedEmail = user.email.toLowerCase();
      logger.debug('Removing unsubscribe entry for user');
      await prisma.unsubscribedEmail.deleteMany({
        where: {
          email: normalizedEmail,
        },
      });
    }

    logger.info(
      `Email preferences updated successfully for user ID: ${userId}`,
    );
    res
      .status(200)
      .json({ message: 'Email preferences updated successfully!' });
  } catch (error: any) {
    logger.error(
      `Failed to update email preferences for user ID: ${userId} - ${safeStringify(
        error,
      )}`,
    );
    res.status(500).json({ message: 'Internal server error' });
  }
}

export default withAuth(handler);
