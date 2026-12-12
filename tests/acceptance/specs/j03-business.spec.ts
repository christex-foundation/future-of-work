// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J3 Business create, invite and switch. F-04, F-05, F-22.
import { journey } from '../support/ac';
import { getCapturedMail, mailCaptureSecret } from '../support/captured-mail';
import { runTag, SEED } from '../support/data';
import { expect, test } from '../support/fixtures';

interface UserSponsorRow {
  readonly sponsorId: string;
  readonly sponsor: {
    readonly id: string;
    readonly name: string;
    readonly slug: string;
  };
}

interface Me {
  readonly currentSponsorId: string | null;
  readonly currentSponsor: {
    readonly id: string;
    readonly name: string;
    readonly slug: string;
  } | null;
}

test.describe('J3 business create, invite, switch', { tag: ['@J3'] }, () => {
  test(`${journey(3)} the business sign-up page renders`, {
    tag: ['@public'],
  }, async ({ page }) => {
    const response = await page.goto('/earn/new/sponsor');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expect(
      page.locator('form, input, [role="form"]').first(),
    ).toBeVisible();
  });

  test(`${journey(3)} the business member reaches their dashboard and sees QA Sponsor Alpha`, async ({
    businessPage,
  }) => {
    await businessPage.goto('/earn/dashboard/listings');
    await expect(
      businessPage.getByRole('button', { name: 'Create new listing' }),
    ).toBeVisible();
    const response = await businessPage.request.get('/api/user-sponsors');
    expect(response.status()).toBe(200);
    const payload = JSON.stringify(await response.json());
    expect(payload).toContain(SEED.sponsorAlpha.name);
  });

  test(`${journey(3)} a business name and slug are checked for uniqueness before create`, async ({
    businessPage,
  }) => {
    const tag = runTag();
    const free = await businessPage.request.get(
      `/api/sponsors/check-name?name=${encodeURIComponent(tag)}`,
    );
    expect(free.status()).toBe(200);
    expect(await free.json()).toMatchObject({ available: true });
    const taken = await businessPage.request.get(
      `/api/sponsors/check-slug?slug=${SEED.sponsorAlpha.slug}`,
    );
    expect(taken.status()).toBe(200);
    expect(await taken.json()).toMatchObject({ available: false });
  });

  test(`${journey(3)} a member invites a colleague by email and the invite is captured`, async ({
    businessPage,
  }) => {
    const email = `${runTag()}@example.com`;
    const response = await businessPage.request.post(
      '/api/sponsor-dashboard/members/invite',
      { data: { email, memberType: 'MEMBER' } },
    );
    expect([200, 201]).toContain(response.status());

    const secret = mailCaptureSecret();
    test.skip(
      secret.length === 0,
      'blocked: set MAIL_CAPTURE_SECRET to read captured staging mail',
    );
    const captured = await getCapturedMail(businessPage.request, email);
    expect(captured.status()).toBe(200);
    const body = (await captured.json()) as {
      messages: ReadonlyArray<{
        to: string;
        template: string;
      }>;
    };
    expect(
      body.messages.some(
        (message) => message.to === email && message.template === 'team-invite',
      ),
      'captured team-invite for the invited address',
    ).toBe(true);
  });

  test('the invited colleague accepts after signing in and is a member', async () => {
    test.skip(
      true,
      'skipped: invitee is a synthetic @example.com address; no Privy test login exists to accept',
    );
  });

  test(`${journey(3)} a user in two businesses switches and the dashboard shows one business`, async ({
    businessPage,
  }) => {
    const listed = (await (
      await businessPage.request.get('/api/user-sponsors')
    ).json()) as UserSponsorRow[];
    const alpha = listed.find(
      (row) => row.sponsor.name === SEED.sponsorAlpha.name,
    );
    const beta = listed.find(
      (row) => row.sponsor.name === SEED.sponsorBeta.name,
    );
    expect(alpha, 'Alpha membership').toBeDefined();
    expect(beta, 'Beta membership').toBeDefined();
    const alphaId = alpha?.sponsorId ?? '';
    const betaId = beta?.sponsorId ?? '';

    const readMe = async (): Promise<Me> =>
      (await (await businessPage.request.get('/api/user')).json()) as Me;

    if ((await readMe()).currentSponsor?.name !== SEED.sponsorAlpha.name) {
      const toAlpha = await businessPage.request.post('/api/user/update', {
        data: { currentSponsorId: alphaId },
      });
      expect(toAlpha.status()).toBe(200);
    }
    expect((await readMe()).currentSponsor?.name).toBe(SEED.sponsorAlpha.name);

    try {
      const switched = await businessPage.request.post('/api/user/update', {
        data: { currentSponsorId: betaId },
      });
      expect(switched.status()).toBe(200);
      expect((await readMe()).currentSponsor?.name).toBe(SEED.sponsorBeta.name);

      await businessPage.goto('/earn/dashboard/listings');
      await expect(
        businessPage.getByText(SEED.sponsorBeta.name).first(),
      ).toBeVisible();
    } finally {
      await businessPage.request.post('/api/user/update', {
        data: { currentSponsorId: alphaId },
      });
    }
  });
});
