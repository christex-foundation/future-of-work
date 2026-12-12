// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { EmailCodeResendControl } from './components/email-code-resend-control';
import {
  EMAIL_CODE_RESEND_COOLDOWN_MS,
  EMAIL_CODE_RESEND_FAILED_MESSAGE,
  INVALID_EMAIL_CODE_MESSAGE,
  emailCodeResendRemainingSeconds,
  requestEmailCodeResend,
} from './email-code-resend';

describe('email-code resend', () => {
  it('[AC:#242/I242-5] shows Resend after an invalid code, calls resend, and cooldown disables it', async () => {
    const sendCode = vi.fn().mockResolvedValue(undefined);
    const hidden = renderToStaticMarkup(
      createElement(EmailCodeResendControl, {
        emailError: '',
        remainingSeconds: 0,
        sending: false,
        onResend: () => {},
      }),
    );
    expect(hidden).toBe('');

    const afterInvalid = renderToStaticMarkup(
      createElement('div', null, [
        createElement('p', { key: 'error' }, INVALID_EMAIL_CODE_MESSAGE),
        createElement(EmailCodeResendControl, {
          key: 'resend',
          emailError: INVALID_EMAIL_CODE_MESSAGE,
          remainingSeconds: 0,
          sending: false,
          onResend: () => {},
        }),
      ]),
    );
    expect(afterInvalid).toContain(INVALID_EMAIL_CODE_MESSAGE);
    expect(afterInvalid).toContain('type="button"');
    expect(afterInvalid).toContain('>Resend</button>');
    expect(afterInvalid).not.toContain('disabled=""');

    const cooling = renderToStaticMarkup(
      createElement(EmailCodeResendControl, {
        emailError: INVALID_EMAIL_CODE_MESSAGE,
        remainingSeconds: 30,
        sending: false,
        onResend: () => {},
      }),
    );
    expect(cooling).toContain('disabled=""');
    expect(cooling).toContain('>Resend in 30s</button>');

    const first = await requestEmailCodeResend({
      email: 'talent@example.com',
      nowMs: 1_000,
      lastSentAtMs: null,
      sendCode,
    });
    expect(first).toEqual({ status: 'started', lastSentAtMs: 1_000 });
    expect(sendCode).toHaveBeenCalledWith({ email: 'talent@example.com' });

    const second = await requestEmailCodeResend({
      email: 'talent@example.com',
      nowMs: 1_000 + EMAIL_CODE_RESEND_COOLDOWN_MS - 1,
      lastSentAtMs: 1_000,
      sendCode,
    });
    expect(second).toEqual({ status: 'cooldown' });
    expect(sendCode).toHaveBeenCalledTimes(1);
    expect(emailCodeResendRemainingSeconds(1_000, 1_000)).toBe(30);
  });

  it('shows an inline error when resend sendCode fails and keeps Resend enabled', async () => {
    const sendCode = vi.fn().mockRejectedValue(new Error('send failed'));
    const result = await requestEmailCodeResend({
      email: 'talent@example.com',
      nowMs: 1_000,
      lastSentAtMs: null,
      sendCode,
    });
    expect(result).toEqual({ status: 'failed' });
    expect(sendCode).toHaveBeenCalledWith({ email: 'talent@example.com' });

    const retry = await requestEmailCodeResend({
      email: 'talent@example.com',
      nowMs: 1_001,
      lastSentAtMs: null,
      sendCode,
    });
    expect(retry).toEqual({ status: 'failed' });
    expect(sendCode).toHaveBeenCalledTimes(2);

    const html = renderToStaticMarkup(
      createElement('div', null, [
        createElement('p', { key: 'error' }, EMAIL_CODE_RESEND_FAILED_MESSAGE),
        createElement(EmailCodeResendControl, {
          key: 'resend',
          emailError: EMAIL_CODE_RESEND_FAILED_MESSAGE,
          remainingSeconds: 0,
          sending: false,
          onResend: () => {},
        }),
      ]),
    );
    expect(html).toContain(EMAIL_CODE_RESEND_FAILED_MESSAGE);
    expect(html).toContain('>Resend</button>');
    expect(html).not.toContain('disabled=""');
  });
});
