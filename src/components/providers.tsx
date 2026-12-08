import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useState } from 'react';

import { ExternalLinkDialogProvider } from '@/components/shared/ExternalLinkDialogProvider';
import { AuthFacadeProvider } from '@/features/auth/auth-facade-provider';

export default function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <ExternalLinkDialogProvider>
        <AuthFacadeProvider>{children}</AuthFacadeProvider>
      </ExternalLinkDialogProvider>
    </QueryClientProvider>
  );
}
