// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { GetServerSideProps } from 'next';

import { LoginLazy as Login } from '@/features/auth/components/login-lazy';
import { Default } from '@/layouts/Default';
import { Meta } from '@/layouts/Meta';
import { listUsersForAdmin } from '@/lib/server/data/admin-users';
import { loadPrivilegedPage } from '@/sldtp/auth';
import { StepUpPrompt } from '@/sldtp/auth/components/StepUpPrompt';

type AdminUserRow = {
  readonly id: string;
  readonly username: string | null;
  readonly role: string;
  readonly createdAt: string;
};

type AdminUsersPageProps =
  | { readonly kind: 'unauthenticated' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'step_up_required' }
  | { readonly kind: 'ok'; readonly users: readonly AdminUserRow[] };

export default function AdminUsersPage(props: AdminUsersPageProps) {
  return (
    <Default
      meta={
        <Meta
          title={props.kind === 'ok' ? 'Users' : 'Future of Work'}
          description="Future of Work"
          noIndex
        />
      }
    >
      <AdminUsersBody {...props} />
    </Default>
  );
}

function AdminUsersBody(props: AdminUsersPageProps) {
  switch (props.kind) {
    case 'unauthenticated':
      return <Login isOpen onClose={() => undefined} />;
    case 'forbidden':
      return <h1>You do not have access</h1>;
    case 'step_up_required':
      return <StepUpPrompt />;
    case 'ok':
      return (
        <>
          <h1>Users</h1>
          <table>
            <thead>
              <tr>
                <th>Username</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {props.users.map((user) => (
                <tr key={user.id}>
                  <td>{user.username ?? ''}</td>
                  <td>{user.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    default: {
      const exhaustive: never = props;
      return exhaustive;
    }
  }
}

export const getServerSideProps: GetServerSideProps<
  AdminUsersPageProps
> = async (context) => {
  const state = await loadPrivilegedPage(context, ['ADMIN']);
  if (state.kind !== 'ok') {
    return { props: { kind: state.kind } };
  }

  const rows = await listUsersForAdmin();
  return {
    props: {
      kind: 'ok',
      users: rows.map((row) => ({
        id: row.id,
        username: row.username,
        role: row.role,
        createdAt: row.createdAt.toISOString(),
      })),
    },
  };
};
