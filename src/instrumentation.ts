export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'edge') {
    return;
  }
  await loadRedisSeam();
  await loadClientIpCheck();
}

async function loadRedisSeam(): Promise<void> {
  await import('./lib/redis');
}

async function loadClientIpCheck(): Promise<void> {
  const { warnIfClientIpHeadersUntrusted } = await import('./lib/client-ip');
  warnIfClientIpHeadersUntrusted();
}
