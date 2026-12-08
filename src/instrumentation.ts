export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'edge') {
    return;
  }
  await loadRequestLog();
  await loadSentry();
  await loadRedisSeam();
  await loadClientIpCheck();
}

async function loadRequestLog(): Promise<void> {
  const { installNextRequestIdReader } = await import('./lib/request-context');
  const { bindNextRequestIdReader } = await import(
    './lib/request-context-next'
  );
  await bindNextRequestIdReader(installNextRequestIdReader);
}

async function loadSentry(): Promise<void> {
  const { initSentryServer } = await import('./lib/sentry-server');
  await initSentryServer();
}

export async function onRequestError(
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
  const { captureSentryRequestError } = await import('./lib/sentry-server');
  await captureSentryRequestError(error, request, errorContext);
}

async function loadRedisSeam(): Promise<void> {
  await import('./lib/redis');
}

async function loadClientIpCheck(): Promise<void> {
  const { warnIfClientIpHeadersUntrusted } = await import('./lib/client-ip');
  warnIfClientIpHeadersUntrusted();
}
