#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Scrub and guard Playwright failure artifacts before a public upload.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { E2E_SECRET_NAMES, secretMaskForms } from '../mask-e2e-secrets.mjs';

export const REDACTED = '[REDACTED]';

export const SCRUB_SECRET_NAMES = E2E_SECRET_NAMES;

/** Cookie names the app or Privy sets. Longest first. */
export const COOKIE_NAMES = [
  'privy-refresh-token',
  'privy-id-token',
  'privy-token',
  'sldtp-step-up',
  'user-id-hint',
];

export const STORAGE_KEYS = ['privy:token', 'privy:refresh_token'];

const HEADER_NAMES = ['Authorization', 'Cookie', 'Set-Cookie'];

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const JWT_RE = new RegExp(
  ['eyJ', '[A-Za-z0-9_-]+\\.', '[A-Za-z0-9_-]+\\.', '[A-Za-z0-9_-]+'].join(''),
  'g',
);

const PY_EXTRACT = [
  'import zipfile, sys',
  'zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',
].join('\n');

const PY_REZIP = [
  'import os, sys, zipfile',
  'root, out = sys.argv[1], sys.argv[2]',
  'with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:',
  '    for dirpath, _, files in os.walk(root):',
  '        for name in files:',
  '            abs_path = os.path.join(dirpath, name)',
  '            z.write(abs_path, os.path.relpath(abs_path, root))',
].join('\n');

const escapeRe = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Env secret values plus URL-encoded and base64 forms. Never logs values.
 */
export function secretValuesFromEnv(env) {
  const values = [];
  const seen = new Set();
  for (const name of SCRUB_SECRET_NAMES) {
    const raw = env[name];
    if (typeof raw !== 'string' || raw.trim().length < 4) {
      continue;
    }
    for (const form of secretMaskForms(raw.trim())) {
      if (form.length >= 4 && !seen.has(form)) {
        seen.add(form);
        values.push(form);
      }
    }
  }
  return values;
}

export function isForbiddenArtifactPath(rel) {
  const normalized = rel.split(path.sep).join('/');
  const parts = normalized.split('/');
  if (parts.includes('.auth')) {
    return true;
  }
  const base = parts[parts.length - 1] ?? '';
  if (/^storageState/i.test(base)) {
    return true;
  }
  if (base.endsWith('.webm')) {
    return true;
  }
  return false;
}

export function isUnmaskedScreenshot(rel) {
  const base = path.basename(rel);
  if (!base.toLowerCase().endsWith('.png')) {
    return false;
  }
  return base !== 'failure-masked.png';
}

const replaceAll = (text, find, replacement) => {
  if (find.length === 0 || !text.includes(find)) {
    return text;
  }
  return text.split(find).join(replacement);
};

/**
 * Redact secrets, emails, JWTs, auth headers, and cookie names in text.
 */
export function scrubText(text, secrets) {
  let out = text;
  const sorted = [...secrets].sort((a, b) => b.length - a.length);
  for (const secret of sorted) {
    out = replaceAll(out, secret, REDACTED);
  }
  out = out.replace(JWT_RE, REDACTED);
  out = out.replace(EMAIL_RE, REDACTED);
  for (const header of HEADER_NAMES) {
    const line = new RegExp(
      `(${escapeRe(header)})\\s*[:=]\\s*[^\\r\\n]+`,
      'gi',
    );
    out = out.replace(line, `$1: ${REDACTED}`);
    const json = new RegExp(`("${escapeRe(header)}")\\s*:\\s*"[^"]*"`, 'gi');
    out = out.replace(json, `$1:"${REDACTED}"`);
  }
  for (const name of [...COOKIE_NAMES, ...STORAGE_KEYS]) {
    const assigned = new RegExp(`${escapeRe(name)}\\s*=\\s*[^;\\s&"]+`, 'gi');
    out = out.replace(assigned, `${REDACTED}=${REDACTED}`);
    out = replaceAll(out, name, REDACTED);
  }
  return out;
}

const scrubBytes = (buf, secrets) => {
  if (buf.includes(0)) {
    return buf;
  }
  return Buffer.from(scrubText(buf.toString('utf8'), secrets), 'utf8');
};

const runPython = (script, args) => {
  const result = spawnSync('python3', ['-c', script, ...args], {
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || 'python failed').trim();
    throw new Error(detail.slice(0, 200));
  }
};

const withTempDir = (fn) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-scrub-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

const walkFiles = (root, out, relBase = '') => {
  if (!fs.existsSync(root)) {
    return;
  }
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const abs = path.join(root, entry.name);
    if (entry.isDirectory()) {
      walkFiles(abs, out, rel);
    } else {
      out.push({ abs, rel });
    }
  }
};

