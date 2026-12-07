#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Public routes must not import session helpers (ADR-0028).
// node scripts/check-public-route-session.mjs [--root .] [--inventory docs/architecture/route-inventory.json]
import fs from 'node:fs';
import path from 'node:path';

const SESSION_HELPERS = [
  '@/features/auth/utils/getUserSession',
  '@/features/auth/utils/getSponsorSession',
  '@/features/auth/utils/getAgentSession',
  '@/features/auth/utils/withAuth',
  '@/features/auth/utils/withSponsorAuth',
  '@/features/auth/utils/withAgentAuth',
];

const PUBLIC_SESSION_ALLOWLIST = new Set([
  'src/app/api/listings/route.ts',
  'src/app/api/listings/bookmark/status/route.ts',
  'src/app/api/listings/count/route.ts',
  'src/app/api/pro/perks/route.ts',
]);

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const inventoryRel = arg(
  '--inventory',
  'docs/architecture/route-inventory.json',
);
const inventoryPath = path.resolve(root, inventoryRel);
const problems = [];

const specifierPattern = (specifier) =>
  new RegExp(specifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

let inventory;
if (!fs.existsSync(inventoryPath)) {
  const missing = path.relative(root, inventoryPath).split(path.sep).join('/');
  problems.push(`route-inventory.json missing: ${missing}`);
} else {
  let inventoryText;
  try {
    inventoryText = fs.readFileSync(inventoryPath, 'utf8');
  } catch (error) {
    problems.push(`route inventory is not readable: ${error.message}`);
  }
  if (inventoryText !== undefined) {
    try {
      inventory = JSON.parse(inventoryText);
    } catch (error) {
      problems.push(`route inventory is not JSON: ${error.message}`);
    }
  }
}

if (inventory !== undefined) {
  const routes = Array.isArray(inventory?.routes) ? inventory.routes : [];
  for (const route of routes) {
    if (route?.auth !== 'public') {
      continue;
    }
    const routePath = typeof route.path === 'string' ? route.path : '';
    const file = typeof route.file === 'string' ? route.file : '';
    const relFile = file.split(path.sep).join('/');
    if (PUBLIC_SESSION_ALLOWLIST.has(relFile)) {
      continue;
    }
    if (!file) {
      problems.push(`public route ${routePath} file missing: ${file}`);
      continue;
    }
    const abs = path.join(root, file);
    let text;
    try {
      text = fs.readFileSync(abs, 'utf8');
    } catch (error) {
      problems.push(
        `public route ${routePath} file unreadable: ${error.message}`,
      );
      continue;
    }
    for (const specifier of SESSION_HELPERS) {
      if (specifierPattern(specifier).test(text)) {
        problems.push(
          `public route ${routePath} imports session helper ${specifier} (${file})`,
        );
      }
    }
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
