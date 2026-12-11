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
const NFT_ENTRY = 'csp-manifest.json';
const PROXY_NFT_NAME_RE = /(?:^|\/)(?:middleware|proxy)[^/]*\.nft\.json$/;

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

const walkProxyNft = (dir, out) => {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walkProxyNft(abs, out);
    else if (PROXY_NFT_NAME_RE.test(abs.split(path.sep).join('/'))) {
      out.push(abs);
    }
  }
};

const listProxyNftFiles = () => {
  const found = [];
  walkProxyNft(path.join(root, '.next/server'), found);
  walkProxyNft(path.join(root, '.next/standalone/.next/server'), found);
  return found;
};

const nftRel = (abs) => path.relative(root, abs).split(path.sep).join('/');

const readNft = (abs) => {
  try {
    return { ok: true, value: JSON.parse(fs.readFileSync(abs, 'utf8')) };
  } catch {
    return { ok: false, value: undefined };
  }
};

const nftListsManifest = (parsed) =>
  parsed !== null &&
  typeof parsed === 'object' &&
  Array.isArray(parsed.files) &&
  parsed.files.includes(NFT_ENTRY);

// Next traces nft files during `next build`, before this script writes the
// manifest. Append the relative path so Vercel packages it with the proxy.
const patchProxyNftFiles = () => {
  for (const abs of listProxyNftFiles()) {
    const parsed = readNft(abs);
    if (
      !parsed.ok ||
      parsed.value === null ||
      typeof parsed.value !== 'object' ||
      !Array.isArray(parsed.value.files)
    ) {
      continue;
    }
    if (parsed.value.files.includes(NFT_ENTRY)) continue;
    parsed.value.files.push(NFT_ENTRY);
    fs.writeFileSync(abs, `${JSON.stringify(parsed.value, null, 2)}\n`);
  }
};

const checkProxyNftFiles = () => {
  const files = listProxyNftFiles();
  if (files.length === 0) {
    problems.push('proxy nft missing');
    return;
  }
  for (const abs of files) {
    const parsed = readNft(abs);
    if (!parsed.ok) {
      problems.push(`nft ${nftRel(abs)} is not JSON`);
      continue;
    }
    if (!nftListsManifest(parsed.value)) {
      problems.push(`untraced ${nftRel(abs)}`);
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

if (!checkOnly) {
  writeManifest(hashes);
  patchProxyNftFiles();
}

checkProxyNftFiles();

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

process.stdout.write(`csp-hashes ${hashes.length}\n`);