const scrubZip = (zipPath, secrets) => {
  withTempDir((dir) => {
    runPython(PY_EXTRACT, [zipPath, dir]);
    scrubTree(dir, secrets);
    const packed = `${zipPath}.scrubbed.zip`;
    runPython(PY_REZIP, [dir, packed]);
    fs.renameSync(packed, zipPath);
  });
};

/**
 * Scrub a directory tree in place. Drops session files and unmasked PNGs.
 */
export function scrubTree(root, secrets) {
  const files = [];
  walkFiles(root, files);
  for (const file of files) {
    if (isForbiddenArtifactPath(file.rel) || isUnmaskedScreenshot(file.rel)) {
      fs.rmSync(file.abs, { force: true });
      continue;
    }
    if (file.rel.toLowerCase().endsWith('.zip')) {
      scrubZip(file.abs, secrets);
      continue;
    }
    if (file.rel.toLowerCase().endsWith('.png')) {
      continue;
    }
    const buf = fs.readFileSync(file.abs);
    fs.writeFileSync(file.abs, scrubBytes(buf, secrets));
  }
}

export function findGuardHits(text, secrets) {
  const hits = [];
  const sorted = [...secrets].sort((a, b) => b.length - a.length);
  for (const secret of sorted) {
    if (secret.length >= 4 && text.includes(secret)) {
      hits.push('env-secret');
      break;
    }
  }
  EMAIL_RE.lastIndex = 0;
  if (EMAIL_RE.test(text)) {
    hits.push('email');
  }
  JWT_RE.lastIndex = 0;
  if (JWT_RE.test(text)) {
    hits.push('jwt');
  }
  for (const name of COOKIE_NAMES) {
    if (text.includes(name)) {
      hits.push(name);
    }
  }
  return hits;
}

const guardZip = (zipPath, secrets, rel, findings) => {
  withTempDir((dir) => {
    runPython(PY_EXTRACT, [zipPath, dir]);
    guardTree(dir, secrets, `${rel}!`, findings);
  });
};

/**
 * Search a tree for leftover secrets. Reports file + pattern name only.
 */
export function guardTree(root, secrets, prefix = '', findings = []) {
  const files = [];
  walkFiles(root, files);
  for (const file of files) {
    const rel = `${prefix}${file.rel}`;
    if (isForbiddenArtifactPath(file.rel)) {
      findings.push({ file: rel, pattern: 'storage-state' });
      continue;
    }
    if (isUnmaskedScreenshot(file.rel)) {
      findings.push({ file: rel, pattern: 'unmasked-screenshot' });
      continue;
    }
    if (file.rel.toLowerCase().endsWith('.zip')) {
      guardZip(file.abs, secrets, rel, findings);
      continue;
    }
    const text = fs.readFileSync(file.abs).toString('utf8');
    for (const pattern of findGuardHits(text, secrets)) {
      findings.push({ file: rel, pattern });
    }
  }
  return findings;
}

export function existingDirs(dirs) {
  return dirs.filter((dir) => fs.existsSync(dir));
}

export function scrubDirs(dirs, env) {
  const secrets = secretValuesFromEnv(env);
  for (const dir of existingDirs(dirs)) {
    scrubTree(dir, secrets);
  }
}

export function guardDirs(dirs, env) {
  const secrets = secretValuesFromEnv(env);
  const findings = [];
  for (const dir of existingDirs(dirs)) {
    guardTree(dir, secrets, `${dir.replace(/\\/g, '/')}/`, findings);
  }
  return findings;
}

const invokedAsCli = () => {
  const entry = process.argv[1];
  if (entry === undefined) {
    return false;
  }
  return path.resolve(entry) === fileURLToPath(import.meta.url);
};

const parseArgs = (argv) => {
  let mode = 'scrub';
  const dirs = [];
  for (const arg of argv) {
    if (arg === '--scrub') {
      mode = 'scrub';
      continue;
    }
    if (arg === '--guard') {
      mode = 'guard';
      continue;
    }
    if (arg.startsWith('--')) {
      throw new Error('unknown flag');
    }
    dirs.push(arg);
  }
  return { mode, dirs };
};

if (invokedAsCli()) {
  const { mode, dirs } = parseArgs(process.argv.slice(2));
  if (dirs.length === 0) {
    console.error(
      'usage: scrub-playwright-artifacts.mjs --scrub|--guard DIR...',
    );
    process.exitCode = 2;
  } else if (mode === 'scrub') {
    scrubDirs(dirs, process.env);
  } else {
    const findings = guardDirs(dirs, process.env);
    if (findings.length > 0) {
      for (const hit of findings) {
        console.error(`${hit.file}: ${hit.pattern}`);
      }
      process.exitCode = 1;
    }
  }
}
