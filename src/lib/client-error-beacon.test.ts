// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CLIENT_ERROR_PATH } from './client-error-report';
import { installClientErrorBeacon } from './client-error-beacon';
import { installClientErrorBeaconLazy } from './client-error-beacon-lazy';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

type Listener = (event: unknown) => void;

describe('installClientErrorBeacon', () => {
  const listeners = new Map<string, Listener>();
  const sendBeacon = vi.fn();
  const fetchMock = vi.fn();

  beforeEach(() => {
    listeners.clear();
    sendBeacon.mockReset();
    fetchMock.mockReset();
    sendBeacon.mockReturnValue(true);
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    Reflect.deleteProperty(globalThis, '__fowClientErrorBeacon');
    vi.stubGlobal('window', {
      addEventListener: (type: string, listener: Listener) => {
        listeners.set(type, listener);
      },
    });
    vi.stubGlobal('navigator', { sendBeacon });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(globalThis, '__fowClientErrorBeacon');
  });

  it('does not import a vendor SDK', () => {
    const files = [
      'src/lib/client-error-beacon.ts',
      'src/lib/client-error-beacon-send.ts',
    ];
    for (const file of files) {
      const source = readFileSync(path.join(root, file), 'utf8');
      expect(source).not.toMatch(/sentry|posthog|privy|upstash/i);
    }
  });

  it('beacons an uncaught error', async () => {
    installClientErrorBeacon();
    listeners.get('error')?.({ error: new Error('boom') });

    await vi.waitFor(() => {
      expect(sendBeacon).toHaveBeenCalledOnce();
    });
    const [url, blob] = sendBeacon.mock.calls[0] as [string, Blob];
    expect(url).toBe(CLIENT_ERROR_PATH);
    expect(blob.type).toBe('application/json');
    expect(JSON.parse(await blob.text())).toMatchObject({
      kind: 'error',
      name: 'Error',
      message: 'boom',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to fetch keepalive when sendBeacon returns false', async () => {
    sendBeacon.mockReturnValue(false);
    installClientErrorBeacon();
    listeners.get('unhandledrejection')?.({ reason: 'nope' });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledOnce();
    });
    expect(sendBeacon).toHaveBeenCalledOnce();
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.keepalive).toBe(true);
    expect(init.method).toBe('POST');
  });

  it('installs once', () => {
    installClientErrorBeacon();
    installClientErrorBeacon();
    expect(listeners.size).toBe(2);
  });

  it('second hop installs the beacon', async () => {
    await installClientErrorBeaconLazy();
    expect(listeners.size).toBe(2);
  });

  const keepBeaconOffFirstLoadGraph = (): void => {
    const instrumentation = readFileSync(
      path.join(root, 'src/instrumentation-client.ts'),
      'utf8',
    );
    const lazy = readFileSync(
      path.join(root, 'src/lib/client-error-beacon-lazy.ts'),
      'utf8',
    );
    expect(instrumentation).not.toMatch(/client-error-beacon['"]/);
    expect(instrumentation).toMatch(/client-error-beacon-lazy/);
    expect(lazy).toMatch(/import\('\.\/client-error-beacon'\)/);
    expect(lazy).not.toMatch(/from ['"]\.\/client-error-beacon['"]/);
  };

  it(
    '[AC:I259-4] keeps the beacon off the instrumentation-client first-load graph',
    keepBeaconOffFirstLoadGraph,
  );
  it(
    '[AC:I259-5] keeps the beacon off the instrumentation-client first-load graph',
    keepBeaconOffFirstLoadGraph,
  );
});
