// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export const SECRET_GUARD =
  "github.event_name != 'pull_request' && github.ref == 'refs/heads/develop'";

const SECRET_EXPR =
  /secrets(?:\.[A-Z0-9_]+|\['[A-Z0-9_]+'\]|\["[A-Z0-9_]+"\])/g;

interface YamlLine {
  readonly indent: number;
  readonly content: string;
  readonly empty: boolean;
  readonly comment: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function stripInlineComment(content: string): string {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];
    if (quote !== null) {
      if (ch === quote && content[i - 1] !== '\\') {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (
      ch === '#' &&
      (i === 0 || content[i - 1] === ' ' || content[i - 1] === '\t')
    ) {
      return content.slice(0, i).trimEnd();
    }
  }
  return content;
}

function linesOf(text: string): YamlLine[] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  return source.split(/\r?\n/).map((raw) => {
    const trimmedStart = raw.trimStart();
    if (trimmedStart.length === 0) {
      return { indent: 0, content: '', empty: true, comment: false };
    }
    if (trimmedStart.startsWith('#')) {
      return { indent: 0, content: '', empty: false, comment: true };
    }
    return {
      indent: raw.length - trimmedStart.length,
      content: stripInlineComment(trimmedStart),
      empty: false,
      comment: false,
    };
  });
}

function unquote(raw: string): string {
  if (
    (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) ||
    (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2)
  ) {
    return raw.slice(1, -1);
  }
  return raw;
}

function parseScalar(raw: string): unknown {
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed === '~' ||
    trimmed === 'null' ||
    trimmed === 'Null' ||
    trimmed === 'NULL'
  ) {
    return null;
  }
  if (trimmed === 'true' || trimmed === 'True' || trimmed === 'TRUE') {
    return true;
  }
  if (trimmed === 'false' || trimmed === 'False' || trimmed === 'FALSE') {
    return false;
  }
  return unquote(trimmed);
}

function splitFlow(raw: string): string[] {
  const inner = raw.slice(1, -1).trim();
  if (inner.length === 0) {
    return [];
  }
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let depth = 0;
  for (const ch of inner) {
    if (quote !== null) {
      current += ch;
      if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '[' || ch === '{') {
      depth += 1;
      current += ch;
      continue;
    }
    if (ch === ']' || ch === '}') {
      depth -= 1;
      current += ch;
      continue;
    }
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim().length > 0) {
    parts.push(current.trim());
  }
  return parts;
}

function parseFlow(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return splitFlow(trimmed).map((part) => parseFlow(part));
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    const record: Record<string, unknown> = {};
    for (const part of splitFlow(trimmed)) {
      const split = splitKeyValue(part);
      if (split === undefined) {
        continue;
      }
      record[split.key] = parseFlow(split.value);
    }
    return record;
  }
  return parseScalar(trimmed);
}

function splitKeyValue(
  content: string,
): { readonly key: string; readonly value: string } | undefined {
  const match = /^([^:]+):(?:\s+(.*))?$/.exec(content);
  if (match === null) {
    return undefined;
  }
  return { key: unquote(match[1]?.trim() ?? ''), value: match[2] ?? '' };
}

function skipNoise(lines: YamlLine[], index: number): number {
  let next = index;
  while (next < lines.length) {
    const line = lines[next];
    if (line === undefined || (!line.empty && !line.comment)) {
      break;
    }
    next += 1;
  }
  return next;
}

function parseBlockScalar(
  lines: YamlLine[],
  index: number,
  indent: number,
): { readonly value: string; readonly next: number } {
  const chunks: string[] = [];
  let next = index;
  while (next < lines.length) {
    const line = lines[next];
    if (line === undefined) {
      break;
    }
    if (line.empty || line.comment) {
      chunks.push('');
      next += 1;
      continue;
    }
    if (line.indent <= indent) {
      break;
    }
    chunks.push(line.content);
    next += 1;
  }
  return { value: chunks.join('\n').trimEnd(), next };
}

function parseValue(
  lines: YamlLine[],
  index: number,
  minIndent: number,
): { readonly value: unknown; readonly next: number } {
  const start = skipNoise(lines, index);
  const line = lines[start];
  if (line === undefined || line.indent < minIndent) {
    return { value: null, next: start };
  }
  if (line.content.startsWith('- ') || line.content === '-') {
    return parseSequence(lines, start, line.indent);
  }
  return parseMapping(lines, start, line.indent);
}

