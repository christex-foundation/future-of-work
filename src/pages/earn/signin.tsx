import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { LoginLazy as Login } from '@/features/auth/components/login-lazy';
import { omitUndefined } from '@/utils/omit-undefined';

export default function SigninPage() {
  const [redirectPath, setRedirectPath] = useState<string | undefined>(
    undefined,
  );

  useEffect(() => {
    const savedPath = window.localStorage.getItem('loginRedirectPath');
    if (savedPath) {
      setTimeout(() => {
        setRedirectPath(savedPath);
        window.localStorage.removeItem('loginRedirectPath');
      }, 0);
    }

    toast.error('There was an error. You need to sign in again.');
  }, []);

  return (
    <Login
      isOpen={true}
      onClose={() => {}}
      {...omitUndefined({ redirectTo: redirectPath })}
    />
  );
}
