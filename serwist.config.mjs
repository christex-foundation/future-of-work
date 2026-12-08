// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Configurator mode: https://serwist.pages.dev/docs/next/config
// Runs after `next build` (Turbopack). Do not wrap next.config with withSerwist.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serwist } from '@serwist/next/config';

const root = path.dirname(fileURLToPath(import.meta.url));
const offlineAbs = path.join(root, 'public/offline.html');
const revision = createHash('sha256')
  .update(fs.readFileSync(offlineAbs))
  .digest('hex')
  .slice(0, 16);

export default serwist({
  swSrc: 'src/sw.ts',
  swDest: 'public/sw.js',
  precachePrerendered: false,
  globPatterns: [],
  additionalPrecacheEntries: [{ url: '/offline.html', revision }],
});
