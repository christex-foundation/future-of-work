// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import {
  BudgetsParseError,
  JITTER_TOLERANCE_BYTES,
  evaluateRouteBudget,
  lookupRatchet,
  parseBudgetsFile,
  totalCapForRoute,
} from '../../scripts/perf/budgets.ts';
import {
  P4_CEILINGS,
  countedTotal,
} from '../../scripts/perf/first-view-bytes.ts';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const script = path.join(repoRoot, 'scripts/check-bundle-budget.mjs');

interface CliResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const runCli = (root: string, extra: readonly string[] = []): CliResult => {
  const result = spawnSync(
    process.execPath,
    [script, '--root', root, ...extra],
    { encoding: 'utf8' },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
};

const writeTree = (files: Readonly<Record<string, string>>): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'first-view-budget-'));
  temps.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
};

const ratchet = (
  route: string,
  totalBytes: number,
): Record<string, unknown> => ({
  route,
  totalBytes,
  owner: 'Tech Lead - FoW',
  targetBytes: P4_CEILINGS.total,
  runs: [totalBytes, totalBytes, totalBytes, totalBytes, totalBytes],
  _comment: 'Ratchet. Acceptance P4 stays 225280. Not a waiver.',
});

const budgetsJson = (extra: Record<string, unknown> = {}): string =>
  `${JSON.stringify({
    mode: 'enforce',
    totalBytes: P4_CEILINGS.total,
    htmlBytes: P4_CEILINGS.html,
    cssBytes: P4_CEILINGS.css,
    fontBytes: P4_CEILINGS.font,
    forbiddenModules: ['gsap', '@tiptap'],
    routes: { '/': {}, '/earn/signin': {} },
    exceptions: [ratchet('/', 308224)],
    ...extra,
  })}\n`;

describe('parseBudgetsFile and ratchet lookup', () => {
  it('looks up a ratchet cap and falls back to the P4 total', () => {
    const budgets = parseBudgetsFile(JSON.parse(budgetsJson()));
    expect(lookupRatchet(budgets.exceptions, '/')?.totalBytes).toBe(308224);
    expect(lookupRatchet(budgets.exceptions, '/earn/signin')).toBeUndefined();
    expect(totalCapForRoute(budgets, '/')).toBe(308224);
    expect(totalCapForRoute(budgets, '/earn/signin')).toBe(P4_CEILINGS.total);
  });

  it('rejects eager JS caps', () => {
    expect(() =>
      parseBudgetsFile({
        mode: 'enforce',
        eagerBytes: 204800,
        totalBytes: P4_CEILINGS.total,
        htmlBytes: P4_CEILINGS.html,
        cssBytes: P4_CEILINGS.css,
        fontBytes: P4_CEILINGS.font,
        forbiddenModules: [],
        routes: { '/': {} },
      }),
    ).toThrow(BudgetsParseError);
  });

  it('rejects a ratchet that meets the global total', () => {
    expect(() =>
      parseBudgetsFile(
        JSON.parse(
          budgetsJson({
            exceptions: [ratchet('/', P4_CEILINGS.total)],
          }),
        ),
      ),
    ).toThrow(/meets the global budget/);
  });

  it('requires owner and targetBytes 225280 on every ratchet', () => {
    expect(() =>
      parseBudgetsFile(
        JSON.parse(
          budgetsJson({
            exceptions: [
              {
                route: '/',
                totalBytes: 308224,
                owner: '',
                targetBytes: P4_CEILINGS.total,
                runs: [308224, 308224, 308224, 308224, 308224],
              },
            ],
          }),
        ),
      ),
    ).toThrow(/owner/);
    expect(() =>
      parseBudgetsFile(
        JSON.parse(
          budgetsJson({
            exceptions: [
              {
                route: '/',
                totalBytes: 308224,
                owner: 'Tech Lead - FoW',
                targetBytes: 226000,
                runs: [308224, 308224, 308224, 308224, 308224],
              },
            ],
          }),
        ),
      ),
    ).toThrow(/targetBytes/);
  });

  it('requires five runs and totalBytes equal to max+(max-min)', () => {
    expect(() =>
      parseBudgetsFile(
        JSON.parse(
          budgetsJson({
            exceptions: [
              {
                route: '/',
                totalBytes: 308893,
                owner: 'Tech Lead - FoW',
                targetBytes: P4_CEILINGS.total,
                runs: [308893, 308893, 308893],
              },
            ],
          }),
        ),
      ),
    ).toThrow(/runs must be five/);
    expect(() =>
      parseBudgetsFile(
        JSON.parse(
          budgetsJson({
            exceptions: [
              {
                route: '/',
                totalBytes: 308893,
                owner: 'Tech Lead - FoW',
                targetBytes: P4_CEILINGS.total,
                runs: [308893, 308893, 308893, 308893, 308893],
              },
            ],
          }),
        ),
      ),
    ).not.toThrow();
    expect(() =>
      parseBudgetsFile(
        JSON.parse(
          budgetsJson({
            exceptions: [
              {
                route: '/',
                totalBytes: 750089,
                owner: 'Tech Lead - FoW',
                targetBytes: P4_CEILINGS.total,
                runs: [750038, 750015, 750051, 750051, 750052],
              },
            ],
          }),
        ),
      ),
    ).not.toThrow();
    expect(() =>
      parseBudgetsFile(
        JSON.parse(
          budgetsJson({
            exceptions: [
              {
                route: '/',
                totalBytes: 308894,
                owner: 'Tech Lead - FoW',
                targetBytes: P4_CEILINGS.total,
                runs: [308893, 308893, 308893, 308893, 308893],
              },
            ],
          }),
        ),
      ),
    ).toThrow(/max\(runs\)\+\(max-min\)/);
  });
});

