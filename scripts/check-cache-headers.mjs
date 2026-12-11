#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Cache-class and region check (ADR-0024, Exit Bar P12, G2).
// node scripts/check-cache-headers.mjs [--root .] [--vercel vercel.json]
import fs from 'node:fs';
import path from 'node:path';

const REQUIRED_REGION = 'fra1';
const PUBLIC_HTML_SMAXAGE_MAX = 300;
const WRAPPER_RELS = [
  'src/features/auth/utils/withAuth.ts',
  'src/features/auth/utils/withSponsorAuth.ts',
  'src/features/auth/utils/withAgentAuth.ts',
];
const REQUIRED_PERSONAL_PROBES = [
  '/api/user',
  '/api/wallet/assets',
  '/api/sponsor-dashboard/templates',
  '/api/listings/bookmark/status',
  '/earn/claim/x',
  '/earn/dashboard/',
  '/earn/new',
];
const HANDLER_PERSONAL_ROUTES = [
  {
    probe: '/api/listings/count',
    file: 'src/app/api/listings/count/route.ts',
  },
  {
    probe: '/api/pro/perks',
    file: 'src/app/api/pro/perks/route.ts',
  },
];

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

const isNoStore = (value) => /\bno-store\b/i.test(value);

const isPersonal = (value) => {
  const lower = value.toLowerCase();
  return /\bprivate\b/.test(lower) && /\bno-store\b/.test(lower);
};

