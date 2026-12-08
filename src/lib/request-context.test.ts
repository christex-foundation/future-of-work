import http from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';

import logger from '@/lib/server/log';
import { enterRequestId } from './request-context';

describe('enterRequestId', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps each connection on its own id', async () => {
    const lines: string[] = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      lines.push(String(chunk));
      return true;
    });
    const server = http.createServer((req, res) => {
      const requestId = req.url?.slice(1) ?? '';
      enterRequestId(requestId);
      setTimeout(() => {
        logger.info('hit');
        res.end('ok');
      }, 15);
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('test server did not bind');
    }
    const port = address.port;
    await Promise.all(
      ['/req-aaa1', '/req-bbb2'].map((path) =>
        fetch(`http://127.0.0.1:${port}${path}`),
      ),
    );
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });

    const ids = lines.map((line) => {
      const parsed: unknown = JSON.parse(line);
      if (
        parsed === null ||
        typeof parsed !== 'object' ||
        !('requestId' in parsed)
      ) {
        return null;
      }
      return parsed.requestId;
    });
    expect(ids).toContain('req-aaa1');
    expect(ids).toContain('req-bbb2');
  });
});
