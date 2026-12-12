// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const themeDir = path.join(repoRoot, 'src/theme');
const HOME_FONT_MAX_BYTES = 90 * 1024;

const localFontBodies = (text: string): string[] => {
  const bodies: string[] = [];
  let from = 0;
  while (from < text.length) {
    const start = text.indexOf('localFont(', from);
    if (start === -1) break;
    const brace = text.indexOf('{', start);
    if (brace === -1) break;
    let depth = 0;
    let end = -1;
    for (let i = brace; i < text.length; i += 1) {
      if (text[i] === '{') depth += 1;
      else if (text[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end === -1) break;
    bodies.push(text.slice(brace + 1, end));
    from = end + 1;
  }
  return bodies;
};

const woff2InBody = (body: string): string[] => {
  return [...body.matchAll(/(?:path|src):\s*['"]([^'"]+\.woff2)['"]/g)].map(
    (match) => match[1] ?? '',
  );
};

/**
 * Files next/font will preload from a font module. `preload` defaults to true.
 */
const declaredPreloadFiles = (abs: string): string[] => {
  const text = readFileSync(abs, 'utf8');
  const files: string[] = [];
  for (const body of localFontBodies(text)) {
    if (/preload:\s*false/.test(body)) continue;
    files.push(...woff2InBody(body).filter(Boolean));
  }
  return files;
};

const declaredHomePreloadExport = (abs: string): string[] => {
  const text = readFileSync(abs, 'utf8');
  const block = text.match(
    /export const HOME_PRELOAD_FONTS = \[([\s\S]*?)\] as const/,
  );
  if (block === null) return [];
  return [...(block[1] ?? '').matchAll(/['"]([^'"]+)['"]/g)].map(
    (match) => match[1] ?? '',
  );
};

const resolveThemeFont = (relFromTheme: string): string => {
  return path.resolve(themeDir, relFromTheme);
};

describe('font preload budget', () => {
  it('[AC:#120/P4] home preloaded fonts are at most 90 KB of woff2', () => {
    const fontsSt = path.join(themeDir, 'fonts-st.ts');
    const fontsApp = path.join(themeDir, 'fonts.ts');
    const homeFromLocalFont = declaredPreloadFiles(fontsSt);
    const homeFromExport = declaredHomePreloadExport(fontsSt);
    const appPreload = declaredPreloadFiles(fontsApp);

    expect(homeFromLocalFont.length).toBeGreaterThan(0);
    expect(
      homeFromLocalFont.map((rel) =>
        path
          .relative(repoRoot, resolveThemeFont(rel))
          .split(path.sep)
          .join('/'),
      ),
    ).toEqual(homeFromExport);

    const homeFiles = [...homeFromLocalFont, ...appPreload];
    let homeBytes = 0;
    for (const rel of homeFiles) {
      expect(rel).toMatch(/\.woff2$/);
      expect(rel).not.toMatch(/italic/i);
      const abs = resolveThemeFont(rel);
      homeBytes += statSync(abs).size;
    }
    for (const rel of homeFromExport) {
      expect(rel).toMatch(/\.woff2$/);
      expect(statSync(path.join(repoRoot, rel)).size).toBeGreaterThan(0);
    }
    expect(homeBytes).toBeLessThanOrEqual(HOME_FONT_MAX_BYTES);
  });
});