function parseSequence(
  lines: YamlLine[],
  index: number,
  indent: number,
): { readonly value: unknown[]; readonly next: number } {
  const items: unknown[] = [];
  let next = index;
  while (next < lines.length) {
    const line = lines[next];
    if (line === undefined) {
      break;
    }
    if (line.empty || line.comment) {
      next += 1;
      continue;
    }
    if (line.indent !== indent || !line.content.startsWith('-')) {
      break;
    }
    const rest = line.content.slice(1).trim();
    if (rest.length === 0) {
      const nested = parseValue(lines, next + 1, indent + 1);
      items.push(nested.value);
      next = nested.next;
      continue;
    }
    const kv = splitKeyValue(rest);
    if (kv !== undefined) {
      const mapStart: YamlLine[] = [
        { indent: indent + 2, content: rest, empty: false, comment: false },
        ...lines.slice(next + 1),
      ];
      const nested = parseMapping(mapStart, 0, indent + 2);
      items.push(nested.value);
      next = next + nested.next;
      continue;
    }
    if (rest === '|' || rest === '>') {
      const block = parseBlockScalar(lines, next + 1, indent);
      items.push(block.value);
      next = block.next;
      continue;
    }
    items.push(parseFlow(rest));
    next += 1;
  }
  return { value: items, next };
}

function parseMapping(
  lines: YamlLine[],
  index: number,
  indent: number,
): { readonly value: Record<string, unknown>; readonly next: number } {
  const record: Record<string, unknown> = {};
  let next = index;
  while (next < lines.length) {
    const line = lines[next];
    if (line === undefined) {
      break;
    }
    if (line.empty || line.comment) {
      next += 1;
      continue;
    }
    if (line.indent < indent) {
      break;
    }
    if (line.indent > indent) {
      break;
    }
    if (line.content.startsWith('-')) {
      break;
    }
    const kv = splitKeyValue(line.content);
    if (kv === undefined) {
      next += 1;
      continue;
    }
    const valueText = kv.value.trim();
    if (valueText === '|' || valueText === '>') {
      const block = parseBlockScalar(lines, next + 1, indent);
      record[kv.key] = block.value;
      next = block.next;
      continue;
    }
    if (valueText.length > 0) {
      record[kv.key] = parseFlow(valueText);
      next += 1;
      continue;
    }
    const nested = parseValue(lines, next + 1, indent + 1);
    record[kv.key] = nested.value;
    next = nested.next;
  }
  return { value: record, next };
}

/**
 * Parse a GitHub Actions workflow document. Covers mappings, sequences,
 * flow collections, and `|` / `>` block scalars used in this repo.
 */
function parseWorkflowYaml(text: string): unknown {
  const lines = linesOf(text);
  const parsed = parseValue(lines, 0, 0);
  return parsed.value;
}

function secretExprsIn(text: string): readonly string[] {
  return [...text.matchAll(SECRET_EXPR)].map((match) => match[0]);
}

function stringifyIf(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value === null || value === undefined) {
    return '';
  }
  return String(value);
}

function triggersOnPullRequest(onValue: unknown): boolean {
  if (typeof onValue === 'string') {
    return unquote(onValue) === 'pull_request';
  }
  if (Array.isArray(onValue)) {
    return onValue.some((item) => triggersOnPullRequest(item));
  }
  if (isRecord(onValue)) {
    return Object.keys(onValue).includes('pull_request');
  }
  return false;
}

function secretBindingsIn(
  value: unknown,
  path: string,
): readonly string[] {
  if (typeof value === 'string') {
    return secretExprsIn(value).map((expr) => `${path}: ${expr}`);
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      secretBindingsIn(item, `${path}[${index}]`),
    );
  }
  if (!isRecord(value)) {
    return [];
  }
  const found: string[] = [];
  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    if (key === 'secrets') {
      if (child === 'inherit') {
        found.push(`${path}.secrets: inherit`);
        continue;
      }
      found.push(`${path}.secrets`);
    }
    found.push(...secretBindingsIn(child, childPath));
  }
  return found;
}

function jobIsGuarded(job: Record<string, unknown>): boolean {
  const clause = stringifyIf(job.if).replace(/\s+/g, ' ');
  return clause.includes(SECRET_GUARD);
}

/**
 * Secret bindings on jobs that run for `pull_request` without
 * {@link SECRET_GUARD}, including `secrets['NAME']`, `secrets["NAME"]`,
 * and `secrets: inherit`.
 */
export function unguardedPullRequestSecretBindings(
  workflow: string,
): readonly string[] {
  const doc = parseWorkflowYaml(workflow);
  if (!isRecord(doc)) {
    return [];
  }
  const found: string[] = [];
  found.push(...secretBindingsIn(doc.env, 'env'));
  found.push(...secretBindingsIn(doc.defaults, 'defaults'));
  const preambleKeys = Object.keys(doc).filter((key) => key !== 'jobs');
  for (const key of preambleKeys) {
    if (key === 'env' || key === 'defaults' || key === 'on') {
      continue;
    }
    found.push(...secretBindingsIn(doc[key], key));
  }
  if (!triggersOnPullRequest(doc.on)) {
    return found;
  }
  if (!isRecord(doc.jobs)) {
    return found;
  }
  for (const [name, job] of Object.entries(doc.jobs)) {
    if (!isRecord(job)) {
      continue;
    }
    const refs = secretBindingsIn(job, `jobs.${name}`);
    if (refs.length === 0) {
      continue;
    }
    if (!jobIsGuarded(job)) {
      found.push(...refs);
    }
  }
  return found;
}
