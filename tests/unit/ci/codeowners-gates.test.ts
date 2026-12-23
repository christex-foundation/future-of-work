// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

const unquote = (value: string): string => {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
};

interface Gate {
  readonly paths: string[];
  readonly labels: string[];
  readonly bases: string[];
}

const parseGates = (
  text: string,
): { readonly gates: Gate[]; readonly actors: Record<string, string[]> } => {
  const gates: Gate[] = [];
  const actors: Record<string, string[]> = {};
  let current: Gate | null = null;
  let section: 'paths' | 'labels' | 'bases' | null = null;
  let mode: 'gates' | 'actors' | null = null;
  let actorLabel: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    if (trimmed === 'gates:') {
      mode = 'gates';
      current = null;
      section = null;
      continue;
    }
    if (trimmed === 'actors:') {
      mode = 'actors';
      current = null;
      section = null;
      actorLabel = null;
      continue;
    }
    if (mode === 'actors') {
      if (trimmed.endsWith(':') && !trimmed.startsWith('- ')) {
        actorLabel = unquote(trimmed.slice(0, -1).trim());
        actors[actorLabel] = [];
        continue;
      }
      if (trimmed.startsWith('- ') && actorLabel) {
        const logins = actors[actorLabel];
        if (logins) logins.push(unquote(trimmed.slice(2).trim()));
      }
      continue;
    }
    if (trimmed === '- paths:' || trimmed === '- bases:') {
      current = { paths: [], labels: [], bases: [] };
      gates.push(current);
      section = trimmed === '- paths:' ? 'paths' : 'bases';
      continue;
    }
    if (trimmed === 'paths:' || trimmed === 'labels:' || trimmed === 'bases:') {
      section = trimmed.slice(0, -1) as 'paths' | 'labels' | 'bases';
      continue;
    }
    if (trimmed.startsWith('- ') && current && section) {
      current[section].push(unquote(trimmed.slice(2).trim()));
    }
  }
  return { gates, actors };
};

const globToCodeowners = (glob: string): string | null => {
  if (glob === '**') return null;
  if (glob.endsWith('/**')) return `${glob.slice(0, -3)}/`;
  return glob;
};

const parseCodeowners = (
  text: string,
): ReadonlyArray<{ readonly pattern: string; readonly owners: string[] }> => {
  const rows: { readonly pattern: string; readonly owners: string[] }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const parts = trimmed.split(/\s+/);
    const pattern = parts[0];
    if (!pattern) continue;
    rows.push({ pattern, owners: parts.slice(1) });
  }
  return rows;
};

describe('CODEOWNERS mirrors gates.yml', () => {
  it('has a CODEOWNERS line for every gated path except **', () => {
    const gatesYml = readFileSync(
      path.join(repoRoot, '.github/gates.yml'),
      'utf8',
    );
    const codeowners = parseCodeowners(
      readFileSync(path.join(repoRoot, '.github/CODEOWNERS'), 'utf8'),
    );
    const { gates, actors } = parseGates(gatesYml);
    const missing: string[] = [];
    for (const gate of gates) {
      const owner = actors[gate.labels[0] ?? '']?.[0];
      expect(owner).toBeTruthy();
      const want = `@${owner}`;
      for (const glob of gate.paths) {
        const pattern = globToCodeowners(glob);
        if (pattern === null) continue;
        const row = codeowners.find((entry) => entry.pattern === pattern);
        if (!row?.owners.includes(want)) {
          missing.push(`${pattern} ${want}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('requires cto-approved and qa-approved only on main and master', () => {
    const { gates } = parseGates(
      readFileSync(path.join(repoRoot, '.github/gates.yml'), 'utf8'),
    );
    expect(gates.length).toBeGreaterThan(0);
    for (const gate of gates) {
      const [label] = gate.labels;
      if (label === 'cto-approved' || label === 'qa-approved') {
        expect(gate.bases).toEqual(['main', 'master']);
      } else if (label === 'deps-approved') {
        expect(gate.bases).toEqual([]);
      } else if (label === 'security-cleared') {
        expect(gate.bases).toEqual(['main']);
      }
    }
  });
});
