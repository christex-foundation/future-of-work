export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { registerNodeInstrumentation } = await import(
      './instrumentation-node'
    );
    await registerNodeInstrumentation();
  }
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
