export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'edge') {
    return;
  }
  await loadRedisSeam();
}

async function loadRedisSeam(): Promise<void> {
  await import('./lib/redis');
}
