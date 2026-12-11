// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { FormEvent } from 'react';
import { useRef, useState } from 'react';

import { api } from '@/lib/api';

type ShownError = 'missing_code' | 'invalid_code';

const CODE_LENGTH = 6;

export function StepUpPrompt() {
  const [code, setCode] = useState('');
  const [error, setError] = useState<ShownError>('missing_code');
  const submitting = useRef(false);
  const sending = useRef(false);

  async function sendCode(): Promise<void> {
    if (sending.current) {
      return;
    }
    sending.current = true;
    try {
      await api.post('/api/me/step-up/init');
    } catch {
      // User can press Send code again.
    } finally {
      sending.current = false;
    }
  }

  async function submit(value: string): Promise<void> {
    if (submitting.current) {
      return;
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      setError('missing_code');
      return;
    }

    submitting.current = true;
    try {
      await api.post('/api/me/step-up', { code: trimmed });
      window.location.reload();
    } catch (caught: unknown) {
      const reason = readError(caught);
      setError(reason === 'missing_code' ? 'missing_code' : 'invalid_code');
    } finally {
      submitting.current = false;
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void submit(code);
  }

  function onSendCode(): void {
    void sendCode();
  }

  function onCodeChange(value: string): void {
    setCode(value);
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      setError('missing_code');
      return;
    }
    if (trimmed.length === CODE_LENGTH) {
      void submit(trimmed);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <h1>Enter the emailed code</h1>
      <label htmlFor="emailed-code">Emailed code</label>
      <input
        id="emailed-code"
        type="text"
        value={code}
        autoComplete="one-time-code"
        onChange={(event) => {
          onCodeChange(event.target.value);
        }}
      />
      {error === 'missing_code' ? <p>Enter the code from your email.</p> : null}
      {error === 'invalid_code' ? <p>That code was not accepted.</p> : null}
      <button type="button" onClick={onSendCode}>
        Send code
      </button>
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
