#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Launcher: first-view byte checker (ADR-0049). Old gzip-of-script-tags logic is gone.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const result = spawnSync(
  process.execPath,
  [
    '--experimental-strip-types',
    '--no-warnings',
    path.join(here, 'perf/check-first-view.ts'),
    ...process.argv.slice(2),
  ],
  { stdio: 'inherit', env: process.env },
);
if (result.error) {
  process.stderr.write(`${result.error.message}\n`);
  process.exit(1);
}
process.exit(result.status === null ? 1 : result.status);
