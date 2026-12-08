import { maskLogString, maskLogValue } from '@/lib/server/log';

const DROPPED_HEADERS = new Set([
  'authorization',
  'cookie',
  'proxy-authorization',
  'set-cookie',
  'x-api-key',
  'x-forwarded-for',
  'x-real-ip',
  'x-vercel-forwarded-for',
]);

const EU_HOST = 'ingest.de.sentry.io';

export const SENTRY_TRACES_SAMPLE_RATE = 0.01;

export type SentryHeaderMap = Record<string, string | undefined>;

export type SentryScrubEvent = {
  readonly message?: string;
  readonly extra?: unknown;
  readonly breadcrumbs?: readonly {
    readonly message?: string;
    readonly data?: unknown;
  }[];
  readonly request?: {
    readonly cookies?: unknown;
    readonly data?: unknown;
    readonly headers?: SentryHeaderMap;
  };
  readonly user?: {
    readonly email?: unknown;
    readonly id?: string | number;
    readonly ip_address?: unknown;
  };
  readonly exception?: {
    readonly values?: readonly { readonly value?: string }[];
  };
};

export function isEuSentryDsn(dsn: string | undefined): boolean {
  const trimmed = dsn?.trim();
  if (trimmed === undefined || trimmed.length === 0) {
    return false;
  }
  try {
    const host = new URL(trimmed).hostname;
    return host === EU_HOST || host.endsWith(`.${EU_HOST}`);
  } catch {
    return false;
  }
}

function scrubHeaders(
  headers: SentryHeaderMap | undefined,
): SentryHeaderMap | undefined {
  if (headers === undefined) {
    return undefined;
  }
  const kept: SentryHeaderMap = {};
  for (const [key, value] of Object.entries(headers)) {
    if (DROPPED_HEADERS.has(key.toLowerCase())) {
      continue;
    }
    kept[key] = typeof value === 'string' ? maskLogString(value) : value;
  }
  return kept;
}

export function scrubSentryEvent<TEvent extends SentryScrubEvent>(
  event: TEvent,
): TEvent {
  const request =
    event.request === undefined
      ? undefined
      : {
          ...event.request,
          cookies: undefined,
          data:
            event.request.data === undefined
              ? undefined
              : maskLogValue(event.request.data),
          headers: scrubHeaders(event.request.headers),
        };
  const user =
    event.user === undefined
      ? undefined
      : {
          ...event.user,
          email: undefined,
          ip_address: undefined,
        };
  const breadcrumbs = event.breadcrumbs?.map((crumb) => ({
    ...crumb,
    message:
      crumb.message === undefined ? undefined : maskLogString(crumb.message),
    data: crumb.data === undefined ? undefined : maskLogValue(crumb.data),
  }));
  const exception =
    event.exception === undefined
      ? undefined
      : {
          ...event.exception,
          values: event.exception.values?.map((item) => ({
            ...item,
            value:
              item.value === undefined ? undefined : maskLogString(item.value),
          })),
        };
  return {
    ...event,
    message:
      event.message === undefined ? undefined : maskLogString(event.message),
    extra: event.extra === undefined ? undefined : maskLogValue(event.extra),
    breadcrumbs,
    request,
    user,
    exception,
  };
}