const classify = (value) => {
  const lower = value.toLowerCase();
  if (isNoStore(lower)) {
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

const sourceToRegex = (source) => {
  const body = source
    .split('/')
    .map((seg) => {
      if (
        seg === ':path*' ||
        seg === '*' ||
        (seg.startsWith(':') && seg.endsWith('*'))
      ) {
        return '.*';
      }
      if (seg.startsWith(':')) {
        return '[^/]+';
      }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return new RegExp(`^${body}/?$`);
};

const matchesSource = (source, routePath) => {
  const probe = routePath.replace(/\/$/, '') || '/';
  const withSlash = probe === '/' ? '/' : `${probe}/`;
  try {
    const regex = sourceToRegex(source);
    return regex.test(probe) || regex.test(withSlash);
  } catch {
    return false;
  }
};

const concretePath = (inventoryPath) =>
  inventoryPath.replace(/\[[^\]]+\]/g, 'x');

const withoutComments = (text) =>
  text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const handlerCacheControlValues = (text) => {
  const values = [];
  const literal = /['"]Cache-Control['"]\s*:\s*['"]([^'"]+)['"]/gi;
  for (const match of text.matchAll(literal)) {
    values.push(match[1]);
  }
  const setHeader =
    /setHeader\(\s*['"]Cache-Control['"]\s*,\s*['"]([^'"]+)['"]/gi;
  for (const match of text.matchAll(setHeader)) {
    values.push(match[1]);
  }
  return values;
};

const handlerUsesPersonalHelper = (text) =>
  /\bPERSONAL_CACHE_CONTROL\b/.test(text) ||
  /\bsetPersonalCacheControl\b/.test(text) ||
  /\bwithPersonalCache\s*\(/.test(text);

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
    value: cacheControl(rule),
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

  const dashboardRules = classified.filter((rule) =>
    rule.source.includes('/earn/dashboard'),
  );
  if (!dashboardRules.some((rule) => isNoStore(rule.value))) {
    problems.push('missing no-store for personal responses');
  } else if (!dashboardRules.some((rule) => isPersonal(rule.value))) {
    problems.push(
      'personal route /earn/dashboard needs private, no-store (bare no-store is not enough)',
    );
  }

  const checkingRepoVercel =
    path.resolve(vercelPath) === path.resolve(root, 'vercel.json');

  for (const probe of REQUIRED_PERSONAL_PROBES) {
    const hits = classified.filter((rule) => matchesSource(rule.source, probe));
    const noStoreHits = hits.filter((rule) => isNoStore(rule.value));
    if (!noStoreHits.length) {
      problems.push(`missing no-store for ${probe}`);
    } else if (!noStoreHits.every((rule) => isPersonal(rule.value))) {
      problems.push(
        `personal route ${probe} needs private, no-store (bare no-store is not enough)`,
      );
    }
  }

  const inventoryPath = path.join(
    root,
    'docs/architecture/route-inventory.json',
  );

  if (checkingRepoVercel) {
    if (!fs.existsSync(inventoryPath)) {
      problems.push(
        'route-inventory.json missing: docs/architecture/route-inventory.json',
      );
    } else {
      let inventory;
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

      if (inventory !== undefined) {
        const helperAbs = path.join(root, 'src/lib/cache-control.ts');
        const helperText = fs.existsSync(helperAbs)
          ? fs.readFileSync(helperAbs, 'utf8')
          : '';
        const helperSetsPersonal = isPersonal(helperText);
        const coveringWrappers = WRAPPER_RELS.filter((rel) => {
          const abs = path.join(root, rel);
          if (!fs.existsSync(abs)) {
            return false;
          }
          const text = withoutComments(fs.readFileSync(abs, 'utf8'));
          if (/Cache-Control/i.test(text) && isPersonal(text)) {
            return true;
          }
          return helperSetsPersonal && /\bsetPersonalCacheControl\b/.test(text);
        }).map((rel) => path.basename(rel, '.ts'));

        const personalRules = classified.filter((rule) =>
          isPersonal(rule.value),
        );
        const bareNoStoreRules = classified.filter(
          (rule) => isNoStore(rule.value) && !isPersonal(rule.value),
        );
        const routes = Array.isArray(inventory?.routes) ? inventory.routes : [];
        for (const route of routes) {
          if (route?.auth !== 'authenticated' && route?.auth !== 'role-gated') {
            continue;
          }
          const routePath = typeof route.path === 'string' ? route.path : '';
          const file = typeof route.file === 'string' ? route.file : '';
          const probe = concretePath(routePath);
          let wrapped = false;
          const abs = path.join(root, file);
          if (coveringWrappers.length && file && fs.existsSync(abs)) {
            const text = withoutComments(fs.readFileSync(abs, 'utf8'));
            wrapped = coveringWrappers.some((name) =>
              new RegExp(`\\b${name}\\s*\\(`).test(text),
            );
          }
          if (wrapped) {
            continue;
          }

          const personalHit = personalRules.some((rule) =>
            matchesSource(rule.source, probe),
          );
          const bareHit = bareNoStoreRules.some((rule) =>
            matchesSource(rule.source, probe),
          );
          if (bareHit) {
            problems.push(
              `authenticated route ${routePath} needs private, no-store (bare no-store is not enough)`,
            );
          } else if (!personalHit) {
            problems.push(
              `authenticated route ${routePath} has neither wrapper no-store nor a matching Cache-Control rule`,
            );
          }
        }
      }
    }
  }
}

const helperAbs = path.join(root, 'src/lib/cache-control.ts');
const helperText = fs.existsSync(helperAbs)
  ? fs.readFileSync(helperAbs, 'utf8')
  : '';
const helperIsPersonal = isPersonal(helperText);

const readAllowlistPrefixes = (text) => {
  const block = text.match(
    /export const PUBLIC_API_CACHE_PREFIXES = \[([\s\S]*?)\] as const/,
  );
  if (!block) {
    return [];
  }
  return [...block[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
};

const isAllowlistedApiPath = (routePath, prefixes) =>
  prefixes.some(
    (prefix) => routePath === prefix || routePath.startsWith(`${prefix}/`),
  );

const handlerSetsPublicCache = (text) => {
  const stripped = withoutComments(text);
  if (
    handlerCacheControlValues(stripped).some((value) =>
      /\bpublic\b/i.test(value),
    )
  ) {
    return true;
  }
  if (/\bPUBLIC_API_CACHE_CONTROL\b/.test(stripped)) {
    return true;
  }
  if (/\bsetCacheHeaders\s*\([\s\S]{0,500}?public:\s*true/.test(stripped)) {
    return true;
  }
  return false;
};

const fileToApiPath = (rel) => {
  const posix = rel.split(path.sep).join('/');
  if (
    posix.startsWith('src/app/api/') &&
    /\/route\.(ts|tsx|js|jsx)$/.test(posix)
  ) {
    return posix
      .replace(/^src\/app/, '')
      .replace(/\/route\.(ts|tsx|js|jsx)$/, '');
  }
  if (posix.startsWith('src/pages/api/')) {
    return posix
      .replace(/^src\/pages/, '')
      .replace(/\/index\.(ts|tsx|js|jsx)$/, '')
      .replace(/\.(ts|tsx|js|jsx)$/, '');
  }
  return '';
};

const collectApiFiles = (dir, acc = []) => {
  if (!fs.existsSync(dir)) {
    return acc;
  }
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      collectApiFiles(abs, acc);
    } else if (/\.(ts|tsx|js|jsx)$/.test(ent.name)) {
      acc.push(abs);
    }
  }
  return acc;
};

const allowlistPrefixes = readAllowlistPrefixes(helperText);
const apiFiles = [
  ...collectApiFiles(path.join(root, 'src/app/api')),
  ...collectApiFiles(path.join(root, 'src/pages/api')),
];
for (const abs of apiFiles) {
  const rel = path.relative(root, abs);
  const routePath = fileToApiPath(rel);
  if (!routePath) {
    continue;
  }
  if (!handlerSetsPublicCache(fs.readFileSync(abs, 'utf8'))) {
    continue;
  }
  if (!isAllowlistedApiPath(routePath, allowlistPrefixes)) {
    problems.push(
      `API route ${routePath} sets public Cache-Control but is not on PUBLIC_API_CACHE_PREFIXES`,
    );
  }
}

if (
  path.resolve(vercelPath) === path.resolve(root, 'vercel.json') &&
  allowlistPrefixes.length > 0
) {
  let catchAllValue = '';
  if (parsed !== undefined && Array.isArray(parsed.headers)) {
    const catchAll = parsed.headers.find(
      (rule) =>
        rule?.source === '/api/:path*' ||
        rule?.source === '/api/(.*)' ||
        rule?.source === '/api/:path(.*)',
    );
    catchAllValue = cacheControl(catchAll);
  }
  if (!isPersonal(catchAllValue)) {
    problems.push('/api/:path* must be private, no-store');
  }
}

for (const route of HANDLER_PERSONAL_ROUTES) {
  const abs = path.join(root, route.file);
  if (!fs.existsSync(abs)) {
    continue;
  }
  const text = withoutComments(fs.readFileSync(abs, 'utf8'));
  const values = handlerCacheControlValues(text);
  const usesHelper = handlerUsesPersonalHelper(text);
  const weaker = values.some((value) => !isPersonal(value));
  const covered =
    (values.length > 0 && values.every((value) => isPersonal(value))) ||
    (values.length === 0 && usesHelper && helperIsPersonal);
  if (weaker) {
    problems.push(
      `personal route ${route.probe} needs private, no-store (handler Cache-Control is weaker)`,
    );
  } else if (!covered) {
    problems.push(`missing no-store for ${route.probe}`);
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
