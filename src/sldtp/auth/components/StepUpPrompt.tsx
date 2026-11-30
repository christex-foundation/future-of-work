import { type FormEvent, useEffect, useState } from 'react';

import { api } from '@/lib/api';

type ShownError = 'missing_code' | 'invalid_code';

export function StepUpPrompt() {
  const [code, setCode] = useState('');
  const [error, setError] = useState<ShownError | null>(null);

  useEffect(() => {
    let ignore = false;
    const sendCode = async (): Promise<void> => {
      try {
        await api.post('/api/me/step-up/init');
      } catch {
        if (ignore) {
          return;
        }
      }
    };
    void sendCode();
    return () => {
      ignore = true;
    };
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    try {
      await api.post('/api/me/step-up', { code });
      window.location.reload();
    } catch (caught: unknown) {
      const reason = readError(caught);
      if (reason === 'missing_code') {
        setError('missing_code');
        return;
      }
      if (reason === 'invalid_code') {
        setError('invalid_code');
      }
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void onSubmit(event);
      }}
    >
      <h1>Enter the emailed code</h1>
      <label htmlFor="emailed-code">Emailed code</label>
      <input
        id="emailed-code"
        type="text"
        value={code}
        autoComplete="one-time-code"
        onChange={(event) => {
          setCode(event.target.value);
        }}
      />
      {error === 'missing_code' ? <p>Enter the code from your email.</p> : null}
      {error === 'invalid_code' ? <p>That code was not accepted.</p> : null}
      <button type="submit">Continue</button>
    </form>
  );
}

function readError(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return null;
  }
  const response = error.response;
  if (
    typeof response !== 'object' ||
    response === null ||
    !('data' in response)
  ) {
    return null;
  }
  const data = response.data;
  if (typeof data !== 'object' || data === null || !('error' in data)) {
    return null;
  }
  return typeof data.error === 'string' ? data.error : null;
}
