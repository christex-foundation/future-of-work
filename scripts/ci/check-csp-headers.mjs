#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Assert CSP headers on a live response from `next start` (after `pnpm build`).
// node scripts/ci/check-csp-headers.mjs --start
// node scripts/ci/check-csp-headers.mjs --stdin   # tests: raw header dump
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const ENFORCED =
  "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self';";
const ENFORCED_NAMES = [
  'frame-ancestors',
  'base-uri',
  'object-src',
  'form-action',
];
const REPORT_ONLY_NAMES = [
  'default-src',
  'script-src',
  'style-src',
  'img-src',
  'connect-src',
  'media-src',
  'font-src',
  'object-src',
  'base-uri',
  'form-action',
  'child-src',
  'frame-src',
  'frame-ancestors',
  'worker-src',
  'manifest-src',
  'upgrade-insecure-requests',
];

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const useStdin = process.argv.includes('--stdin');
const start = process.argv.includes('--start');
const port = arg('--port', process.env.PORT ?? '3000');
const url = arg(
  '--url',
  arg('--wait-url', `http://127.0.0.1:${port}/__csp-ci-probe`),
);
const waitMs = Number(arg('--wait-ms', '60000'));

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const sleep = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const parseDirectives = (value) => {
  const names = [];
  const map = new Map();
  for (const part of value.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const space = trimmed.indexOf(' ');
    const name = (
      space === -1 ? trimmed : trimmed.slice(0, space)
    ).toLowerCase();
    const rest = space === -1 ? '' : trimmed.slice(space + 1).trim();
    names.push(name);
    map.set(name, rest);
  }
  return { names, map };
};

const parseHeaderDump = (text) => {
  const headers = new Headers();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line || /^HTTP\//i.test(line)) continue;
    const idx = line.indexOf(':');
    if (idx < 1) continue;
    const name = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (name) headers.append(name, value);
  }
  return headers;
};

const checkHeaders = (headers) => {
  const problems = [];
  const enforced = (headers.get('content-security-policy') ?? '').trim();
  const reportOnly = (
    headers.get('content-security-policy-report-only') ?? ''
  ).trim();

  if (!enforced) {
    problems.push('missing Content-Security-Policy');
  } else {
    if (enforced !== ENFORCED) {
      problems.push(`enforced CSP: expected ${ENFORCED} got ${enforced}`);
    }
    const parsed = parseDirectives(enforced);
    if (parsed.names.join(' ') !== ENFORCED_NAMES.join(' ')) {
      problems.push(
        `enforced CSP directives: expected ${ENFORCED_NAMES.join(', ')} got ${parsed.names.join(', ')}`,
      );
    }
    if (parsed.names.includes('script-src') || /script-src/i.test(enforced)) {
      problems.push('enforced CSP must not include script-src');
    }
  }

  if (!reportOnly) {
    problems.push('missing Content-Security-Policy-Report-Only');
  } else {
    const parsed = parseDirectives(reportOnly);
    for (const name of REPORT_ONLY_NAMES) {
      if (!parsed.names.includes(name)) {
        problems.push(`report-only CSP missing ${name}`);
      }
    }
    const script = parsed.map.get('script-src') ?? '';
    if (!script) {
      problems.push('report-only CSP must include script-src');
    } else {
      if (!script.includes("'self'")) {
        problems.push("report-only script-src must include 'self'");
      }
      if (!script.includes('https://challenges.cloudflare.com')) {
        problems.push(
          'report-only script-src must include https://challenges.cloudflare.com',
        );
      }
      const forbidden = ['inline', 'eval'].map(
        (keyword) => `'unsafe-${keyword}'`,
      );
      if (forbidden.some((keyword) => script.includes(keyword))) {
        problems.push('report-only production script directive is not strict');
      }
      if (/sha(256|384|512)-|'nonce-/.test(script)) {
        problems.push(
          'report-only script-src must not include hashes or nonce',
        );
      }
    }
  }

  if (problems.length > 0) {
    throw new Error(problems.join('\n'));
  }
};

const readStdin = async () => {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
};

const startServer = (listenPort) => {
  const nextBin = path.join(repoRoot, 'node_modules/next/dist/bin/next');
  const logs = [];
  const child = spawn(
    process.execPath,
    [nextBin, 'start', '-H', '127.0.0.1', '-p', listenPort],
    {
      cwd: repoRoot,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: listenPort,
        NEXT_TELEMETRY_DISABLED: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const onChunk = (chunk) => {
    logs.push(chunk.toString());
  };
  child.stdout.on('data', onChunk);
  child.stderr.on('data', onChunk);
  child.on('error', (error) => {
    logs.push(error instanceof Error ? error.message : String(error));
  });
  return { child, logs };
};

const stopServer = (child) => {
  if (!child || child.killed || child.exitCode !== null) return;
  child.kill('SIGTERM');
};

const waitForResponse = async (target, budgetMs, child, logs) => {
  const deadline = Date.now() + budgetMs;
  let lastError = 'no response';
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) {
      throw new Error(
        `next start exited ${child.exitCode}: ${logs.join('').trim() || lastError}`,
      );
    }
    try {
      const response = await fetch(target, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
      });
      await response.arrayBuffer();
      return response;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      await sleep(250);
    }
  }
  const dumped = logs.length > 0 ? `\n${logs.join('')}` : '';
  throw new Error(
    `no response from ${target} after ${budgetMs}ms: ${lastError}${dumped}`,
  );
};

const run = async () => {
  if (useStdin) {
    const dump = await readStdin();
    checkHeaders(parseHeaderDump(dump));
    process.stdout.write('OK\n');
    return;
  }

  let child = null;
  let logs = [];
  try {
    if (start) {
      const started = startServer(port);
      child = started.child;
      logs = started.logs;
    }
    const response = await waitForResponse(url, waitMs, child, logs);
    checkHeaders(response.headers);
    process.stdout.write('OK\n');
  } finally {
    stopServer(child);
  }
};

try {
  await run();
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
