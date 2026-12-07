#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Wall-clock budget for a command. Does not SIGKILL the suite.
// node scripts/ci/run-with-budget.mjs --seconds 90 -- pnpm test
import { spawnSync } from 'node:child_process';

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const secondsFlag = process.argv.indexOf('--seconds');
const dash = process.argv.indexOf('--');
if (secondsFlag < 0 || dash < 0 || dash < secondsFlag) {
  fail('usage: run-with-budget.mjs --seconds <n> -- <command>...');
}
const seconds = Number(process.argv[secondsFlag + 1]);
if (!Number.isFinite(seconds) || seconds < 0) fail('invalid --seconds');
const command = process.argv.slice(dash + 1);
if (command.length === 0) fail('missing command');

const start = Date.now();
const result = spawnSync(command[0], command.slice(1), {
  stdio: 'inherit',
  env: process.env,
});
const elapsed = (Date.now() - start) / 1000;
process.stderr.write(
  `wall-clock ${elapsed.toFixed(1)}s budget ${seconds}s\n`,
);
const status = result.status ?? 1;
if (status !== 0) process.exit(status);
if (elapsed > seconds) {
  fail(`budget exceeded: ${elapsed.toFixed(1)}s > ${seconds}s`);
}
