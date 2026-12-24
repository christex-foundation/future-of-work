// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ENV_KEYS = [
  'APP_ENV',
  'NEXT_PUBLIC_SITE_URL',
  'VERCEL_URL',
  'VERCEL_BRANCH_URL',
  'AGENT_EMAIL_DOMAIN',
] as const;

const original: Record<(typeof ENV_KEYS)[number], string | undefined> = {
  APP_ENV: process.env.APP_ENV,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  VERCEL_URL: process.env.VERCEL_URL,
  VERCEL_BRANCH_URL: process.env.VERCEL_BRANCH_URL,
  AGENT_EMAIL_DOMAIN: process.env.AGENT_EMAIL_DOMAIN,
};

function restoreEnv(): void {
  for (const key of ENV_KEYS) {
    const value = original[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

beforeEach(() => {
  vi.resetModules();
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
});

afterEach(() => {
  restoreEnv();
});

describe('teamInviteUrl', () => {
  it('[AC:#242/I242-21] builds the invite link from NEXT_PUBLIC_SITE_URL, not preview hosts', async () => {
    process.env.APP_ENV = 'preview';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://app.example.com';
    process.env.VERCEL_URL = 'preview.example.com';
    process.env.VERCEL_BRANCH_URL = 'branch.preview.example.com';
    process.env.AGENT_EMAIL_DOMAIN = 'agents.example.com';

    const { teamInviteUrl } = await import('./team-invite-url');

    expect(teamInviteUrl('token-1')).toBe(
      'https://app.example.com/earn/signup?invite=token-1',
    );
    expect(teamInviteUrl('token-1')).not.toContain('preview.example.com');
    expect(teamInviteUrl('token-1')).not.toContain(
      'branch.preview.example.com',
    );

    const repoRoot = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../../../..',
    );
    const inviteRoute = readFileSync(
      path.join(repoRoot, 'src/pages/api/sponsor-dashboard/members/invite.ts'),
      'utf8',
    );
    expect(inviteRoute).toMatch(/teamInviteUrl\(token\)/);
    expect(inviteRoute).not.toMatch(/getURL\(\)/);
  });
});
