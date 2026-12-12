#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Route inventory (FND-22 / ADR-0028). No dependencies beyond Node.
// Classifies each Pages and App Router route from the handler source, not from the path.
// node scripts/check-route-inventory.mjs [--root .] [--inventory docs/architecture/route-inventory.json] [--write]
import fs from 'node:fs';
import path from 'node:path';

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const inventoryPath = path.resolve(
  root,
  arg('--inventory', 'docs/architecture/route-inventory.json'),
);
const write = process.argv.includes('--write');
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const AUTH = ['public', 'authenticated', 'role-gated'];
const INPUT = ['validated', 'no-input', 'legacy'];

function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, out);
    else out.push(abs);
  }
}

function rel(abs) {
  return path.relative(root, abs).split(path.sep).join('/');
}

const PAGES_PUBLIC_API_PATHS = {
  'src/pages/api/healthz.ts': '/healthz',
  'src/pages/api/robots.txt.ts': '/robots.txt',
  'src/pages/api/sitemap.xml.ts': '/sitemap.xml',
  'src/pages/api/well-known/agent.json.ts': '/.well-known/agent.json',
};

function pagesPath(file) {
  if (PAGES_PUBLIC_API_PATHS[file]) {
    return PAGES_PUBLIC_API_PATHS[file];
  }
  const rest = file
    .replace(/^src\/pages\//, '')
    .replace(/\.(tsx|ts|jsx|js)$/, '');
  const stripped = rest.replace(/\/index$/, '');
  return stripped === 'index' ? '/' : `/${stripped}`;
}

function appPath(file) {
  if (file === 'src/app/sitemap.ts' || file === 'src/app/sitemap.tsx') {
    return '/sitemap.xml';
  }
  const rest = file
    .replace(/^src\/app\//, '')
    .replace(/\/route\.(tsx|ts|jsx|js)$/, '');
  return `/${rest}`;
}

function discover() {
  const files = [];
  walk(path.join(root, 'src/pages'), files);
  walk(path.join(root, 'src/app'), files);
  const routes = [];
  for (const abs of files) {
    const file = rel(abs);
    if (/\.(test|spec)\./.test(file)) continue;
    if (file.startsWith('src/pages/')) {
      const base = path.basename(file);
      if (base.startsWith('_')) continue;
      if (!/\.(tsx|ts|jsx|js)$/.test(file)) continue;
      const kind = file.startsWith('src/pages/api/') ? 'api' : 'page';
      routes.push({ file, router: 'pages', kind, path: pagesPath(file) });
      continue;
    }
    if (file === 'src/app/sitemap.ts' || file === 'src/app/sitemap.tsx') {
      routes.push({ file, router: 'app', kind: 'api', path: appPath(file) });
      continue;
    }
    if (/\/route\.(tsx|ts|jsx|js)$/.test(file)) {
      routes.push({ file, router: 'app', kind: 'api', path: appPath(file) });
    }
  }
  routes.sort(
    (a, b) => a.path.localeCompare(b.path) || a.file.localeCompare(b.file),
  );
  return routes;
}

function methodsOf(text, kind) {
  if (kind === 'page') return ['GET'];
  const found = new Set();
  for (const method of METHODS) {
    if (new RegExp(`export async function ${method}\\b`).test(text))
      found.add(method);
    if (new RegExp(`method !== ['"]${method}['"]`).test(text))
      found.add(method);
    if (new RegExp(`method === ['"]${method}['"]`).test(text))
      found.add(method);
  }
  const allow = text.match(/setHeader\(\s*['"]Allow['"]\s*,\s*\[([^\]]+)\]/);
  if (allow) {
    for (const method of METHODS) {
      if (
        allow[1].includes(`'${method}'`) ||
        allow[1].includes(`"${method}"`)
      ) {
        found.add(method);
      }
    }
  }
  if (found.size) return METHODS.filter((method) => found.has(method));
  return ['*'];
}

function rejectsMissingSession(text) {
  if (/status !== 200/.test(text)) return true;
  if (/!\s*sessionResponse\.data/.test(text)) return true;
  if (/!\s*session\.data/.test(text)) return true;
  if (/session\.error\s*\|\|/.test(text)) return true;
  if (/sessionResponse\.error\s*\|\|/.test(text)) return true;
  if (/if\s*\(\s*!userId\s*\)/.test(text) && /401/.test(text)) return true;
  return false;
}

function classifyAuth(text, kind) {
  const clientGate =
    kind === 'page' &&
    (/\bSponsorLayout\b/.test(text) || /\bListingBuilder\b/.test(text));
  if (
    /\bwithAgentAuth\s*\(/.test(text) ||
    /\bgetAgentSession\s*\(/.test(text)
  ) {
    return { auth: 'role-gated', failOpen: false, evidence: 'agent wrapper' };
  }
  if (
    /\brequireRole\s*\(/.test(text) ||
    /\brequirePrivilegedUser\s*\(/.test(text) ||
    /\bloadPrivilegedPage\s*\(/.test(text)
  ) {
    return { auth: 'role-gated', failOpen: false, evidence: 'admin step-up' };
  }
  if (
    /\bwithSponsorAuth\s*\(/.test(text) ||
    /\bgetSponsorSession\s*\(/.test(text) ||
    /\bvalidateSession\s*\(/.test(text) ||
    /\bvalidateListingSponsorAuth\s*\(/.test(text) ||
    /\bcheckListingSponsorAuth\s*\(/.test(text) ||
    /\bwithSponsorGssp\s*\(/.test(text) ||
    /\bsponsorPageGuard\s*\(/.test(text)
  ) {
    return { auth: 'role-gated', failOpen: false, evidence: 'sponsor wrapper' };
  }
  if (/role\s*!==\s*['"]GOD['"]/.test(text) && /status\(403\)/.test(text)) {
    return { auth: 'role-gated', failOpen: false, evidence: 'GOD gate' };
  }
  if (/\bwithAuth\s*\(/.test(text)) {
    return { auth: 'authenticated', failOpen: false, evidence: 'withAuth' };
  }
  if (/\bgetUserSession\s*\(/.test(text)) {
    if (rejectsMissingSession(text)) {
      return {
        auth: 'authenticated',
        failOpen: false,
        evidence: 'getUserSession required',
      };
    }
    return {
      auth: 'public',
      failOpen: false,
      evidence: 'getUserSession optional',
    };
  }
  if (/\bgetPrivyToken\s*\(/.test(text)) {
    if (/if\s*\(\s*!privyDid\s*\)/.test(text) && /401/.test(text)) {
      return {
        auth: 'authenticated',
        failOpen: false,
        evidence: 'getPrivyToken required',
      };
    }
    return {
      auth: 'public',
      failOpen: false,
      evidence: 'getPrivyToken optional',
    };
  }
  if (clientGate) {
    const evidence = /\bSponsorLayout\b/.test(text)
      ? 'SponsorLayout client-only'
      : 'ListingBuilder client-only';
    return { auth: 'role-gated', failOpen: true, evidence };
  }
  return { auth: 'public', failOpen: false, evidence: 'no session guard' };
}

function hasZodInput(text) {
  if (/\.safeParse\s*\(/.test(text)) return true;
  if (/\bfrom ['"]zod['"]/.test(text) && /(?<!JSON)\.parse\s*\(/.test(text)) {
    return true;
  }
  return /BodySchema\.parse\s*\(/.test(text);
}

function readsInput(text, methods) {
  if (
    /\breq\.body\b|\brequest\.json\s*\(|\brequest\.formData\s*\(|\bawait buffer\s*\(/.test(
      text,
    )
  ) {
    return true;
  }
  if (/\breq\.query\b|\bsearchParams\b/.test(text)) return true;
  return methods.some((method) => method !== 'GET' && method !== '*');
}

function classifyInput(text, kind, methods) {
  if (kind === 'page') return 'no-input';
  if (
    hasZodInput(text) &&
    (readsInput(text, methods) || methods.some((m) => m !== 'GET'))
  ) {
    return 'validated';
  }
  if (hasZodInput(text) && readsInput(text, methods)) return 'validated';
  const writes = methods.some((method) =>
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method),
  );
  if (writes && !hasZodInput(text)) return 'legacy';
  if (readsInput(text, methods) && !hasZodInput(text)) return 'legacy';
  if (methods.includes('*') && !hasZodInput(text) && /prisma\./.test(text))
    return 'legacy';
  return 'no-input';
}

function writesData(text) {
  if (/\bcreateReport\s*\(/.test(text)) return true;
  if (/\bcreateRegisteredAgent\s*\(/.test(text)) return true;
  if (/\bprisma\s*\.\s*\$transaction\s*\(/.test(text)) return true;
  return /\b(?:prisma|tx)\.\w+\.(create|update|delete|upsert|createMany|updateMany|deleteMany)\s*\(/.test(
    text,
  );
}

function notesOf(entry, text, classified) {
  const notes = [];
  if (classified.failOpen) {
    notes.push('HTML is served without a server session check');
  }
  if (classified.auth === 'public' && writesData(text)) {
    notes.push('unauthenticated write');
  }
  if (/\bwebhook\.verify\s*\(/.test(text))
    notes.push('provider signature, not a user session');
  if (/\bcreateHmac\s*\(/.test(text))
    notes.push('HMAC credential, not a user session');
  if (/\bauthorizeMailCaptureRead\s*\(/.test(text))
    notes.push('shared secret header, not a user session');
  if (
    entry.path.includes('/sponsor-dashboard/') &&
    classified.auth === 'public'
  ) {
    notes.push('sponsor-dashboard handler has no session check');
  }
  if (classified.evidence) notes.push(classified.evidence);
  return notes;
}

function classify(discovered) {
  return discovered.map((item) => {
    const text = fs.readFileSync(path.join(root, item.file), 'utf8');
    const methods = methodsOf(text, item.kind);
    const classified = classifyAuth(text, item.kind);
    const input = classifyInput(text, item.kind, methods);
    const unauthenticatedWrite =
      classified.auth === 'public' && writesData(text);
    return {
      path: item.path,
      file: item.file,
      router: item.router,
      kind: item.kind,
      methods,
      auth: classified.auth,
      input,
      failOpen: classified.failOpen,
      unauthenticatedWrite,
      notes: notesOf(item, text, classified),
    };
  });
}

function keyOf(route) {
  return `${route.path}\0${route.file}`;
}

function stable(routes, legacyBudget) {
  return {
    version: 1,
    legacyBudget,
    routes,
  };
}

function countBy(routes, field, allowed) {
  const counts = Object.fromEntries(allowed.map((name) => [name, 0]));
  for (const route of routes) counts[route[field]] += 1;
  return counts;
}

function report(doc, problems) {
  const auth = countBy(doc.routes, 'auth', AUTH);
  const input = countBy(doc.routes, 'input', INPUT);
  console.log(`routes: ${doc.routes.length}`);
  console.log(
    `auth: public ${auth.public}, authenticated ${auth.authenticated}, role-gated ${auth['role-gated']}`,
  );
  console.log(
    `input: validated ${input.validated}, no-input ${input['no-input']}, legacy ${input.legacy}`,
  );
  console.log(`legacy budget: ${doc.legacyBudget}`);
  const writes = doc.routes.filter((route) => route.unauthenticatedWrite);
  if (writes.length) {
    console.log('unauthenticated writes:');
    for (const route of writes)
      console.log(`  ${route.methods.join(',')} ${route.path} (${route.file})`);
  }
  const open = doc.routes.filter((route) => route.failOpen);
  if (open.length) {
    console.log('fail-open:');
    for (const route of open) console.log(`  ${route.path} (${route.file})`);
  }
  for (const line of problems) console.log(line);
  if (problems.length) process.exitCode = 1;
  else console.log('OK');
}

function sameRoute(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

const discovered = discover();
const routes = classify(discovered);
const legacyCount = routes.filter((route) => route.input === 'legacy').length;
const exists = fs.existsSync(inventoryPath);
const problems = [];

if (!exists && !write) {
  problems.push(`inventory missing: ${path.relative(root, inventoryPath)}`);
  report(stable(routes, legacyCount), problems);
  process.exit(process.exitCode ?? 1);
}

let budget = legacyCount;
let committed = null;
if (exists) {
  committed = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'));
  if (!Number.isInteger(committed.legacyBudget)) {
    problems.push('inventory legacyBudget is not an integer');
  } else {
    budget = committed.legacyBudget;
  }
  const committedKeys = new Set((committed.routes ?? []).map(keyOf));
  const derivedMap = new Map(routes.map((route) => [keyOf(route), route]));
  for (const route of routes) {
    if (!committedKeys.has(keyOf(route))) {
      problems.push(`inventory missing route: ${route.path} (${route.file})`);
    }
  }
  for (const route of committed.routes ?? []) {
    const derived = derivedMap.get(keyOf(route));
    if (!derived) {
      problems.push(`inventory extra route: ${route.path} (${route.file})`);
      continue;
    }
    if (!sameRoute(route, derived)) {
      problems.push(`inventory stale: ${route.path} (${route.file})`);
    }
  }
  const grandfathered = new Set(
    (committed.routes ?? [])
      .filter((route) => route.input === 'legacy')
      .map(keyOf),
  );
  for (const route of routes) {
    if (route.input === 'legacy' && !grandfathered.has(keyOf(route))) {
      problems.push(`new legacy route: ${route.path} (${route.file})`);
    }
  }
  for (const route of routes) {
    if (route.failOpen && route.path.startsWith('/earn/dashboard')) {
      problems.push(
        `fail-open sponsor dashboard: ${route.path} (${route.file})`,
      );
    }
  }
  if (legacyCount > budget) {
    problems.push(`legacy count ${legacyCount} exceeds budget ${budget}`);
  }
}

if (write) {
  const newLegacy = problems.some((line) =>
    line.startsWith('new legacy route:'),
  );
  const overBudget = problems.some((line) => line.startsWith('legacy count '));
  const dashboardOpen = problems.some((line) =>
    line.startsWith('fail-open sponsor dashboard:'),
  );
  if (exists && (newLegacy || overBudget || dashboardOpen)) {
    report(stable(routes, budget), problems);
    process.exit(1);
  }
  const nextBudget = exists ? Math.min(budget, legacyCount) : legacyCount;
  const doc = stable(routes, nextBudget);
  fs.mkdirSync(path.dirname(inventoryPath), { recursive: true });
  fs.writeFileSync(inventoryPath, `${JSON.stringify(doc, null, 2)}\n`);
  report(doc, []);
  process.exit(0);
}

if (!exists) process.exit(1);
const drift = problems.filter(
  (line) =>
    line.startsWith('inventory missing route:') ||
    line.startsWith('inventory extra route:') ||
    line.startsWith('inventory stale:'),
);
if (drift.length) {
  problems.push('run: node scripts/check-route-inventory.mjs --write');
}
report(stable(routes, budget), problems);
