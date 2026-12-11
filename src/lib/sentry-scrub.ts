import { maskLogString, maskLogValue } from '@/lib/server/log';

const DROPPED_HEADERS = new Set([
  'authorization',
  'cookie',
  'proxy-authorization',
  'set-cookie',
  'svix-id',
  'svix-signature',
  'webhook-id',
  'webhook-signature',
  'x-api-key',
  'x-forwarded-for',
  'x-real-ip',
  'x-vercel-forwarded-for',
]);

const EU_HOST = 'ingest.de.sentry.io';

const EMBEDDED_URL_QUERY = /(https?:\/\/[^\s?#]+)(\?[^#\s]*)/gi;

const EVENT_ALLOWLIST = [
  'culprit',
  'dist',
  'environment',
  'event_id',
  'fingerprint',
  'level',
  'logger',
  'logentry',
  'platform',
  'release',
  'sdk',
  'server_name',
  'start_timestamp',
  'timestamp',
  'transaction',
  'type',
] as const;

const EXTRA_VALUE_ALLOWLIST = new Set<string>();

export const SENTRY_TRACES_SAMPLE_RATE = 0.01;

export type SentryHeaderMap = Record<string, string | undefined>;

export type SentryScrubBreadcrumb = {
  readonly message?: string;
  readonly data?: unknown;
  readonly category?: string;
};

export type SentryScrubRequest = {
  readonly cookies?: unknown;
  readonly data?: unknown;
  readonly env?: unknown;
  readonly headers?: SentryHeaderMap;
  readonly method?: string;
  readonly query_string?: unknown;
  readonly url?: string;
};

export type SentryScrubUser = {
  readonly email?: unknown;
  readonly id?: string | number;
  readonly ip_address?: unknown;
  readonly name?: unknown;
  readonly username?: unknown;
};

export type SentryScrubEvent = {
  readonly breadcrumbs?: readonly SentryScrubBreadcrumb[];
  readonly contexts?: unknown;
  readonly exception?: {
    readonly values?: readonly {
      readonly type?: string;
      readonly value?: string;
    }[];
  };
  readonly extra?: unknown;
  readonly message?: string;
  readonly request?: SentryScrubRequest;
  readonly tags?: unknown;
  readonly user?: SentryScrubUser;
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

function scrubExtra(
  value: unknown,
  depth = 0,
  key: string | undefined = undefined,
): unknown {
  if (depth > 6) {
    return '[truncated]';
  }
  if (key !== undefined && EXTRA_VALUE_ALLOWLIST.has(key)) {
    return scrubValue(value, depth);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubExtra(item, depth + 1, undefined));
  }
  if (value !== null && typeof value === 'object') {
    const next: Record<string, unknown> = {};
    for (const [nestedKey, nested] of Object.entries(value)) {
      next[nestedKey] = scrubExtra(nested, depth + 1, nestedKey);
    }
    return next;
  }
  return '[redacted]';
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

function scrubRequest(request: SentryScrubRequest): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  if (request.method !== undefined) {
    next.method = request.method;
  }
  if (request.url !== undefined) {
    next.url = stripUrlQuery(request.url);
  }
  if (request.headers !== undefined) {
    next.headers = scrubHeaders(request.headers);
  }
  return next;
}

function scrubUser(
  user: SentryScrubUser | undefined,
): { readonly id: string | number } | undefined {
  if (user === undefined || user.id === undefined) {
    return undefined;
  }
  return { id: user.id };
}

function scrubBreadcrumbData(data: unknown): unknown {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return scrubValue(data);
  }
  const record = data as Record<string, unknown>;
  if (
    record.headers === undefined ||
    record.headers === null ||
    typeof record.headers !== 'object' ||
    Array.isArray(record.headers)
  ) {
    return scrubValue(data);
  }
  return scrubValue({
    ...record,
    headers: scrubHeaders(record.headers as SentryHeaderMap),
  });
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
      breadcrumb.data === undefined
        ? undefined
        : scrubBreadcrumbData(breadcrumb.data),
  };
}

export function scrubSentryEvent<TEvent extends SentryScrubEvent>(
  event: TEvent,
): TEvent {
  const source = event as Record<string, unknown>;
  const next: Record<string, unknown> = {};
  for (const key of EVENT_ALLOWLIST) {
    const value = source[key];
    if (value !== undefined) {
      next[key] = scrubValue(value);
    }
  }
  if (event.message !== undefined) {
    next.message = stripUrlQuery(event.message);
  }
  if (event.extra !== undefined) {
    next.extra = scrubExtra(event.extra);
  }
  if (event.contexts !== undefined) {
    next.contexts = scrubValue(event.contexts);
  }
  if (event.tags !== undefined) {
    next.tags = scrubValue(event.tags);
  }
  if (event.breadcrumbs !== undefined) {
    next.breadcrumbs = event.breadcrumbs.map((crumb) =>
      scrubSentryBreadcrumb(crumb),
    );
  }
  if (event.request !== undefined) {
    next.request = scrubRequest(event.request);
  }
  const user = scrubUser(event.user);
  if (user !== undefined) {
    next.user = user;
  }
  if (event.exception !== undefined) {
    next.exception = {
      values: event.exception.values?.map((item) => {
        const value: { type?: string; value?: string } = {};
        if (item.type !== undefined) {
          value.type = item.type;
        }
        if (item.value !== undefined) {
          value.value = stripUrlQuery(item.value);
        }
        return value;
      }),
    };
  }
  return next as TEvent;
}
