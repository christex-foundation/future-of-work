import type { IncomingHttpHeaders } from 'node:http';
import { Webhook } from 'svix';

import logger from '@/lib/server/log';

type DeliveryWebhookAuthResult<TEvent> =
  | { readonly ok: true; readonly event: TEvent }
  | { readonly ok: false; readonly status: 401 };

function webhookSecret(): string | undefined {
  const value = process.env.WEBHOOK_SECRET;
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  return trimmed;
}

/**
 * Verifies the provider signature. A missing secret is a misconfiguration
 * and still fails closed with 401 so the client cannot tell the cases apart.
 */
function verifyDeliveryWebhook<TEvent>(
  payload: string,
  headers: IncomingHttpHeaders,
): DeliveryWebhookAuthResult<TEvent> {
  const secret = webhookSecret();
  if (secret === undefined) {
    logger.error('webhook.secret_unconfigured');
    return { ok: false, status: 401 };
  }

  try {
    const event = new Webhook(secret).verify(
      payload,
      headers as Record<string, string>,
    ) as TEvent;
    return { ok: true, event };
  } catch {
    return { ok: false, status: 401 };
  }
}

export const webhook = {
  verify: verifyDeliveryWebhook,
};
