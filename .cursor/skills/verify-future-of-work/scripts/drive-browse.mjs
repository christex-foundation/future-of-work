// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(scriptDir, '..');

async function loadChromium() {
  try {
    const playwright = await import('playwright');
    return playwright.chromium;
  } catch (error) {
    const entry = process.env.PLAYWRIGHT_ENTRY;
    if (!entry) throw error;
    const playwright = await import(pathToFileURL(entry).href);
    return playwright.chromium;
  }
}

const chromium = await loadChromium();
const port = process.env.VERIFY_PORT || '3000';
const base = `http://127.0.0.1:${port}`;
const title = 'QA open bounty';
const hiddenTitle = 'QA bounty with winners announced';
const slug = 'qa-open-bounty';
const stamp = new Date()
  .toISOString()
  .replace(/[-:]/g, '')
  .replace(/\.\d+Z$/, 'Z');
const evidenceDir = path.join(skillDir, 'evidence', 'browse-listings', stamp);

if (!process.env.DATABASE_URL) {
  console.error(
    'DATABASE_URL is not set. Source .run/env from drive-browse.sh.',
  );
  process.exit(1);
}

await mkdir(evidenceDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(60_000);

const lines = [];
function record(line) {
  lines.push(line);
  console.log(line);
}

try {
  record('feature=browse-listings');
  record(`entry=${base}/earn/all`);

  await page.goto(`${base}/earn/all`, { waitUntil: 'domcontentloaded' });
  const boardHeading = page.getByRole('heading', { name: /own cover/ });
  await boardHeading.waitFor();
  record(`action=open-board heading=${await boardHeading.textContent()}`);

  const listingLink = page.locator(`a[href="/earn/listing/${slug}"]`).first();
  await listingLink.waitFor();
  const hiddenCount = await page
    .getByRole('link', { name: hiddenTitle, exact: true })
    .count();
  record(
    `action=see-seeded-listing name=${title} hiddenCompleted=${hiddenCount}`,
  );
  if (hiddenCount !== 0) {
    throw new Error(`hiddenCompleted=${hiddenCount}, expected 0`);
  }

  await page.screenshot({ path: path.join(evidenceDir, 'board.png') });
  await writeFile(
    path.join(evidenceDir, 'board.aria.txt'),
    await page.locator('body').ariaSnapshot(),
  );

  await page.getByRole('button', { name: 'Development', exact: true }).click();
  await listingLink.waitFor();
  record('action=filter-category name=Development result=link-still-visible');

  await listingLink.click();
  const listingHeading = page.getByRole('heading', {
    level: 1,
    name: title,
    exact: true,
  });
  await listingHeading.waitFor();
  record(`action=open-listing heading=${await listingHeading.textContent()}`);
  record(`result-url=${page.url()}`);
  if (!page.url().includes(`/earn/listing/${slug}`)) {
    throw new Error(`opened ${page.url()}, expected /earn/listing/${slug}`);
  }

  await page.screenshot({ path: path.join(evidenceDir, 'listing.png') });
  await writeFile(
    path.join(evidenceDir, 'listing.aria.txt'),
    await page.locator('body').ariaSnapshot(),
  );
} finally {
  await browser.close();
}

const apiUrl = `${base}/api/listings?context=all&tab=all&category=Development&status=open&sortBy=Date&order=asc`;
const apiResponse = await fetch(apiUrl);
const apiBody = await apiResponse.json();
await writeFile(
  path.join(evidenceDir, 'listings.json'),
  `${JSON.stringify(apiBody, null, 2)}\n`,
);
const apiHit =
  Array.isArray(apiBody) && apiBody.some((row) => row.slug === slug);
record(`api=GET ${apiUrl} status=${apiResponse.status} containsSlug=${apiHit}`);

const rowJson = execFileSync(
  'node',
  [
    '--experimental-strip-types',
    '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
    path.join(skillDir, 'scripts', 'db.mjs'),
    'row',
    slug,
  ],
  { encoding: 'utf8', env: process.env },
);
await writeFile(path.join(evidenceDir, 'bounty-row.json'), rowJson);
const bounty = JSON.parse(rowJson);
record(
  `db slug=${bounty?.slug ?? 'missing'} title=${bounty?.title ?? 'missing'} status=${bounty?.status ?? 'missing'} isPublished=${bounty?.isPublished ?? 'missing'} type=${bounty?.type ?? 'missing'}`,
);

record(`evidence=${evidenceDir}`);
await writeFile(path.join(evidenceDir, 'report.txt'), `${lines.join('\n')}\n`);

if (
  !apiHit ||
  bounty?.slug !== slug ||
  bounty?.status !== 'OPEN' ||
  bounty?.isPublished !== true ||
  bounty?.type !== 'bounty'
) {
  process.exit(1);
}
