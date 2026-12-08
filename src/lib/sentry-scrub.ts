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

const EMBEDDED_URL_QUERY = /(https?:\/\/[^\s?#]+)(\?[^#\s]*)/gi;

export const SENTRY_TRACES_SAMPLE_RATE = 0.01;

export type SentryHeaderMap = Record<string, string | undefined>;

export type SentryScrubBreadcrumb = {
  readonly message?: string;
  readonly data?: unknown;
  readonly category?: string;
};

export type SentryScrubEvent = {
  readonly message?: string;
  readonly extra?: unknown;
  readonly breadcrumbs?: readonly SentryScrubBreadcrumb[];
  readonly request?: {
    readonly cookies?: unknown;
    readonly data?: unknown;
    readonly headers?: SentryHeaderMap;
    readonly query_string?: unknown;
    readonly url?: string;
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

export function stripUrlQuery(value: string): string {
  const masked = maskLogString(value);
  try {
    const url = new URL(masked);
    if (url.search.length > 0 || url.hash.length > 0) {
      url.search = '';
      url.hash = '';
      return url.toString();
    }
    return masked;
  } catch {
    return masked.replace(EMBEDDED_URL_QUERY, '$1');
  }
}

function scrubValue(value: unknown, depth = 0): unknown {
  const masked = maskLogValue(value, depth);
  return scrubQueriesInValue(masked, depth);
}

function scrubQueriesInValue(value: unknown, depth: number): unknown {
  if (depth > 6) {
    return value;
  }
  if (typeof value === 'string') {
    return stripUrlQuery(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubQueriesInValue(item, depth + 1));
  }
  if (value !== null && typeof value === 'object') {
    const next: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      next[key] = scrubQueriesInValue(nested, depth + 1);
    }
    return next;
  }
  return value;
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
    kept[key] = typeof value === 'string' ? stripUrlQuery(value) : value;
  }
  return kept;
}

export function scrubSentryBreadcrumb<TCrumb extends SentryScrubBreadcrumb>(
  breadcrumb: TCrumb,
): TCrumb {
  return {
    ...breadcrumb,
    message:
      breadcrumb.message === undefined
        ? undefined
        : stripUrlQuery(breadcrumb.message),
    data:
      breadcrumb.data === undefined ? undefined : scrubValue(breadcrumb.data),
  };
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
          query_string: undefined,
          url:
            event.request.url === undefined
              ? undefined
              : stripUrlQuery(event.request.url),
          data:
            event.request.data === undefined
              ? undefined
              : scrubValue(event.request.data),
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
  const breadcrumbs = event.breadcrumbs?.map((crumb) =>
    scrubSentryBreadcrumb(crumb),
  );
  const exception =
    event.exception === undefined
      ? undefined
      : {
          ...event.exception,
          values: event.exception.values?.map((item) => ({
            ...item,
            value:
              item.value === undefined ? undefined : stripUrlQuery(item.value),
          })),
        };
  return {
    ...event,
    message:
      event.message === undefined ? undefined : stripUrlQuery(event.message),
    extra: event.extra === undefined ? undefined : scrubValue(event.extra),
    breadcrumbs,
    request,
    user,
    exception,
  };
}
