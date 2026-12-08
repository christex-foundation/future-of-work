import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const API_ROOTS = [
  path.resolve(process.cwd(), 'src/app/api'),
  path.resolve(process.cwd(), 'src/pages/api'),
];

const LEAK =
  /(?:error|err)\??\.message\b|(?:error|err)\.toString\s*\(|\berror:\s*(?:error|err)\s*[,}]/;

function walk(dir: string, files: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
      continue;
    }
    if (entry.name.endsWith('.ts') || entry.name.endsWith('.js')) {
      files.push(full);
    }
  }
}

function skipString(source: string, from: number): number {
  const quote = source[from];
  let i = from + 1;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === quote) {
      return i + 1;
    }
    i += 1;
  }
  return source.length;
}

function skipLineComment(source: string, from: number): number {
  const end = source.indexOf('\n', from);
  return end === -1 ? source.length : end + 1;
}

function skipBlockComment(source: string, from: number): number {
  const end = source.indexOf('*/', from + 2);
  return end === -1 ? source.length : end + 2;
}

function extractCallArgs(source: string, openParen: number): string {
  let depth = 0;
  let i = openParen;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(source, i);
      continue;
    }
    if (ch === '/' && next === '/') {
      i = skipLineComment(source, i);
      continue;
    }
    if (ch === '/' && next === '*') {
      i = skipBlockComment(source, i);
      continue;
    }
    if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(openParen + 1, i);
      }
    }
    i += 1;
  }
  return source.slice(openParen + 1);
}

function jsonCallArgs(source: string): string[] {
  const args: string[] = [];
  const pattern = /\.json\s*\(|JSON\.stringify\s*\(/g;
  let match = pattern.exec(source);
  while (match !== null) {
    const open = source.indexOf('(', match.index);
    args.push(extractCallArgs(source, open));
    match = pattern.exec(source);
  }
  return args;
}

describe('API routes do not serialise raw error text', () => {
  it('has no json() or JSON.stringify() of error.message in app/api or pages/api', () => {
    const files: string[] = [];
    for (const root of API_ROOTS) {
      walk(root, files);
    }
    expect(files.length).toBeGreaterThan(0);

    const leaks: string[] = [];
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      for (const args of jsonCallArgs(source)) {
        if (LEAK.test(args)) {
          leaks.push(
            `${path.relative(process.cwd(), file)}: ${args.trim().slice(0, 120)}`,
          );
        }
      }
    }

    expect(leaks).toEqual([]);
  });
});
