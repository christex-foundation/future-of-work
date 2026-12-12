// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const wrap = require('../../scripts/css-modules-as-global.cjs');

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

describe('css-modules-as-global', () => {
  it('wraps class selectors in :global for public.module.css', async () => {
    const result = await postcss([wrap()]).process('.flex { display: flex }', {
      from: path.join(repoRoot, 'src/styles/public.module.css'),
    });
    expect(result.css).toContain(':global(.flex)');
  });

  it('leaves globals.css selectors unwrapped', async () => {
    const result = await postcss([wrap()]).process('.flex { display: flex }', {
      from: path.join(repoRoot, 'src/styles/globals.css'),
    });
    expect(result.css).toBe('.flex { display: flex }');
  });

  it('flattens @layer and keeps nested ampersand selectors local', async () => {
    const result = await postcss([wrap()]).process(
      '@layer utilities { .hover\\:bg-white { &:hover { color: red } } }',
      { from: path.join(repoRoot, 'src/styles/home.module.css') },
    );
    expect(result.css).not.toContain('@layer');
    expect(result.css).toContain(':global(.hover\\:bg-white)');
    expect(result.css).toContain('&:hover');
    expect(result.css).not.toContain(':global(&');
  });

  it('does not split commas inside arbitrary class names', async () => {
    const result = await postcss([wrap()]).process(
      '.ease-\\[cubic-bezier\\(0\\.16\\,1\\,0\\.3\\,1\\)\\] { color: red }',
      { from: path.join(repoRoot, 'src/styles/home.module.css') },
    );
    expect(result.css).toContain(
      ':global(.ease-\\[cubic-bezier\\(0\\.16\\,1\\,0\\.3\\,1\\)\\])',
    );
  });
});

describe('_app CSS imports', () => {
  it('does not statically import the public utility sheet', () => {
    const app = readFileSync(path.join(repoRoot, 'src/pages/_app.tsx'), 'utf8');
    expect(app).not.toContain('public.module.css');
    expect(app).toContain('public-styles');
  });
});

describe('public Tailwind source', () => {
  it('does not scan dashboard or builder files', () => {
    const css = readFileSync(
      path.join(repoRoot, 'src/styles/public.module.css'),
      'utf8',
    );
    expect(css).not.toMatch(/@source\s+"[^"]*listing-builder/);
    expect(css).not.toMatch(/@source\s+"[^"]*sponsor-dashboard/);
    expect(css).toMatch(/@source not\s+"[^"]*components\/tiptap/);
    expect(css).toContain('pages/earn/all');
    expect(css).toContain('pages/earn/signin');
  });
});
