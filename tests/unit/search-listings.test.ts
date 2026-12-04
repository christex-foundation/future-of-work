import type { NextApiRequest, NextApiResponse } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const queries = vi.hoisted(() => ({ sql: [] as string[] }));

vi.mock('@/features/auth/utils/getPrivyToken', () => ({
  getPrivyToken: async () => null,
}));

vi.mock('@/prisma', () => ({
  prisma: {
    $queryRaw: async (query: { readonly strings?: readonly string[] }) => {
      const sql = Array.isArray(query?.strings)
        ? query.strings.join(' ')
        : String(query);
      queries.sql.push(sql);
      if (sql.includes('totalCount')) {
        return [{ totalCount: 1n }];
      }
      return [
        {
          id: 'listing-1',
          title: 'Open listing',
          slug: 'open-listing',
          sponsor: {
            name: 'Acme',
            logo: null,
            isVerified: true,
            slug: 'acme',
          },
        },
      ];
    },
    user: {
      findFirst: async () => null,
    },
  },
}));

import handler from '@/pages/api/search/[query]';

interface SearchPayload {
  readonly results: ReadonlyArray<{ readonly searchType: string }>;
  readonly count: string;
  readonly bountiesCount: number;
}

function invoke(
  query: Record<string, string>,
): Promise<{ statusCode: number; payload: SearchPayload }> {
  let statusCode = 0;
  let payload: SearchPayload = { results: [], count: '0', bountiesCount: 0 };
  const response = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(body: SearchPayload) {
      payload = body;
      return this;
    },
    send(body: SearchPayload) {
      payload = body;
      return this;
    },
  };
  return handler(
    { query, headers: {}, cookies: {} } as unknown as NextApiRequest,
    response as unknown as NextApiResponse,
  ).then(() => ({ statusCode, payload }));
}

describe('GET /api/search/[query]', () => {
  beforeEach(() => {
    queries.sql = [];
  });

  it('returns listings and omits a grants field', async () => {
    const { statusCode, payload } = await invoke({ query: 'design' });

    expect(statusCode).toBe(200);
    expect(payload.results).toEqual([
      expect.objectContaining({
        id: 'listing-1',
        searchType: 'listing',
      }),
    ]);
    expect(payload.count).toBe('1');
    expect(payload.bountiesCount).toBe(1);
    expect(payload).not.toHaveProperty('grants');
    expect(payload).not.toHaveProperty('grantsCount');
    expect(queries.sql.join('\n')).not.toMatch(/Grants|GrantApplication/);
    expect(queries.sql.join('\n')).not.toMatch(/Hackathon/);
  });
});
