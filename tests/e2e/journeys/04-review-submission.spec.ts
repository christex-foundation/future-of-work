import { expect, test } from '@playwright/test';

import {
  employer2AuthFile,
  employerAuthFile,
  talentAuthFile,
} from '../auth-files';
import { ABSENCE_WATCH_MS, expectNeverVisible } from '../expect-never-visible';
import {
  OTHER_LISTING_TITLE,
  reviewSlug,
  reviewTitle,
  TALENT_NAME,
} from '../listings';

test('employer marks a seeded submission and the talent sees it', async ({
  browser,
}, testInfo) => {
  const slug = reviewSlug(testInfo.parallelIndex);
  const employerContext = await browser.newContext({
    storageState: employerAuthFile,
  });
  const talentContext = await browser.newContext({
    storageState: talentAuthFile,
  });
  const employerPage = await employerContext.newPage();
  const talentPage = await talentContext.newPage();

  try {
    await employerPage.goto(`/earn/dashboard/listings/${slug}/submissions`);
    await employerPage.getByText(TALENT_NAME).first().click();
    await employerPage.getByRole('button', { name: 'Select Winner' }).click();
    await employerPage.getByRole('menuitem', { name: /1st/ }).click();

    await talentPage.goto(`/earn/listing/${slug}`);
    await expect(
      talentPage.getByRole('heading', { name: 'Bounty Won' }),
    ).toBeVisible();
  } finally {
    await employerContext.close();
    await talentContext.close();
  }
});

test('the second employer cannot see the first employer submissions', async ({
  browser,
}, testInfo) => {
  const slug = reviewSlug(testInfo.parallelIndex);
  const context = await browser.newContext({
    storageState: employer2AuthFile,
  });
  const page = await context.newPage();

  try {
    const review = reviewTitle(testInfo.parallelIndex);
    await page.goto(`/earn/dashboard/listings/${slug}/submissions/`);
    await expect(page).toHaveURL(/\/earn\/dashboard\/listings\/?(?:\?.*)?$/);
    await expect(page.getByText(OTHER_LISTING_TITLE).first()).toBeVisible();
    await Promise.all([
      expectNeverVisible(page.getByText(review), ABSENCE_WATCH_MS),
      expectNeverVisible(page.getByText(TALENT_NAME), ABSENCE_WATCH_MS),
    ]);
  } finally {
    await context.close();
  }
});
