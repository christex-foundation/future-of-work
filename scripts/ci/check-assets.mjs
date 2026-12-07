#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Media policy and unreferenced public files (FND-16).
// node scripts/ci/check-assets.mjs <media|unreferenced> [--root .]
import fs from 'node:fs';
import path from 'node:path';

const mode = process.argv[2];
const rootFlag = process.argv.indexOf('--root');
const root = path.resolve(
  rootFlag > 0 && process.argv[rootFlag + 1] ? process.argv[rootFlag + 1] : '.',
);
const HERO_MAX_BYTES = 80 * 1024;
const FORBIDDEN = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'unpkg.com',
  'next/font/google',
];
const TEXT_EXT = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.css',
  '.md',
  '.html',
  '.yml',
  '.yaml',
  '.txt',
  '.svg',
  '.webmanifest',
]);
const SKIP_DIR = new Set(['.git', 'node_modules', '.next', 'coverage', 'dist']);
const problems = [];

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIR.has(entry.name)) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, out);
    else out.push(abs);
  }
}

function rel(abs, from = root) {
  return path.relative(from, abs).split(path.sep).join('/');
}

function read(abs) {
  return fs.readFileSync(abs, 'utf8');
}

function localFontBodies(text) {
  const bodies = [];
  let from = 0;
  while (from < text.length) {
    const start = text.indexOf('localFont(', from);
    if (start === -1) break;
    const brace = text.indexOf('{', start);
    if (brace === -1) break;
    let depth = 0;
    let end = -1;
    for (let i = brace; i < text.length; i += 1) {
      if (text[i] === '{') depth += 1;
      else if (text[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end === -1) break;
    bodies.push(text.slice(brace + 1, end));
    from = end + 1;
  }
  return bodies;
}

function checkMedia() {
  const files = [];
  walk(path.join(root, 'src'), files);
  const nextConfig = path.join(root, 'next.config.ts');
  if (fs.existsSync(nextConfig)) files.push(nextConfig);
  for (const abs of files) {
    if (!/\.(ts|tsx|js|jsx|mjs|css)$/.test(abs)) continue;
    const text = read(abs);
    const file = rel(abs);
    for (const needle of FORBIDDEN) {
      if (text.includes(needle)) problems.push(`${file}: forbidden ${needle}`);
    }
    for (const body of localFontBodies(text)) {
      if (!/display:\s*['"]swap['"]/.test(body)) {
        problems.push(`${file}: localFont missing display: 'swap'`);
      }
    }
    for (const match of text.matchAll(/@font-face\s*\{([^}]+)\}/g)) {
      if (!/font-display:\s*swap/.test(match[1] ?? '')) {
        problems.push(`${file}: @font-face missing font-display: swap`);
      }
    }
    for (const match of text.matchAll(/<video\b([^>]*)>/gis)) {
      const attrs = match[1] ?? '';
      if (/autoPlay|autoplay/.test(attrs) && !/\bmuted\b/.test(attrs)) {
        problems.push(`${file}: autoplaying video is not muted`);
      }
    }
  }
  const fontFiles = [];
  walk(path.join(root, 'public'), fontFiles);
  walk(path.join(root, 'src'), fontFiles);
  for (const abs of fontFiles) {
    if (/\.(ttf|otf)$/i.test(abs)) problems.push(`non-woff2 font: ${rel(abs)}`);
  }
  for (const dir of ['public/assets/banner', 'public/assets/backgrounds']) {
    const absDir = path.join(root, dir);
    if (!fs.existsSync(absDir)) {
      problems.push(`missing hero dir: ${dir}`);
      continue;
    }
    const names = fs.readdirSync(absDir);
    for (const name of names) {
      const abs = path.join(absDir, name);
      if (!fs.statSync(abs).isFile()) continue;
      if (
        /\.(avif|webp)$/i.test(name) &&
        fs.statSync(abs).size > HERO_MAX_BYTES
      ) {
        problems.push(
          `${dir}/${name}: ${fs.statSync(abs).size} bytes exceeds ${HERO_MAX_BYTES}`,
        );
      }
      if (
        name.endsWith('.avif') &&
        !names.includes(name.replace(/\.avif$/i, '.webp'))
      ) {
        problems.push(
          `${dir}/${name}: missing ${name.replace(/\.avif$/i, '.webp')}`,
        );
      }
    }
  }
  const policyPath = path.join(root, 'src/lib/media-policy.ts');
  if (!fs.existsSync(policyPath))
    problems.push('missing src/lib/media-policy.ts');
  else {
    const policy = read(policyPath);
    if (!policy.includes('f_auto') || !policy.includes('q_auto')) {
      problems.push('media-policy missing Cloudinary f_auto/q_auto');
    }
    if (!policy.includes('prefersSaveData')) {
      problems.push('media-policy missing prefersSaveData');
    }
  }
  const headersPath = path.join(root, 'src/lib/security-headers.ts');
  if (fs.existsSync(headersPath)) {
    const headers = read(headersPath);
    if (!headers.includes("font-src 'self'")) {
      problems.push('CSP font-src is not self');
    }
    if (
      headers.includes('unpkg.com') ||
      headers.includes('fonts.googleapis.com')
    ) {
      problems.push('CSP still names font or CSS hosts');
    }
  }
}

function isAssetTemplate(template) {
  const looksPublic =
    template.startsWith('/') ||
    template.startsWith('public/') ||
    template.includes('/assets/') ||
    template.includes('public/');
  if (!looksPublic) return false;
  return /\.[A-Za-z0-9]+/.test(template.replace(/\$\{[^}]+\}/g, 'x'));
}

function globFromTemplate(template) {
  const placeholder = '___WILD___';
  const escaped = template
    .replace(/\$\{[^}]+\}/g, placeholder)
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  try {
    return new RegExp(`^${escaped.replace(/___WILD___/g, '[^/]*')}$`);
  } catch {
    return null;
  }
}

function checkUnreferenced() {
  const publicRoot = path.join(root, 'public');
  const publicFiles = [];
  walk(publicRoot, publicFiles);
  const textFiles = [];
  walk(root, textFiles);
  const hayParts = [];
  const templates = [];
  for (const abs of textFiles) {
    if (!TEXT_EXT.has(path.extname(abs).toLowerCase())) continue;
    let text;
    try {
      text = read(abs);
    } catch {
      continue;
    }
    hayParts.push(text);
    for (const match of text.matchAll(/`([^`]*\$\{[^}]+\}[^`]*)`/g)) {
      const raw = match[1] ?? '';
      if (isAssetTemplate(raw)) templates.push(raw);
    }
  }
  const hay = hayParts.join('\n');
  const globs = templates.map(globFromTemplate).filter(Boolean);
  for (const abs of publicFiles) {
    const file = rel(abs, publicRoot);
    const url = `/${file}`;
    const base = path.basename(file);
    if (
      hay.includes(url) ||
      hay.includes(file) ||
      hay.includes(`public/${file}`)
    ) {
      continue;
    }
    if (base.length >= 8 && hay.includes(base)) continue;
    if (globs.some((re) => re.test(url) || re.test(file))) continue;
    problems.push(file);
  }
}

if (mode !== 'media' && mode !== 'unreferenced') {
  fail(
    'usage: node scripts/ci/check-assets.mjs <media|unreferenced> [--root .]',
  );
}
if (mode === 'media') checkMedia();
else checkUnreferenced();

if (problems.length > 0) {
  if (mode === 'unreferenced')
    process.stdout.write('unreferenced public files:\n');
  for (const problem of problems) process.stdout.write(`${problem}\n`);
  process.exit(1);
}
process.stdout.write('OK\n');
