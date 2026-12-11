// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { GetServerSideProps } from 'next';

import { Login } from '@/features/auth/components/Login';
import { Default } from '@/layouts/Default';
import { Meta } from '@/layouts/Meta';
import type { PrivilegedPageState } from '@/sldtp/auth';
import { loadPrivilegedPage } from '@/sldtp/auth';
import { StepUpPrompt } from '@/sldtp/auth/components/StepUpPrompt';

type AdminUsersPageProps = {
  readonly kind: PrivilegedPageState['kind'];
};

export default function AdminUsersPage({ kind }: AdminUsersPageProps) {
  return (
    <Default
      meta={
        <Meta
          title={kind === 'ok' ? 'Users' : 'Future of Work'}
          description="Future of Work"
          noIndex
        />
      }
    >
      <AdminUsersBody kind={kind} />
    </Default>
  );
}

function AdminUsersBody({ kind }: AdminUsersPageProps) {
  switch (kind) {
    case 'unauthenticated':
      return <Login isOpen onClose={() => undefined} />;
    case 'forbidden':
      return <h1>You do not have access</h1>;
    case 'step_up_required':
      return <StepUpPrompt />;
    case 'ok':
      return <h1>Users</h1>;
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

export const getServerSideProps: GetServerSideProps<
  AdminUsersPageProps
> = async (context) => {
  const state = await loadPrivilegedPage(context, ['ADMIN']);
  return { props: { kind: state.kind } };
};
