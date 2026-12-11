// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  QA_PUBLISHED_LISTING_PATH,
  QA_PUBLISHED_LISTING_SLUG,
} from '../../scripts/qa-published-listing.mjs';
import {
  JOB_DETAIL,
  TABLE,
  assertApiP95,
  assertFirstView,
  assertNav,
  assertOrigins,
  displayOrigins,
  evaluateAggregate,
  originHosts,
  limits,
  lhciAssertions,
  percentile,
  redactOrigin,
  resolvePath,
  resourceKind,
} from '../../scripts/staging-perf/budget.mjs';
import type { Resource } from '../../scripts/staging-perf/budget.mjs';
import { buildLhciConfig } from '../../scripts/staging-perf/write-lhci-config.mjs';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const resource = (over: Partial<Resource>): Resource => ({
  url: 'https://app.example.invalid/x',
  type: 'Document',
  mime: 'text/html',
  transferSize: 1024,
  startedBeforeLoad: true,
  responseBeforeLoad: true,
  ...over,
});

describe('assertFirstView', () => {
  it('passes under 220 KiB with HTML CSS and font caps', () => {
    const { misses, buckets } = assertFirstView(
      [
        resource({ transferSize: 10 * 1024 }),
        resource({
          type: 'Stylesheet',
          mime: 'text/css',
          url: 'https://app.example.invalid/a.css',
          transferSize: 8 * 1024,
        }),
        resource({
          type: 'Font',
          mime: 'font/woff2',
          url: 'https://app.example.invalid/a.woff2',
          transferSize: 20 * 1024,
        }),
        resource({
          type: 'Script',
          mime: 'application/javascript',
          url: 'https://app.example.invalid/a.js',
          transferSize: 30 * 1024,
        }),
        resource({
          type: 'Image',
          mime: 'image/avif',
          url: 'https://app.example.invalid/a.avif',
          transferSize: 12 * 1024,
        }),
      ],
      TABLE.bytes,
    );
    expect(buckets.critical).toBeLessThanOrEqual(TABLE.bytes.critical);
    expect(misses).toEqual([]);
  });

  it('fails over 220 KiB', () => {
    const { misses } = assertFirstView(
      [resource({ transferSize: 221 * 1024 })],
      TABLE.bytes,
    );
    expect(misses.some((row) => row.startsWith('critical '))).toBe(true);
  });

  it('fails HTML CSS and font caps', () => {
    expect(
      assertFirstView(
        [resource({ transferSize: 41 * 1024 })],
        TABLE.bytes,
      ).misses.some((row) => row.startsWith('html ')),
    ).toBe(true);
    expect(
      assertFirstView(
        [
          resource({
            type: 'Stylesheet',
            mime: 'text/css',
            url: 'https://app.example.invalid/a.css',
            transferSize: 31 * 1024,
          }),
        ],
        TABLE.bytes,
      ).misses.some((row) => row.startsWith('css ')),
    ).toBe(true);
    expect(
      assertFirstView(
        [
          resource({
            type: 'Font',
            mime: 'font/woff2',
            url: 'https://app.example.invalid/a.woff2',
            transferSize: 91 * 1024,
          }),
        ],
        TABLE.bytes,
      ).misses.some((row) => row.startsWith('fonts ')),
    ).toBe(true);
  });

  it('fails a non-woff2 font', () => {
    const { misses } = assertFirstView(
      [
        resource({
          type: 'Font',
          mime: 'font/ttf',
          url: 'https://app.example.invalid/a.ttf',
          transferSize: 1024,
        }),
      ],
      TABLE.bytes,
    );
    expect(misses).toContain('font not woff2');
  });
});

describe('originHosts', () => {
  it('skips unparsable URLs', () => {
    expect(
      originHosts([
        'https://app.example.invalid/a',
        'not a url',
        'data:text/plain,x',
        'https://app.example.invalid/b',
      ]),
    ).toEqual(['app.example.invalid']);
  });
});

describe('assertOrigins', () => {
  it('passes staging plus Cloudinary', () => {
    const hosts = ['app.example.invalid', 'res.cloudinary.com'];
    expect(assertOrigins(hosts, 'app.example.invalid')).toEqual([]);
    expect(displayOrigins(hosts, 'app.example.invalid')).toEqual([
      '[staging]',
      'res.cloudinary.com',
    ]);
  });

  it('fails three origins', () => {
    const misses = assertOrigins(
      ['app.example.invalid', 'res.cloudinary.com', 'cdn.example.invalid'],
      'app.example.invalid',
    );
    expect(misses.some((row) => row.startsWith('origins '))).toBe(true);
  });
});

describe('assertNav', () => {
  it('excludes images from navigation bytes', () => {
    const { bytes, misses } = assertNav(
      [
        resource({
          type: 'Script',
          mime: 'application/javascript',
          transferSize: 4 * 1024,
          afterMark: true,
        }),
        resource({
          type: 'Image',
          mime: 'image/avif',
          transferSize: 50 * 1024,
          afterMark: true,
        }),
      ],
      TABLE.bytes.nav,
    );
    expect(bytes).toBe(4 * 1024);
    expect(misses).toEqual([]);
    expect(
      resourceKind({ type: 'Image', mime: 'image/avif', url: '/a.avif' }),
    ).toBe('image');
  });
});

