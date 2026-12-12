// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Serwist precache gzip check (unchanged 300 KiB cap).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

import { exceedsCap, JITTER_TOLERANCE_BYTES } from './budgets.ts';

export type PrecacheResult = {
  readonly ok: boolean;
  readonly lines: readonly string[];
  readonly bytes: number;
};

const extractPrecacheEntries = (source: string): readonly string[] => {
  const urls: string[] = [];
  const seen = new Set<string>();
  for (const match of source.matchAll(/\burl"?\s*:\s*"(\/[^"]+)"/g)) {
    const url = match[1];
    if (!url || seen.has(url)) continue;
    seen.add(url);
    urls.push(url);
  }
  return urls;
};

const fileForPrecacheUrl = (
  root: string,
  nextDir: string,
  url: string,
): string => {
  let pathname = url;
  try {
    pathname = new URL(url, 'http://local.invalid').pathname;
  } catch {
    pathname = url;
  }
  if (pathname.startsWith('/_next/')) {
    return path.join(nextDir, pathname.slice('/_next/'.length));
  }
  return path.join(root, 'public', pathname.replace(/^\//, ''));
};

const existsFile = (abs: string): boolean =>
  fs.existsSync(abs) && fs.statSync(abs).isFile();

/**
 * Gzip of `public/sw.js` plus each precache URL, against `precacheGzipBytes`.
 */
export const checkPrecache = (input: {
  readonly root: string;
  readonly nextDir: string;
  readonly cap: number;
}): PrecacheResult => {
  const lines: string[] = [];
  const swAbs = path.join(input.root, 'public/sw.js');
  if (!existsFile(swAbs)) {
    return {
      ok: false,
      lines: ['missing public/sw.js; run serwist build after next build'],
      bytes: 0,
    };
  }
  const urls = extractPrecacheEntries(fs.readFileSync(swAbs, 'utf8'));
  if (!urls.includes('/offline.html')) {
    lines.push('public/sw.js precache is missing /offline.html');
  }
  const files = [swAbs];
  for (const url of urls) {
    const abs = fileForPrecacheUrl(input.root, input.nextDir, url);
    if (!existsFile(abs)) {
      lines.push(`missing precache file ${url}`);
      continue;
    }
    files.push(abs);
  }
  let bytes = 0;
  const seen = new Set<string>();
  for (const abs of files) {
    if (seen.has(abs)) continue;
    seen.add(abs);
    bytes += zlib.gzipSync(fs.readFileSync(abs)).length;
  }
  lines.push(`precache gzip ${bytes} / ${input.cap} (${urls.length} urls)`);
  if (exceedsCap(bytes, input.cap, JITTER_TOLERANCE_BYTES)) {
    lines.push('precache over 300 KiB gzip');
  }
  const ok = !lines.some(
    (line) =>
      line.startsWith('missing ') ||
      line.includes('missing /offline.html') ||
      line.startsWith('precache over'),
  );
  return { ok, lines, bytes };
};
