import { describe, expect, it } from 'vitest';

import { GET } from '@/app/healthz/route';

describe('healthz SELECT 1', () => {
  it('returns 200 when Postgres answers', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { status: string };
    expect(body.status).toBe('ok');
  });
});
