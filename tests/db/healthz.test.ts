import { describe, expect, it } from 'vitest';

import { GET } from '@/lib/server/healthz';

describe('healthz SELECT 1', () => {
  it('returns 200 when Postgres answers', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = (await response.json()) as { status: string };
    expect(body.status).toBe('ok');
  });
});
