#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Remove-list check (ADR-0029). No dependencies beyond the repo's typescript.
// node scripts/cleanup/check-remove-list.mjs [--root .] [--list docs/cleanup/remove-list.txt]
//   [--guard docs/cleanup/keep-guard.txt] [--markers docs/cleanup/removed]
// A feature is enforced when docs/cleanup/removed/<id>.txt exists ('/' in the id is '_').
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const listPath = path.resolve(
  root,
  arg('--list', 'docs/cleanup/remove-list.txt'),
);
const guardPath = path.resolve(
  root,
  arg('--guard', 'docs/cleanup/keep-guard.txt'),
);
const markersDir = path.resolve(root, arg('--markers', 'docs/cleanup/removed'));
const scriptRepo = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const DIRS = ['src', 'scripts', 'tests', 'public'];
const ROOT_FILES = ['prisma.config.ts', 'next.config.ts', 'vitest.config.ts'];
const CODE = /\.(tsx?|jsx?|mjs|cjs)$/;
const ASSET =
  /['"(](\/[A-Za-z0-9_\-./]+\.(?:png|jpe?g|svg|webp|gif|ico|woff2?|ttf|otf|webmanifest|mp4|vtt))['")]/g;

function loadTypescript() {
  for (const base of [root, scriptRepo]) {
    try {
      return createRequire(path.join(base, 'package.json'))('typescript');
    } catch {
      // A fixture root has no install. The repo that contains this script does.
    }
  }
  console.log('typescript not found');
  process.exit(1);
}

const ts = loadTypescript();

function globToRe(glob) {
  let source = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      i++;
      if (glob[i + 1] === '/') {
        source += '(?:.*/)?';
        i++;
      } else source += '.*';
    } else if (c === '*') source += '[^/]*';
    else if (c === '?') source += '[^/]';
    else source += c.replace(/[.+^$()|[\]\\{}]/g, '\\$&');
  }
  return new RegExp(`^${source}$`);
}

function readLines(file) {
  if (!fs.existsSync(file)) return null;
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const abs = path.join(dir, entry.name);
    const rel = path.relative(root, abs).split(path.sep).join('/');
    if (rel === 'src/generated' || rel.startsWith('src/generated/')) continue;
    if (entry.isDirectory()) walk(abs, out);
    else out.push(rel);
  }
}

const markerId = (feature) => feature.replaceAll('/', '_');
const problems = [];
const listLines = readLines(listPath);
const guardLines = readLines(guardPath);
if (!listLines)
  problems.push(`remove-list missing: ${path.relative(root, listPath)}`);
if (!guardLines)
  problems.push(`keep-guard missing: ${path.relative(root, guardPath)}`);

const entries = [];
for (const line of listLines ?? []) {
  const parts = line.split('|').map((part) => part.trim());
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    problems.push(`bad remove-list line: ${line}`);
    continue;
  }
  entries.push({ glob: parts[0], feature: parts[1], re: globToRe(parts[0]) });
}
const guards = (guardLines ?? []).map((glob) => ({ glob, re: globToRe(glob) }));

const enforced = new Set();
if (fs.existsSync(markersDir)) {
  for (const name of fs.readdirSync(markersDir)) {
    if (name.endsWith('.txt')) enforced.add(name.slice(0, -4));
  }
}
const featureOn = (feature) => enforced.has(markerId(feature));
const featuresOf = (file) => [
  ...new Set(
    entries
      .filter((entry) => entry.re.test(file))
      .map((entry) => entry.feature),
  ),
];
const fileEnforced = (file) => featuresOf(file).some(featureOn);

const files = [];
for (const dir of DIRS) walk(path.join(root, dir), files);
for (const file of ROOT_FILES)
  if (fs.existsSync(path.join(root, file))) files.push(file);

for (const guard of guards) {
  if (!files.some((file) => guard.re.test(file)))
    problems.push(`guarded path missing: ${guard.glob}`);
}
for (const file of files) {
  if (!guards.some((guard) => guard.re.test(file))) continue;
  if (featuresOf(file).length > 0)
    problems.push(`remove-list touches a guarded keep: ${file}`);
}
const sampleOf = (glob) =>
  glob
    .replaceAll('**', '__probe__/x')
    .replaceAll('*', '__probe__')
    .replaceAll('?', 'a');
