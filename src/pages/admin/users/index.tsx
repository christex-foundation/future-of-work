import { type GetServerSideProps } from 'next';

import { Default } from '@/layouts/Default';
import { Meta } from '@/layouts/Meta';
import {
  loadPrivilegedPage,
  StepUpPrompt,
  type PrivilegedPageState,
} from '@/sldtp/auth';

import { Login } from '@/features/auth/components/Login';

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
