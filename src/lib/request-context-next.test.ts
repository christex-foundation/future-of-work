import { AsyncLocalStorage } from 'node:async_hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';

import logger from '@/lib/server/log';
import { installNextRequestIdReader } from './request-context';
import { bindNextRequestIdReader } from './request-context-next';

(
  globalThis as { AsyncLocalStorage?: typeof AsyncLocalStorage }
).AsyncLocalStorage = AsyncLocalStorage;

describe('next request store', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads x-request-id from the app router request store', async () => {
    await bindNextRequestIdReader(installNextRequestIdReader);
    const { workUnitAsyncStorage } = await import(
      'next/dist/server/app-render/work-unit-async-storage.external'
    );
    const lines: string[] = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      lines.push(String(chunk));
      return true;
    });

    workUnitAsyncStorage.run(
      {
        type: 'request',
        headers: {
          get(name: string) {
            return name === 'x-request-id' ? 'store-id-1' : null;
          },
        },
      },
      () => {
        logger.info('from the store');
      },
    );

    expect(lines[0]).toContain('"requestId":"store-id-1"');
  });
});
