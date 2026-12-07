#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Cache-class and region check (ADR-0024, Exit Bar P12, G2).
// node scripts/check-cache-headers.mjs [--root .] [--vercel vercel.json]
import fs from 'node:fs';
import path from 'node:path';

const REQUIRED_REGION = 'fra1';
const PUBLIC_HTML_SMAXAGE_MAX = 300;

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const vercelPath = path.resolve(root, arg('--vercel', 'vercel.json'));
const problems = [];

const cacheControl = (rule) => {
  const headers = Array.isArray(rule?.headers) ? rule.headers : [];
  const header = headers.find(
    (item) =>
      item &&
      typeof item.key === 'string' &&
      item.key.toLowerCase() === 'cache-control',
  );
  return typeof header?.value === 'string' ? header.value : '';
};

const sMaxAge = (value) => {
  const match = value.match(/s-maxage=(\d+)/i);
  return match ? Number(match[1]) : undefined;
};

const classify = (value) => {
  const lower = value.toLowerCase();
  if (/\bno-store\b/.test(lower)) {
    return 'no-store';
  }
  if (/\bimmutable\b/.test(lower)) {
    return 'immutable-static';
  }
  const shared = sMaxAge(value);
  if (
    /\bpublic\b/.test(lower) &&
    shared !== undefined &&
    shared >= 1 &&
    shared <= PUBLIC_HTML_SMAXAGE_MAX
  ) {
    return 'public-html';
  }
  return 'other';
};

if (!fs.existsSync(vercelPath)) {
  problems.push(`vercel.json missing: ${path.relative(root, vercelPath)}`);
}

let parsed;
if (fs.existsSync(vercelPath)) {
  try {
    parsed = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
  } catch (error) {
    problems.push(`vercel.json is not JSON: ${error.message}`);
  }
}

if (parsed !== undefined) {
  const regions = parsed.regions;
  if (
    !Array.isArray(regions) ||
    regions.length !== 1 ||
    regions[0] !== REQUIRED_REGION
  ) {
    problems.push(`regions must be ["${REQUIRED_REGION}"]`);
  }

  const rules = Array.isArray(parsed.headers) ? parsed.headers : [];
  if (rules.length === 0) {
    problems.push('no cache class headers');
  }

  const classified = rules.map((rule) => ({
    source: typeof rule?.source === 'string' ? rule.source : '',
    class: classify(cacheControl(rule)),
  }));

  if (!classified.some((rule) => rule.class === 'immutable-static')) {
    problems.push('missing immutable static class');
  }
  if (!classified.some((rule) => rule.class === 'public-html')) {
    problems.push('missing public HTML class');
  }

  const healthz = classified.find((rule) => rule.source === '/healthz');
  if (healthz?.class !== 'no-store') {
    problems.push('/healthz must be no-store');
  }

  const hasDashboardNoStore = classified.some(
    (rule) =>
      rule.class === 'no-store' && rule.source.includes('/earn/dashboard'),
  );
  if (!hasDashboardNoStore) {
    problems.push('missing no-store for personal responses');
  }

  const apiCatchAll = classified.find(
    (rule) =>
      rule.source === '/api/:path*' ||
      rule.source === '/api/(.*)' ||
      rule.source === '/api/:path(.*)',
  );
  if (apiCatchAll?.class === 'no-store') {
    problems.push('/api/:path* must not be no-store');
  }
}

const unique = [...new Set(problems)];
for (const line of unique) {
  console.log(line);
}
if (unique.length) {
  process.exitCode = 1;
} else {
  console.log('OK');
}
