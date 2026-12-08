#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Build docs/security/semgrep-register.md from a Semgrep JSON scan.
//
//   semgrep scan \
//     --config p/javascript --config p/typescript --config p/react \
//     --config p/nextjs --config p/nodejs --config p/secrets \
//     --config /path/to/engineering-standards/semgrep.yml \
//     --severity ERROR --severity WARNING --metrics=off \
//     --exclude .christex-standards --json --output /tmp/semgrep.json .
//
//   node scripts/security/semgrep-register.mjs \
//     --json /tmp/semgrep.json --expiry 2027-02-28 --write
//
//   node scripts/security/semgrep-register.mjs --scan --expiry 2027-02-28 --write
//     (needs --standards or CHRISTEX_STANDARDS or .christex-standards/semgrep.yml)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OWNER = 'FoW tech lead';
const PACKS = [
  'p/javascript',
  'p/typescript',
  'p/react',
  'p/nextjs',
  'p/nodejs',
  'p/secrets',
];
const PIN = 'e6e3097f44b5f8b9b2985c139b8ca5e4104df7c3';
const LOW_JSON_PATHS = new Set([
  'src/app/api/sponsor-dashboard/listing/[id]/publish/route.ts',
  'src/app/api/sponsor-dashboard/listing/[id]/update/route.ts',
]);

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i > 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const root = path.resolve(arg('--root', '.'));
const expiry = arg('--expiry', '2027-02-28');
if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry)) {
  process.stderr.write(`--expiry must be YYYY-MM-DD, got ${expiry}\n`);
  process.exit(1);
}
const outPath = path.resolve(
  root,
  arg('--out', 'docs/security/semgrep-register.md'),
);
const write = process.argv.includes('--write');
const scan = process.argv.includes('--scan');

function standardsYml() {
  const fromFlag = arg('--standards', '');
  const candidates = [
    fromFlag,
    process.env.CHRISTEX_STANDARDS,
    path.join(root, '.christex-standards/semgrep.yml'),
    '/tmp/christex-standards/semgrep.yml',
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const resolved = path.resolve(candidate);
    const file = resolved.endsWith('semgrep.yml')
      ? resolved
      : path.join(resolved, 'semgrep.yml');
    if (fs.existsSync(file)) return file;
  }
  return '';
}

function loadJson() {
  const jsonPath = arg('--json', '');
  if (jsonPath) {
    return JSON.parse(fs.readFileSync(path.resolve(jsonPath), 'utf8'));
  }
  if (!scan) {
    process.stderr.write('pass --json <file> or --scan\n');
    process.exit(1);
  }
  const rules = standardsYml();
  if (!rules) {
    process.stderr.write(
      'Christex semgrep.yml not found. Pass --standards or set CHRISTEX_STANDARDS.\n',
    );
    process.exit(1);
  }
  const args = [];
  for (const pack of PACKS) args.push('--config', pack);
  args.push(
    '--config',
    rules,
    '--severity',
    'ERROR',
    '--severity',
    'WARNING',
    '--metrics=off',
    '--exclude',
    '.christex-standards',
    '--json',
    '.',
  );
  const result = spawnSync('semgrep', ['scan', ...args], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (!result.stdout) {
    process.stderr.write(result.stderr || 'semgrep produced no JSON\n');
    process.exit(result.status ?? 1);
  }
  return JSON.parse(result.stdout);
}

function ruleId(checkId) {
  const marker = 'christex.scs.';
  const i = checkId.lastIndexOf(marker);
  if (i >= 0) return checkId.slice(i);
  return checkId;
}

function severityOf(raw, file, rule) {
  if (
    rule === 'christex.scs.rule6.raw-json-unparsed' &&
    LOW_JSON_PATHS.has(file)
  ) {
    return 'Low';
  }
  const value = String(raw || '').toUpperCase();
  if (value === 'ERROR') return 'High';
  if (value === 'WARNING') return 'Medium';
  if (value === 'INFO') return 'Low';
  return value || 'High';
}

function isMoveFirst(file) {
  const f = file.split(path.sep).join('/');
  if (f.includes('/api/user/') || f.includes('/pages/api/user/')) return true;
  if (/\/wallet\/(activity|assets|create-signed-transaction)(\/|$)/.test(f)) {
    return true;
  }
  if (/\/image\/(sign|delete)(\/|$)/.test(f)) return true;
  if (f.includes('complete-profile')) return true;
  if (f.includes('pro/upgrade')) return true;
  if (f.includes('bookmark/toggle')) return true;
  if (
    f.includes('sponsor-dashboard') &&
    /(announce|scout|publish|update|delete|unpublish|draft|submissions\/ai)/.test(
      f,
    )
  ) {
    return true;
  }
  return false;
}

function statusOf(rule, file) {
  if (rule.includes('no-db-in-routes')) return 'debt';
  if (
    rule === 'christex.scs.rule6.raw-json-unparsed' &&
    LOW_JSON_PATHS.has(file)
  ) {
    return 'open';
  }
  return 'open';
}

function reasonOf(rule, file, status) {
  if (status === 'debt') {
    const prefix = isMoveFirst(file)
      ? 'Move-first when the data layer lands. '
      : '';
    return `${prefix}ADR-0028: move queries to src/lib/server/data`;
  }
  if (
    rule === 'christex.scs.rule6.raw-json-unparsed' &&
    LOW_JSON_PATHS.has(file)
  ) {
    return 'Listing form body is validated downstream by validateListing; schema at the handler edge is too large for this PR';
  }
  return 'True positive; fix when touched';
}

function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, out);
    else out.push(abs);
  }
}

