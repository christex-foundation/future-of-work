import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import logger from '@/lib/server/log';

import { queueAgent } from './queueAgent';

let warnLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  delete process.env.AGENT_REDIS_URL;
  warnLog = vi
    .spyOn(logger, 'warn')
    .mockImplementation(() => undefined as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('queueAgent without AGENT_REDIS_URL', () => {
  it('skips the job and logs one line', async () => {
    await expect(
      queueAgent({
        type: 'generateContextBounty',
        id: 'record-1',
      }),
    ).resolves.toBeUndefined();

    expect(warnLog).toHaveBeenCalledTimes(1);
    expect(String(warnLog.mock.calls[0]?.[0])).toContain(
      'Skipping agent job: type=generateContextBounty, id=record-1',
    );
  });
});
