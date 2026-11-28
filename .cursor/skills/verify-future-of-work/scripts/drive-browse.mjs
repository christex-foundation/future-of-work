import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';
import mysql from 'mysql2/promise';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(scriptDir, '..');
const port = process.env.VERIFY_PORT || '3000';
const base = `http://127.0.0.1:${port}`;
const title = 'Design the Future of Work Brand Kit';
const slug = 'design-fow-brand-kit';
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const evidenceDir = path.join(skillDir, 'evidence', 'browse-listings', stamp);

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is not set. Source .run/env from drive-browse.sh.');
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
  record(`feature=browse-listings`);
  record(`entry=${base}/earn/all`);

  await page.goto(`${base}/earn/all`, { waitUntil: 'domcontentloaded' });
  const boardHeading = page.getByRole('heading', { name: /own cover/ });
  await boardHeading.waitFor();
  record(`action=open-board heading=${await boardHeading.innerText()}`);

  const listingLink = page.getByRole('link', { name: new RegExp(title) }).first();
  await listingLink.waitFor();
  record(`action=see-seeded-listing name=${title}`);

  await page.screenshot({
    path: path.join(evidenceDir, 'board.png'),
  });
  await writeFile(
    path.join(evidenceDir, 'board.aria.txt'),
    await page.locator('body').ariaSnapshot(),
  );

  await page.getByRole('button', { name: 'Design', exact: true }).click();
  await listingLink.waitFor();
  record('action=filter-category name=Design result=link-still-visible');

  await listingLink.click();
  const listingHeading = page.getByRole('heading', {
    level: 1,
    name: title,
  });
  await listingHeading.waitFor();
  record(`action=open-listing heading=${await listingHeading.innerText()}`);
  record(`result-url=${page.url()}`);

  await page.screenshot({
    path: path.join(evidenceDir, 'listing.png'),
  });
  await writeFile(
    path.join(evidenceDir, 'listing.aria.txt'),
    await page.locator('body').ariaSnapshot(),
  );
} finally {
  await browser.close();
}

const apiUrl = `${base}/api/listings?context=all&tab=all&category=Design&status=open&sortBy=Date&order=asc`;
const apiResponse = await fetch(apiUrl);
const apiBody = await apiResponse.json();
await writeFile(
  path.join(evidenceDir, 'listings.json'),
  `${JSON.stringify(apiBody, null, 2)}\n`,
);
const apiHit = Array.isArray(apiBody) && apiBody.some((row) => row.slug === slug);
record(`api=GET ${apiUrl} status=${apiResponse.status} containsSlug=${apiHit}`);

const url = new URL(databaseUrl);
const connection = await mysql.createConnection({
  host: url.hostname,
  port: url.port ? Number(url.port) : 3306,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: url.pathname.replace(/^\//, ''),
});

try {
  const [rows] = await connection.query(
    'SELECT id, slug, title, status, isPublished, type FROM Bounties WHERE slug = ?',
    [slug],
  );
  await writeFile(
    path.join(evidenceDir, 'bounty-row.json'),
    `${JSON.stringify(rows, null, 2)}\n`,
  );
  const row = Array.isArray(rows) ? rows[0] : undefined;
  record(
    `db slug=${row?.slug ?? 'missing'} title=${row?.title ?? 'missing'} status=${row?.status ?? 'missing'} isPublished=${row?.isPublished ?? 'missing'} type=${row?.type ?? 'missing'}`,
  );
} finally {
  await connection.end();
}

record(`evidence=${evidenceDir}`);
await writeFile(path.join(evidenceDir, 'report.txt'), `${lines.join('\n')}\n`);

if (!apiHit) {
  process.exit(1);
}