for (const entry of entries) {
  if (guards.some((guard) => guard.re.test(sampleOf(entry.glob)))) {
    problems.push(`remove-list touches a guarded keep: ${entry.glob}`);
  }
}
for (const file of files) {
  if (fileEnforced(file)) problems.push(`removed path exists again: ${file}`);
}

const cfg = ts.readConfigFile(
  path.join(root, 'tsconfig.json'),
  ts.sys.readFile,
);
if (cfg.error) problems.push('unresolved import: tsconfig.json');
else {
  const tsconfig = ts.parseJsonConfigFileContent(cfg.config, ts.sys, root);
  const host = ts.createCompilerHost(tsconfig.options);
  const importers = new Map();

  const resolveSpec = (spec, fromFile) => {
    if (!spec.startsWith('.') && !spec.startsWith('@/'))
      return { external: true };
    const hit = ts.resolveModuleName(
      spec,
      path.join(root, fromFile),
      tsconfig.options,
      host,
    ).resolvedModule;
    if (hit && !hit.isExternalLibraryImport) {
      const rel = path
        .relative(root, hit.resolvedFileName)
        .split(path.sep)
        .join('/');
      if (rel.startsWith('..')) return { external: true };
      return { file: rel };
    }
    const rest = spec.startsWith('@/') ? spec.slice(2) : '';
    const base = rest.startsWith('public/')
      ? path.join(root, rest)
      : rest.startsWith('prisma/')
        ? path.join(root, 'src/generated', rest)
        : spec.startsWith('@/')
          ? path.join(root, 'src', rest)
          : path.resolve(path.dirname(path.join(root, fromFile)), spec);
    if (fs.existsSync(base) && fs.statSync(base).isFile()) {
      return { file: path.relative(root, base).split(path.sep).join('/') };
    }
    return { unresolved: true };
  };

  const specsOf = (text) => {
    const specs = new Set(
      ts
        .preProcessFile(text, true, true)
        .importedFiles.map((item) => item.fileName),
    );
    for (const match of text.matchAll(/require\(\s*['"`]([^'"`]+)['"`]\s*\)/g))
      specs.add(match[1]);
    for (const match of text.matchAll(/vi\.mock\(\s*['"`]([^'"`]+)['"`]/g))
      specs.add(match[1]);
    return specs;
  };

  for (const file of files) {
    if (!CODE.test(file) || fileEnforced(file)) continue;
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const spec of specsOf(text)) {
      const resolved = resolveSpec(spec, file);
      if (resolved.external) continue;
      if (resolved.unresolved) {
        problems.push(`unresolved import: ${file} -> ${spec}`);
        continue;
      }
      if (resolved.file.startsWith('src/generated/')) continue;
      const own = new Set(featuresOf(file));
      for (const feature of featuresOf(resolved.file)) {
        if (own.has(feature)) continue;
        if (!importers.has(feature)) importers.set(feature, new Set());
        importers.get(feature).add(file);
        if (featureOn(feature))
          problems.push(`kept imports removed: ${file} -> ${resolved.file}`);
      }
    }
    for (const match of text.matchAll(ASSET)) {
      const asset = `public${match[1]}`;
      for (const feature of featuresOf(asset)) {
        if (featureOn(feature))
          problems.push(`asset removed: ${file} -> ${asset}`);
      }
    }
    for (const entry of entries) {
      if (
        !featureOn(entry.feature) ||
        !entry.glob.startsWith('public/') ||
        /[*?]/.test(entry.glob)
      ) {
        continue;
      }
      const base = entry.glob.slice(entry.glob.lastIndexOf('/') + 1);
      const quoted = [`'${base}'`, `"${base}"`, `\`${base}\``];
      if (quoted.some((needle) => text.includes(needle))) {
        problems.push(`asset removed: ${file} -> ${entry.glob}`);
      }
    }
  }

  const seen = new Set();
  for (const entry of entries) {
    if (seen.has(entry.feature) || featureOn(entry.feature)) continue;
    seen.add(entry.feature);
    const count = files.filter((file) =>
      featuresOf(file).includes(entry.feature),
    ).length;
    const importedBy = importers.get(entry.feature)?.size ?? 0;
    console.log(
      `pending ${entry.feature}: ${count} files, ${importedBy} kept files import them`,
    );
  }
}

const unique = [...new Set(problems)];
for (const line of unique) console.log(line);
if (unique.length) process.exitCode = 1;
else console.log('OK');
