// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { GetServerSidePropsContext } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.APP_ENV = 'test';
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
});

vi.mock('next/font/local', () => ({
  default: () => ({ className: '', variable: '--font-test', style: {} }),
}));

const mocks = vi.hoisted(() => ({
  loadPrivilegedPage: vi.fn(),
  listUsersForAdmin: vi.fn(),
}));

vi.mock('@/sldtp/auth', () => ({
  loadPrivilegedPage: mocks.loadPrivilegedPage,
}));

vi.mock('@/lib/server/data/admin-users', () => ({
  listUsersForAdmin: mocks.listUsersForAdmin,
}));

import { getServerSideProps } from '@/pages/admin/users/index';

function pageContext(): GetServerSidePropsContext {
  return {
    query: {},
    req: { headers: {}, cookies: {} },
    resolvedUrl: '/admin/users',
  } as unknown as GetServerSidePropsContext;
}

describe('GET /admin/users', () => {
  beforeEach(() => {
    mocks.loadPrivilegedPage.mockReset();
    mocks.listUsersForAdmin.mockReset();
  });

  it('[AC:#316/I316-1][AC:#127/S5] does not load user records without a valid step-up', async () => {
    mocks.loadPrivilegedPage.mockResolvedValue({ kind: 'step_up_required' });

    const result = await getServerSideProps(pageContext());

    expect(mocks.listUsersForAdmin).not.toHaveBeenCalled();
    expect(result).toEqual({ props: { kind: 'step_up_required' } });
    expect(result).not.toHaveProperty('props.users');
  });

  it('[AC:#316/I316-2][AC:#127/S5] loads the user list only after a valid step-up', async () => {
    mocks.loadPrivilegedPage.mockResolvedValue({
      kind: 'ok',
      user: { id: 'admin-1', role: 'GOD', privyDid: 'did:privy:admin' },
    });
    mocks.listUsersForAdmin.mockResolvedValue([
      {
        id: 'user-1',
        username: 'qa-talent-1',
        role: 'USER',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const result = await getServerSideProps(pageContext());

    expect(mocks.listUsersForAdmin).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      props: {
        kind: 'ok',
        users: [
          {
            id: 'user-1',
            username: 'qa-talent-1',
            role: 'USER',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    });
  });
});
