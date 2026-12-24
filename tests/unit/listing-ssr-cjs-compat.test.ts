// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

/**
 * Staging Node disables `require(esm)`. Listing pages and
 * `/earn/dashboard/new` load these packages during SSR.
 */
const CHECK = `
const purify = require('isomorphic-dompurify');
const parser = require('html-react-parser');
const parse = parser.default || parser;

const cleaned = purify.sanitize(
  '<p>ok</p><script>alert(1)</script>',
  { ALLOWED_TAGS: ['p'], ALLOWED_ATTR: [], RETURN_TRUSTED_TYPE: false },
);
if (String(cleaned).includes('script')) {
  throw new Error('script survived sanitization: ' + cleaned);
}
if (!String(cleaned).includes('ok')) {
  throw new Error('expected text missing: ' + cleaned);
}

const surrogates = '<p>' + String.fromCharCode(0xdc00, 0xdc00) + '</p>';
purify.sanitize(surrogates, {
  ALLOWED_TAGS: ['p'],
  ALLOWED_ATTR: [],
  RETURN_TRUSTED_TYPE: false,
});

const parsed = parse('<p>hello</p>');
if (!parsed || parsed.type !== 'p') {
  throw new Error('html-react-parser did not parse a paragraph');
}
if (typeof parser.domToReact !== 'function') {
  throw new Error('domToReact export missing');
}
console.log('OK');
`;

describe('listing SSR CJS compat', () => {
  it('loads sanitizer and HTML parser without require(esm)', () => {
    const result = spawnSync(
      process.execPath,
      ['--no-experimental-require-module', '-e', CHECK],
      { cwd: repoRoot, encoding: 'utf8' },
    );

    expect(result.status, result.stderr || result.stdout).toBe(0);
    expect(result.stdout).toBe('OK\n');
    expect(result.stderr).not.toMatch(/ERR_REQUIRE_ESM/);
  });
});
