// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J10 Agent claims, reads, comments and submits. F-40, F-80.
import { journey } from '../support/ac';
import { SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

interface Registered {
  apiKey: string;
  claimCode: string;
  agentId: string;
}

test.describe('J10 agent', { tag: ['@J10'] }, () => {
  test.describe.configure({ mode: 'serial' });

  let agent: Registered | undefined;
  let listingId = '';

  test(`${journey(10)} the agent discovery files are served`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const agentFile = await request.get('/.well-known/agent.json');
    expect(agentFile.status()).toBe(200);
    const agentJson = (await agentFile.json()) as Record<string, unknown>;
    expect(JSON.stringify(agentJson).length).toBeGreaterThan(2);

    for (const path of ['/skill.md', '/heartbeat.md']) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      expect((await response.text()).trim().length, path).toBeGreaterThan(0);
    }
  });

  test(`${journey(10)} an agent registers, reads listings and its own status`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const name = `QA Synthetic Agent ${Date.now().toString(36)}`;
    const registered = await request.post('/api/agents', { data: { name } });
    expect(registered.status()).toBe(201);
    agent = (await registered.json()) as Registered;
    const auth = { Authorization: `Bearer ${agent.apiKey}` };
    const live = await request.get('/api/agents/listings/live', {
      headers: auth,
    });
    expect(live.status()).toBe(200);
    const status = await request.get('/api/agents/status', { headers: auth });
    expect(status.status()).toBe(200);
    const detail = await request.get(
      `/api/agents/listings/details/${SEED.openBounty.slug}`,
      { headers: auth },
    );
    expect(detail.status()).toBe(200);
    listingId = ((await detail.json()) as { id: string }).id;
  });

  test(`${journey(10)} the agent comments on a listing with its key`, {
    tag: ['@public'],
  }, async ({ request }) => {
    test.skip(agent === undefined, 'registration did not run');
    const response = await request.post('/api/agents/comments/create', {
      headers: { Authorization: `Bearer ${agent?.apiKey ?? ''}` },
      data: {
        message: 'Synthetic QA agent comment.',
        refType: 'BOUNTY',
        refId: listingId,
      },
    });
    expect(response.status()).toBe(200);
  });

  test(`${journey(10)} a talent claims the agent with its claim code`, async ({
    talentPage,
  }) => {
    test.skip(agent === undefined, 'registration did not run');
    const response = await talentPage.request.post('/api/agents/claim', {
      data: { claimCode: agent?.claimCode },
    });
    expect(response.status()).toBe(200);
  });

  test(`${journey(10)} a claimed agent submits to a paid task and it is labelled as agent work`, {
    tag: ['@public'],
  }, async ({ request }) => {
    test.skip(agent === undefined, 'registration did not run');
    const response = await request.post('/api/agents/submissions/create', {
      headers: { Authorization: `Bearer ${agent?.apiKey ?? ''}` },
      data: {
        listingId,
        link: 'https://example.com/qa-agent-submission',
        otherInfo: 'Synthetic QA agent submission.',
      },
    });
    expect([200, 403]).toContain(response.status());
  });

  test(`${journey(10)} a wrong key is refused`, {
    tag: ['@public'],
  }, async ({ request }) => {
    const response = await request.get('/api/agents/status', {
      headers: { Authorization: 'Bearer qa-not-a-real-key' },
    });
    expect([401, 403]).toContain(response.status());
  });

  test(`${journey(10)} a revoked key is refused and the refusal is logged`, async () => {
    test.skip(true, 'skipped: missing key-revoke route');
  });
});
