#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { QA_PUBLISHED_LISTING_PATH } from '../qa-published-listing.mjs';
import {
  evaluateNoindexGate,
  isAllowedProtectionBypassHost,
  joinOriginPath,
  parseNamedOrigin,
  redactText,
} from '../staging-checks.mjs';
import {
  TABLE,
  lhciAssertions,
  lhciThrottling,
  redactOrigin,
  resolvePath,
} from './budget.mjs';

const FETCH_MS = 15_000;

const splitHosts = (raw) =>
  typeof raw === 'string'
    ? raw
        .split(',')
        .map((part) => part.trim().toLowerCase())
        .filter((part) => part.length > 0)
    : [];

export function headersFor(hostname) {
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (
    typeof secret === 'string' &&
    secret.length > 0 &&
    isAllowedProtectionBypassHost(
      hostname,
      splitHosts(process.env.PRODUCTION_HOST),
      splitHosts(process.env.STAGING_ALLOWED_HOSTS),
    )
  ) {
    return { 'x-vercel-protection-bypass': secret };
  }
  return {};
}

export function redactOutput(text, origin) {
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  let out = redactText(redactOrigin(text, origin));
  if (typeof secret === 'string' && secret.length > 0) {
    out = out.split(secret).join('[redacted]');
  }
  return out;
}

export function buildLhciConfig(options) {
  const { origin, paths, profile, extraHeaders, outputDir, impossible } =
    options;
  const settings = {
    formFactor: 'mobile',
    screenEmulation: {
      mobile: true,
      width: 412,
      height: 823,
      deviceScaleFactor: 1.75,
      disabled: false,
    },
    throttlingMethod: 'simulate',
    throttling: lhciThrottling(profile),
  };
  if (extraHeaders && Object.keys(extraHeaders).length > 0) {
    settings.extraHeaders = extraHeaders;
  }
  return {
    ci: {
      collect: {
        numberOfRuns: 3,
        url: paths.map((requestPath) => joinOriginPath(origin, requestPath)),
        settings,
      },
      assert: { assertions: lhciAssertions(profile, impossible) },
      upload: { target: 'filesystem', outputDir },
    },
  };
}

export async function getPath(origin, requestPath) {
  const headers = new Headers(headersFor(new URL(origin).hostname));
  const response = await fetch(joinOriginPath(origin, requestPath), {
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(FETCH_MS),
  });
  return {
    status: response.status,
    headers: response.headers,
    text: await response.text(),
  };
}

export async function gateAndDiscover(origin) {
  const home = await getPath(origin, '/');
  const gate = evaluateNoindexGate(home);
  if (gate.status !== 'pass') {
    return { ok: false, reason: `${gate.name} ${gate.detail}` };
  }
  return { ok: true, path: QA_PUBLISHED_LISTING_PATH };
}

export function redactTree(dir, origin) {
  if (!dir || !fs.existsSync(dir)) return;
  const walk = (current) => {
    for (const name of fs.readdirSync(current)) {
      const abs = path.join(current, name);
      if (fs.statSync(abs).isDirectory()) {
        walk(abs);
        continue;
      }
      if (!/\.(json|html|htm|md|txt)$/i.test(name)) continue;
      const text = fs.readFileSync(abs, 'utf8');
      fs.writeFileSync(abs, redactOutput(text, origin));
    }
  };
  walk(dir);
}

const arg = (flag) => {
  const index = process.argv.indexOf(flag);
  const value = index > 0 ? process.argv[index + 1] : undefined;
  return value !== undefined && !value.startsWith('--') ? value : undefined;
};

const fail = (message, origin) => {
  process.stderr.write(`${redactOutput(message, origin)}\n`);
  process.exit(1);
};

const run = async () => {
  const parsed = parseNamedOrigin(process.env.STAGING_URL, 'STAGING_URL');
  if (!parsed.ok) fail(parsed.reason, '');
  const origin = parsed.origin;
  const out = arg('--out') ?? process.env.RUNNER_TEMP;
  if (!out) fail('missing --out', origin);
  if (process.argv.includes('--redact')) {
    redactTree(out, origin);
    return 0;
  }
  const impossible =
    process.argv.includes('--impossible') ||
    process.env.IMPOSSIBLE_BUDGET === 'true';
  let discovered;
  try {
    discovered = await gateAndDiscover(origin);
  } catch {
    fail('fetch-failed', origin);
  }
  if (!discovered.ok) fail(discovered.reason, origin);
  fs.mkdirSync(out, { recursive: true });
  const extraHeaders = headersFor(new URL(origin).hostname);
  for (const profile of ['slow4g', 'j26']) {
    const paths = TABLE.routes[profile].map((token) =>
      resolvePath(token, discovered.path),
    );
    const outputDir = path.join(out, profile);
    fs.mkdirSync(outputDir, { recursive: true });
    const config = buildLhciConfig({
      origin,
      paths,
      profile,
      extraHeaders,
      outputDir,
      impossible,
    });
    fs.writeFileSync(
      path.join(out, `lighthouserc-${profile}.json`),
      JSON.stringify(config),
    );
  }
  process.stdout.write(`JOB_DETAIL_PATH=${discovered.path}\n`);
  return 0;
};

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  run()
    .then((code) => process.exit(code))
    .catch((error) => {
      const message = error instanceof Error ? error.message : 'error';
      process.stderr.write(
        `${redactOutput(message, process.env.STAGING_URL ?? '')}\n`,
      );
      process.exit(1);
    });
}