function nosemgrepRows() {
  const files = [];
  walk(path.join(root, 'src'), files);
  const rows = [];
  const re = /nosemgrep:\s*(\S+)\s+--\s+(.+)$/;
  for (const abs of files) {
    if (!/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(abs)) continue;
    const rel = path.relative(root, abs).split(path.sep).join('/');
    const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      const match = line.match(re);
      if (!match) return;
      rows.push({
        rule: ruleId(match[1]),
        path: `${rel}:${i + 1}`,
        severity: 'High',
        status: 'false-positive',
        reason: match[2].replace(/\s*\*\/.*$/, '').trim(),
        owner: OWNER,
        expiry,
      });
    });
  }
  return rows;
}

function findingRows(data) {
  const results = Array.isArray(data.results) ? data.results : [];
  return results.map((result) => {
    const rule = ruleId(result.check_id);
    const file = String(result.path || '')
      .split(path.sep)
      .join('/');
    const line = result.start?.line ?? 0;
    const status = statusOf(rule, file);
    return {
      rule,
      path: `${file}:${line}`,
      severity: severityOf(result.extra?.severity, file, rule),
      status,
      reason: reasonOf(rule, file, status),
      owner: OWNER,
      expiry,
    };
  });
}

function cmp(a, b) {
  return (
    a.rule.localeCompare(b.rule) ||
    a.path.localeCompare(b.path) ||
    a.status.localeCompare(b.status)
  );
}

function mdCell(value) {
  return String(value).replace(/\|/g, '\\|');
}

function counts(rows) {
  const byStatus = {};
  const bySev = {};
  const byArea = {};
  for (const row of rows) {
    byStatus[row.status] = (byStatus[row.status] || 0) + 1;
    bySev[row.severity] = (bySev[row.severity] || 0) + 1;
    const area = row.rule.replace(/^christex\.scs\./, '');
    byArea[area] = byArea[area] || {};
    byArea[area][row.status] = (byArea[area][row.status] || 0) + 1;
  }
  return { byStatus, bySev, byArea };
}

function render(rows) {
  const { byStatus, bySev, byArea } = counts(rows);
  const lines = [
    '<!-- SPDX-License-Identifier: AGPL-3.0-only -->',
    '',
    '# Semgrep findings register',
    '',
    'Generated. Do not edit by hand. Owner is the role **FoW tech lead**. Expiry is the R1 release review date.',
    '',
    'Regenerate (ruleset pin `' + PIN + '`, Semgrep CE packs + `semgrep.yml`):',
    '',
    '```bash',
    'semgrep scan \\',
    '  --config p/javascript --config p/typescript --config p/react \\',
    '  --config p/nextjs --config p/nodejs --config p/secrets \\',
    '  --config /path/to/engineering-standards/semgrep.yml \\',
    '  --severity ERROR --severity WARNING --metrics=off \\',
    '  --exclude .christex-standards --json --output /tmp/semgrep.json .',
    `node scripts/security/semgrep-register.mjs --json /tmp/semgrep.json --expiry ${expiry} --write`,
    '```',
    '',
    'Or `node scripts/security/semgrep-register.mjs --scan --expiry ' +
      expiry +
      ' --write` when `CHRISTEX_STANDARDS` or `.christex-standards/semgrep.yml` is present.',
    '',
    'Inline `nosemgrep` is only for confirmed false positives (rule id and reason on the same line). Remaining `no-db-in-routes` rows are ADR-0028 debt, not accepted High findings. Listing publish/update `request.json` rows are open Low until a handler-edge schema exists.',
    '',
    '## Counts',
    '',
    '| Status | Count |',
    '| --- | ---: |',
  ];
  for (const status of ['false-positive', 'debt', 'open', 'fixed']) {
    if (byStatus[status]) {
      lines.push(`| ${status} | ${byStatus[status]} |`);
    }
  }
  lines.push('', '| Severity | Count |', '| --- | ---: |');
  for (const sev of ['High', 'Medium', 'Low']) {
    if (bySev[sev]) lines.push(`| ${sev} | ${bySev[sev]} |`);
  }
  lines.push('', '| Rule | Status | Count |', '| --- | --- | ---: |');
  const areas = Object.keys(byArea).sort();
  for (const area of areas) {
    const statuses = Object.keys(byArea[area]).sort();
    for (const status of statuses) {
      lines.push(`| \`${area}\` | ${status} | ${byArea[area][status]} |`);
    }
  }
  lines.push(
    '',
    '## Register',
    '',
    '| Rule | Path | Severity | Status | Reason | Owner | Expiry |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const row of rows) {
    lines.push(
      `| \`${mdCell(row.rule)}\` | \`${mdCell(row.path)}\` | ${mdCell(row.severity)} | ${mdCell(row.status)} | ${mdCell(row.reason)} | ${mdCell(row.owner)} | ${mdCell(row.expiry)} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}

const data = loadJson();
const rows = [...nosemgrepRows(), ...findingRows(data)].sort(cmp);
const markdown = render(rows);
if (write) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, markdown);
  process.stdout.write(
    `wrote ${path.relative(root, outPath)} (${rows.length} rows)\n`,
  );
} else {
  process.stdout.write(markdown);
}