describe('evaluateRouteBudget', () => {
  it('applies no extra jitter on a ratchet; fails one byte over the cap', () => {
    const cap = 308893;
    expect(
      evaluateRouteBudget({
        route: '/',
        total: cap,
        httpStatus: 200,
        optional: false,
        cap,
        globalCap: P4_CEILINGS.total,
        jitter: 0,
        hasRatchet: true,
      }).issues,
    ).toEqual([]);
    expect(
      evaluateRouteBudget({
        route: '/',
        total: cap + 1,
        httpStatus: 200,
        optional: false,
        cap,
        globalCap: P4_CEILINGS.total,
        jitter: 0,
        hasRatchet: true,
      }).issues,
    ).toEqual(['over-total-cap']);
  });

  it('marks a ratchet stale when measured total meets the P4 total', () => {
    expect(
      evaluateRouteBudget({
        route: '/',
        total: P4_CEILINGS.total,
        httpStatus: 200,
        optional: false,
        cap: 308224,
        globalCap: P4_CEILINGS.total,
        jitter: JITTER_TOLERANCE_BYTES,
        hasRatchet: true,
      }).issues,
    ).toEqual(['stale-exception']);
  });

  it('skips an optional 404 instead of adding an exception', () => {
    const verdict = evaluateRouteBudget({
      route: '/learn',
      total: 400000,
      httpStatus: 404,
      optional: true,
      cap: P4_CEILINGS.total,
      globalCap: P4_CEILINGS.total,
      jitter: JITTER_TOLERANCE_BYTES,
      hasRatchet: false,
    });
    expect(verdict.issues).toEqual(['skipped-not-found']);
    expect(verdict.fail).toBe(false);
  });

  it('fails a non-ratchet route over 225280 plus jitter', () => {
    expect(
      evaluateRouteBudget({
        route: '/earn/signin',
        total: P4_CEILINGS.total + JITTER_TOLERANCE_BYTES + 1,
        httpStatus: 200,
        optional: false,
        cap: P4_CEILINGS.total,
        globalCap: P4_CEILINGS.total,
        jitter: JITTER_TOLERANCE_BYTES,
        hasRatchet: false,
      }).issues,
    ).toEqual(['over-total']);
  });
});

describe('check-bundle-budget CLI', () => {
  it('parse-only accepts the fixture budgets.json shape', () => {
    const root = writeTree({ 'budgets.json': budgetsJson() });
    const result = runCli(root, ['--parse-only']);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('OK');
  });

  it('fails a route over its ratchet in enforce mode', () => {
    const root = writeTree({
      'budgets.json': budgetsJson(),
      'measured.json': `${JSON.stringify({
        routes: [
          {
            route: '/',
            httpStatus: 200,
            buckets: {
              html: 8000,
              js: 400000,
              css: 10000,
              font: 10000,
              image: 0,
              other: 0,
            },
          },
          {
            route: '/earn/signin',
            httpStatus: 200,
            buckets: {
              html: 3000,
              js: 100000,
              css: 10000,
              font: 10000,
              image: 0,
              other: 0,
            },
          },
        ],
      })}\n`,
    });
    const result = runCli(root, [
      '--mode',
      'enforce',
      '--measurements-json',
      'measured.json',
    ]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('over-total-cap');
    expect(result.stdout).toContain('FAIL');
    expect(
      countedTotal({
        html: 8000,
        js: 400000,
        css: 10000,
        font: 10000,
        image: 0,
        other: 0,
      }),
    ).toBeGreaterThan(308224 + JITTER_TOLERANCE_BYTES);
  });

  it('fails a forbidden module in first-view JS', () => {
    const under = {
      html: 1000,
      js: 1000,
      css: 1000,
      font: 1000,
      image: 0,
      other: 0,
    };
    const root = writeTree({
      'budgets.json': budgetsJson({ exceptions: [] }),
      'measured.json': `${JSON.stringify({
        routes: [
          {
            route: '/',
            httpStatus: 200,
            buckets: under,
            jsBodies: { '/chunk.js': "import '@tiptap/react';\n" },
          },
          {
            route: '/earn/signin',
            httpStatus: 200,
            buckets: under,
          },
        ],
      })}\n`,
    });
    const result = runCli(root, ['--measurements-json', 'measured.json']);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('forbidden:@tiptap');
  });

  it('fails when precacheGzipBytes is set and public/sw.js is missing', () => {
    const root = writeTree({
      'budgets.json': budgetsJson({ precacheGzipBytes: 307200 }),
    });
    const result = runCli(root, ['--precache-only']);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('missing public/sw.js');
  });

  it('passes a shell precache under the gzip cap', () => {
    const root = writeTree({
      'budgets.json': budgetsJson({ precacheGzipBytes: 307200 }),
      'public/offline.html': '<html><body>offline</body></html>\n',
      'public/sw.js': 'var g=[{revision:"abc",url:"/offline.html"}];\n',
    });
    const result = runCli(root, ['--precache-only']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('precache gzip');
    expect(result.stdout).toContain('1 urls');
    expect(result.stdout).toContain('\nOK\n');
  });

  it('fails when the precache omits /offline.html', () => {
    const root = writeTree({
      'budgets.json': budgetsJson({ precacheGzipBytes: 307200 }),
      'public/offline.html': '<html></html>\n',
      'public/sw.js': 'var g=[{revision:"abc",url:"/offline.html-missing"}];\n',
    });
    const result = runCli(root, ['--precache-only']);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('precache is missing /offline.html');
  });
});
