import logger from '@/lib/server/log';
import { prisma } from '@/prisma';
import type { SendEmailResult } from './resend';
import { sendEmail } from './resend';

export const SEND_TIMEOUT_MS = 5_000;

interface QueuedEmail {
  readonly type: string;
  readonly id: string;
  readonly userId: string | undefined;
}

/**
 * Sends the queued notification through {@link sendEmail}. The worker that
 * renders these types is not in this repository, so the message carries the
 * type and record id. The address is not written to the log.
 */
export async function deliverQueuedEmail(email: QueuedEmail): Promise<void> {
  const userId = email.userId;
  try {
    if (userId === undefined || userId.length === 0) {
      logger.error(
        `Inline email skipped: type=${email.type}, userId=${userId}, id=${email.id}`,
      );
      return;
    }
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (user?.email === undefined || user.email.length === 0) {
      logger.error(
        `Inline email skipped: type=${email.type}, userId=${userId}, id=${email.id}`,
      );
      return;
    }
    const result = await sendWithTimeout(user.email, email);
    if (result.outcome === 'sent') {
      logger.info(`Inline email sent: type=${email.type}, userId=${userId}`);
    } else if (result.outcome === 'failed') {
      logger.error(
        `Inline email failed: type=${email.type}, userId=${userId}, id=${email.id}, reason=${result.reason}`,
      );
    }
  } catch (error: unknown) {
    const reason = (
      error instanceof Error ? error.message : String(error)
    ).replace(/[^\s@]+@[^\s@]+/g, '[redacted]');
    logger.error(
      `Inline email failed: type=${email.type}, userId=${userId}, id=${email.id}, reason=${reason}`,
    );
  }
}

async function sendWithTimeout(
  to: string,
  email: QueuedEmail,
): Promise<SendEmailResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  const timeout = new Promise<never>((_resolve, reject) => {
    controller.signal.addEventListener('abort', () => {
      reject(new Error('timeout'));
    });
  });
  try {
    const send = sendEmail({
      template: email.type,
      from: 'Earn <notifications@superteamearn.com>',
      to,
      subject: `${email.type} ${email.id}`,
      text: `type=${email.type}\nid=${email.id}`,
    });
    return await Promise.race([send, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
