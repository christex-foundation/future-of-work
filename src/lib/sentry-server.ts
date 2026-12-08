import {
  isEuSentryDsn,
  scrubSentryBreadcrumb,
  scrubSentryEvent,
  SENTRY_TRACES_SAMPLE_RATE,
} from '@/lib/sentry-scrub';

function present(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (trimmed === undefined || trimmed.length === 0) {
    return undefined;
  }
  return trimmed;
}

export async function initSentryServer(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'edge') {
    return;
  }
  const dsn = present(process.env.SENTRY_DSN);
  if (!isEuSentryDsn(dsn)) {
    return;
  }
  const Sentry = await import('@sentry/nextjs');
  Sentry.init({
    dsn,
    environment: present(process.env.APP_ENV),
    release: present(process.env.GIT_SHA),
    tracesSampleRate: SENTRY_TRACES_SAMPLE_RATE,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    },
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
    beforeBreadcrumb(breadcrumb) {
      return scrubSentryBreadcrumb(breadcrumb);
    },
  });
}

export async function captureSentryRequestError(
  error: unknown,
  request: {
    readonly path: string;
    readonly method: string;
    readonly headers: Record<string, string | string[] | undefined>;
  },
  errorContext: {
    readonly routerKind: string;
    readonly routePath: string;
    readonly routeType: string;
  },
): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'edge') {
    return;
  }
  if (!isEuSentryDsn(present(process.env.SENTRY_DSN))) {
    return;
  }
  const Sentry = await import('@sentry/nextjs');
  Sentry.captureRequestError(error, request, errorContext);
}
