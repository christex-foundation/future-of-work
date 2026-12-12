#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Post-build CSP hash inventory (ADR-0039). Writes .next/csp-manifest.json.
// node scripts/csp-hashes.mjs [--root .] [--check]
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const {
  getTurbopackChunkGroupBootstrap,
} = require('next/dist/server/get-page-files.js');
const { htmlEscapeJsonString } = require('next/dist/shared/lib/htmlescape.js');

const SCRIPT_RE = /<script\b([^>]*)>(.*?)<\/script>/gi;
const CSP_MANIFEST_REL = '.next/csp-manifest.json';
const CSP_BUNDLE_ENTRY = '.next/server/csp-manifest.json';
const OUTPUT_DIR_REL = '.next/output';
const OUTPUT_FUNCTIONS_REL = '.next/output/functions';
const SERVER_PROXY_ASSET_RE =
  /(?:^|\/)\.next\/server\/(?:src\/)?(?:middleware|proxy)\.[cm]?js$/;

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const checkOnly = process.argv.includes('--check');
const problems = [];

const sha256 = (text) =>
  `sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}`;

const walkHtml = (dir, out) => {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtml(abs, out);
    else if (entry.name.endsWith('.html')) out.push(abs);
  }
};

const executableHashesFromHtml = (html) => {
  const hashes = [];
  SCRIPT_RE.lastIndex = 0;
  let match;
  while ((match = SCRIPT_RE.exec(html)) !== null) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const id = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
    if (id && id[1] === '__NEXT_DATA__') continue;
    const typ = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i);
    if (typ && /ld\+json|json/i.test(typ[1])) continue;
    hashes.push(sha256(body));
  }
  return hashes;
};

const inventoryHtml = () => {
  const files = [];
  walkHtml(path.join(root, '.next/server/pages'), files);
  walkHtml(path.join(root, '.next/server/app'), files);
  const hashes = new Set();
  const byFile = [];
  for (const abs of files) {
    const found = executableHashesFromHtml(fs.readFileSync(abs, 'utf8'));
    byFile.push({
      file: path.relative(root, abs).split(path.sep).join('/'),
      hashes: found,
    });
    for (const hash of found) hashes.add(hash);
  }
  return { hashes, byFile };
};

const bootstrapHashesFromManifest = () => {
  const manifestPath = path.join(root, '.next/build-manifest.json');
  if (!fs.existsSync(manifestPath)) {
    problems.push('build-manifest missing');
    return new Set();
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const params = manifest.pagesChunkGroupBootstrapParams;
  const globalName = manifest.chunkLoadingGlobal;
  const hashes = new Set();
  if (!params || typeof globalName !== 'string') {
    problems.push('build-manifest missing Turbopack bootstrap params');
    return hashes;
  }
  const appOnly = new Set(['/_not-found/page', '/_global-error/page']);
  for (const page of Object.keys(params)) {
    if (page === '/_app') continue;
    const group = appOnly.has(page) ? [page] : ['/_app', page];
    const bootstrap = getTurbopackChunkGroupBootstrap(
      params,
      globalName,
      group,
    );
    if (!bootstrap) continue;
    hashes.add(sha256(htmlEscapeJsonString(bootstrap)));
  }
  return hashes;
};

const uniqueSorted = (sets) => {
  const all = new Set();
  for (const set of sets) {
    for (const item of set) all.add(item);
  }
  return [...all].sort();
};

const writeManifest = (hashes) => {
  const body = `${JSON.stringify({ hashes }, null, 2)}\n`;
  const targets = [
    path.join(root, CSP_MANIFEST_REL),
    path.join(root, '.next/server/csp-manifest.json'),
    path.join(root, '.next/standalone/.next/csp-manifest.json'),
    path.join(root, '.next/standalone/.next/server/csp-manifest.json'),
  ];
  for (const dest of targets) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, body);
  }
};

const posixRel = (abs) => path.relative(root, abs).split(path.sep).join('/');

const isRecord = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const hasVercelOutput = () => {
  try {
    return fs.statSync(path.join(root, OUTPUT_DIR_REL)).isDirectory();
  } catch {
    return false;
  }
};

const walkFuncConfigs = (dir, out) => {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const abs = path.join(dir, entry.name);
    if (entry.name.endsWith('.func')) {
      const configPath = path.join(abs, '.vc-config.json');
      if (fs.existsSync(configPath)) out.push(configPath);
      continue;
    }
    walkFuncConfigs(abs, out);
  }
};

const readJson = (abs) => {
  try {
    return { ok: true, value: JSON.parse(fs.readFileSync(abs, 'utf8')) };
  } catch {
    return { ok: false, value: undefined };
  }
};

const mentionsServerProxyAsset = (value) => SERVER_PROXY_ASSET_RE.test(value);

