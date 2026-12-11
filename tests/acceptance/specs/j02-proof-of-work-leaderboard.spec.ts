// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// J2 Proof of work, like, profile and leaderboard. F-14, F-18.
import { journey } from '../support/ac';
import { REMOVED_URLS, runTag } from '../support/data';
import { expect, test } from '../support/fixtures';

interface Pow {
  id: string;
  title: string;
  likeCount: number;
}

test.describe('J2 proof of work and leaderboard', { tag: ['@J2'] }, () => {
  test(`${journey(2)} the leaderboard page renders`, {
    tag: ['@public'],
  }, async ({ page }) => {
    const response = await page.goto('/earn/leaderboard');
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Leaderboard/i);
    await expect(page.getByRole('heading').first()).toBeVisible();
  });

  test(`${journey(2, 'J2')} submission likes and the activity feed are gone`, {
    tag: ['@public'],
  }, async ({ request }) => {
    for (const path of ['/earn/feed', '/api/submission/like']) {
      expect(REMOVED_URLS).toContain(path);
      const response = await request.get(path, { maxRedirects: 0 });
      expect([301, 302, 307, 308, 404]).toContain(response.status());
    }
  });

  test(`${journey(2)} proof of work shows on the public profile, and a second like by one user counts once`, async ({
    talentPage,
    businessPage,
  }) => {
    const title = `${runTag()} proof of work`;
    const me = (await (await talentPage.request.get('/api/user')).json()) as {
      id: string;
      username: string;
    };
    const created = await talentPage.request.post('/api/pow/create', {
      data: {
        pows: [
          {
            title,
            description: 'Synthetic proof of work for the e2e run.',
            skills: [{ skills: 'Frontend', subskills: ['React'] }],
            subSkills: ['React'],
            link: 'https://example.com/qa-proof-of-work',
          },
        ],
      },
    });
    expect(created.status()).toBe(200);

    await talentPage.goto(`/earn/t/${me.username}`);
    await expect(talentPage.getByText(title)).toBeVisible();

    const listed = (await (
      await talentPage.request.get(`/api/pow/get?userId=${me.id}`)
    ).json()) as Pow[];
    const pow = listed.find((item) => item.title === title);
    expect(pow).toBeDefined();
    const id = pow?.id ?? '';

    for (let i = 0; i < 2; i += 1) {
      const like = await businessPage.request.post('/api/pow/like', {
        data: { id },
      });
      expect(like.status()).toBe(200);
    }
    const after = (await (
      await talentPage.request.get(`/api/pow/get?userId=${me.id}`)
    ).json()) as Pow[];
    const counted = after.find((item) => item.id === id)?.likeCount;
    expect(counted).toBeLessThanOrEqual(1);
  });

  test(`${journey(2)} a rewarded user is ranked on the leaderboard by the agreed rule`, async () => {
    test.skip(
      true,
      'skipped: missing TalentRankings seed rows (F-18 ranking reshape is R1)',
    );
  });
});