describe('percentile', () => {
  it('returns p95 of one sample', () => {
    expect(percentile([400], 95)).toBe(400);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
  });
});

describe('assertApiP95', () => {
  it('fails when there are no samples', () => {
    expect(assertApiP95([], 500).misses).toEqual(['api-p95 no samples']);
    expect(assertApiP95([400], 500).misses).toEqual([]);
    expect(assertApiP95([600], 500).misses[0]).toMatch(/^api-p95 /);
  });
});

describe('limits', () => {
  it('sets byte and ms caps to 1 when impossible', () => {
    const cap = limits(true);
    expect(cap.bytes.critical).toBe(1);
    expect(cap.times.ttfbMs).toBe(1);
    expect(cap.times.apiP95Ms).toBe(1);
    expect(
      lhciAssertions('slow4g', true)['largest-contentful-paint'][1]
        .maxNumericValue,
    ).toBe(1);
  });
});

describe('redactOrigin', () => {
  it('replaces the staging origin and host', () => {
    const text = redactOrigin(
      'fetch https://app.example.invalid/earn/jobs host app.example.invalid',
      'https://app.example.invalid',
    );
    expect(text).toBe('fetch [staging]/earn/jobs host [staging]');
    expect(text).not.toContain('app.example.invalid');
  });
});

describe('qa published listing', () => {
  it('is the path both seed and staging-perf import', () => {
    expect(QA_PUBLISHED_LISTING_PATH).toBe(
      `/earn/listing/${QA_PUBLISHED_LISTING_SLUG}`,
    );
    expect(resolvePath(JOB_DETAIL, QA_PUBLISHED_LISTING_PATH)).toBe(
      QA_PUBLISHED_LISTING_PATH,
    );
    const seed = fs.readFileSync(path.join(repoRoot, 'prisma/seed.ts'), 'utf8');
    const write = fs.readFileSync(
      path.join(repoRoot, 'scripts/staging-perf/write-lhci-config.mjs'),
      'utf8',
    );
    const run = fs.readFileSync(
      path.join(repoRoot, 'scripts/staging-perf/run.mjs'),
      'utf8',
    );
    expect(seed).toContain("from '../scripts/qa-published-listing.mjs'");
    expect(write).toContain('QA_PUBLISHED_LISTING_PATH');
    expect(write).not.toContain('/earn/jobs');
    expect(run).not.toContain('no listing href on /earn/jobs');
    expect(run).not.toContain('a[href^="/earn/listing/"]');
  });
});

describe('staging-perf.yml', () => {
  it('runs after Tick on develop and checks out that SHA', () => {
    const yaml = fs.readFileSync(
      path.join(repoRoot, '.github/workflows/staging-perf.yml'),
      'utf8',
    );
    expect(yaml).toContain('workflow_run:');
    expect(yaml).toContain('- Tick');
    expect(yaml).toContain('github.event.workflow_run.head_sha || github.sha');
    expect(yaml).toContain(
      "github.event_name == 'workflow_dispatch' || github.event.workflow_run.conclusion == 'success'",
    );
    expect(yaml).not.toContain('deployment_status');
    expect(yaml).not.toContain('github.event.deployment.ref');
  });
});

describe('evaluateAggregate', () => {
  it('skips an event that is not dispatch or Tick workflow_run', () => {
    expect(
      evaluateAggregate({
        eventName: 'pull_request',
        state: '',
        environment: '',
        deployRef: '',
        lighthouse: 'skipped',
        playwright: 'skipped',
      }),
    ).toMatchObject({ ok: true, skip: true });
  });

  it('fails when a required child skipped after Tick', () => {
    expect(
      evaluateAggregate({
        eventName: 'workflow_run',
        state: '',
        environment: '',
        deployRef: '',
        lighthouse: 'skipped',
        playwright: 'success',
      }),
    ).toMatchObject({
      ok: false,
      reason: 'lighthouse is skipped, required success',
    });
  });

  it('measures workflow_dispatch', () => {
    expect(
      evaluateAggregate({
        eventName: 'workflow_dispatch',
        state: '',
        environment: '',
        deployRef: '',
        lighthouse: 'success',
        playwright: 'success',
      }),
    ).toMatchObject({ ok: true, skip: false, reason: 'ok' });
  });
});

describe('buildLhciConfig', () => {
  it('keeps the secret out of snapshots that tests compare', () => {
    const config = buildLhciConfig({
      origin: 'https://app.example.invalid',
      paths: ['/'],
      profile: 'slow4g',
      extraHeaders: {},
      outputDir: '/tmp/lhci-out',
      impossible: false,
    });
    expect(config.ci.collect.numberOfRuns).toBe(3);
    expect(config.ci.collect.settings.formFactor).toBe('mobile');
    expect(config.ci.upload.target).toBe('filesystem');
    expect(JSON.stringify(config)).not.toContain('x-vercel-protection-bypass');
  });
});

describe('run.mjs cli', () => {
  it('fails when STAGING_URL is unset', () => {
    const result = spawnSync(
      process.execPath,
      [path.join(repoRoot, 'scripts/staging-perf/run.mjs')],
      {
        encoding: 'utf8',
        env: { ...process.env, STAGING_URL: '' },
      },
    );
    expect(result.status).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toContain('STAGING_URL unset');
    expect(`${result.stdout}${result.stderr}`).not.toMatch(/https?:\/\//);
  });
});