const isProxyFuncConfig = (parsed) => {
  if (parsed.useWebApi === true) return true;
  const name = typeof parsed.name === 'string' ? parsed.name : '';
  if (name === 'middleware' || name === 'proxy') return true;
  const handler =
    typeof parsed.handler === 'string'
      ? parsed.handler
      : typeof parsed.entrypoint === 'string'
        ? parsed.entrypoint
        : '';
  if (mentionsServerProxyAsset(handler)) return true;
  if (!isRecord(parsed.filePathMap)) return false;
  for (const [key, value] of Object.entries(parsed.filePathMap)) {
    if (mentionsServerProxyAsset(key)) return true;
    if (typeof value === 'string' && mentionsServerProxyAsset(value)) {
      return true;
    }
  }
  return false;
};

const listProxyFuncConfigs = () => {
  const found = [];
  walkFuncConfigs(path.join(root, OUTPUT_FUNCTIONS_REL), found);
  const proxy = [];
  for (const abs of found) {
    const parsed = readJson(abs);
    if (!parsed.ok || !isRecord(parsed.value)) continue;
    if (isProxyFuncConfig(parsed.value)) {
      proxy.push({ abs, value: parsed.value });
    }
  }
  return proxy;
};

const mapsManifest = (parsed) =>
  isRecord(parsed.filePathMap) &&
  parsed.filePathMap[CSP_BUNDLE_ENTRY] === CSP_BUNDLE_ENTRY;

// Vercel's Next adapter freezes function file lists in .vc-config.json
// filePathMap during onBuildComplete, inside `next build`. Post-build
// nft edits are not read. Add the hash manifest to the proxy bundle.
const patchProxyFuncConfigs = () => {
  if (!hasVercelOutput()) return [];
  const patched = [];
  for (const item of listProxyFuncConfigs()) {
    if (item.value.filePathMap === undefined) {
      item.value.filePathMap = {};
    }
    if (!isRecord(item.value.filePathMap)) {
      problems.push(`filePathMap ${posixRel(item.abs)} is not a map`);
      continue;
    }
    item.value.filePathMap[CSP_BUNDLE_ENTRY] = CSP_BUNDLE_ENTRY;
    try {
      fs.writeFileSync(item.abs, `${JSON.stringify(item.value, null, 2)}\n`);
      patched.push(posixRel(path.dirname(item.abs)));
    } catch {
      problems.push(`failed to patch ${posixRel(item.abs)}`);
    }
  }
  return patched;
};

const checkProxyFuncConfigs = () => {
  if (!hasVercelOutput()) return;
  const proxy = listProxyFuncConfigs();
  if (proxy.length === 0) {
    problems.push('proxy function missing');
    return;
  }
  for (const item of proxy) {
    if (!mapsManifest(item.value)) {
      problems.push(`unmapped ${posixRel(item.abs)}`);
    }
  }
};

const loadPolicy = async (hashes) => {
  const moduleUrl = pathToFileURL(
    path.join(repoRoot, 'src/lib/security-headers.ts'),
  ).href;
  const loaded = await import(moduleUrl);
  return {
    csp: loaded.contentSecurityPolicy('production', hashes),
    deadHosts: loaded.CSP_DEAD_HOSTS,
  };
};

const htmlInventory = inventoryHtml();
const bootstrapInventory = bootstrapHashesFromManifest();
const hashes = uniqueSorted([htmlInventory.hashes, bootstrapInventory]);

if (htmlInventory.byFile.length === 0) {
  problems.push('no prerendered HTML under .next/server/pages');
}
if (hashes.length === 0) {
  problems.push('no executable inline script hashes');
}

let patchedProxyFuncs = [];
if (!checkOnly) {
  writeManifest(hashes);
  patchedProxyFuncs = patchProxyFuncConfigs();
}

checkProxyFuncConfigs();

const manifestPath = path.join(root, CSP_MANIFEST_REL);
let manifestHashes = [];
if (fs.existsSync(manifestPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifestHashes = Array.isArray(parsed.hashes) ? parsed.hashes : [];
  } catch {
    problems.push('csp-manifest is not JSON');
  }
} else {
  problems.push('csp-manifest missing');
}

const manifestSet = new Set(manifestHashes);
for (const row of htmlInventory.byFile) {
  for (const hash of row.hashes) {
    if (!manifestSet.has(hash)) {
      problems.push(`unhashed ${row.file} ${hash}`);
    }
  }
}
for (const hash of bootstrapInventory) {
  if (!manifestSet.has(hash)) {
    problems.push(`unhashed bootstrap ${hash}`);
  }
}

const policy = await loadPolicy(manifestHashes);
const scriptSrc =
  policy.csp
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('script-src')) ?? '';
const unsafeInlineToken = `'unsafe-${'inline'}'`;
const unsafeEvalToken = `'unsafe-${'eval'}'`;
if (scriptSrc.includes(unsafeInlineToken)) {
  problems.push('production script-src still allows inline scripts');
}
if (scriptSrc.includes(unsafeEvalToken)) {
  problems.push('production script-src still allows eval');
}
for (const host of policy.deadHosts) {
  if (policy.csp.includes(host)) {
    problems.push(`dead host ${host}`);
  }
}

if (problems.length) {
  for (const line of problems) process.stderr.write(`${line}\n`);
  process.exit(1);
}

for (const rel of patchedProxyFuncs) {
  process.stdout.write(`csp-hashes proxy-bundle ${rel}\n`);
}
process.stdout.write(`csp-hashes ${hashes.length}\n`);
