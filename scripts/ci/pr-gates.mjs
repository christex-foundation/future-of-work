#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PART_OF_RE = /Part of #\d+/;
const CLOSING_RE = /\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#\d+/i;
const REVALIDATE =
  'Re-validate: an allowed account removes the label and adds it again at the current head.';
const PROCESS_GLOBS = ['.github/**', 'scripts/ci/**', 'CODEOWNERS'];

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const escapeRe = (value) => value.replace(/[|\\{}()[\]^$+.*?]/g, '\\$&');

const unquote = (value) => {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
};

const globToRegExp = (glob) => {
  let source = '^';
  let i = 0;
  while (i < glob.length) {
    if (glob.startsWith('**/', i)) {
      source += '(?:.+/)?';
      i += 3;
    } else if (glob.startsWith('**', i) && i + 2 === glob.length) {
      source += '[\\s\\S]*';
      i += 2;
    } else if (glob[i] === '*') {
      source += '[^/]*';
      i += 1;
    } else if (glob[i] === '?') {
      source += '[^/]';
      i += 1;
    } else {
      source += escapeRe(glob[i] ?? '');
      i += 1;
    }
  }
  return new RegExp(`${source}$`);
};

const matchGlob = (file, glob) => globToRegExp(glob).test(file);

/**
 * Restricted YAML: `gates` path/label lists and `actors` login lists.
 */
const parseGatesYml = (text) => {
  const gates = [];
  const actors = {};
  let current = null;
  let section = null;
  let actorLabel = null;
  let mode = null;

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
        if (!actorLabel) throw new Error('gates.yml: empty actor label');
        actors[actorLabel] = [];
        continue;
      }
      if (trimmed.startsWith('- ') && actorLabel) {
        const value = unquote(trimmed.slice(2).trim());
        if (!value) throw new Error('gates.yml: empty actor');
        actors[actorLabel].push(value);
        continue;
      }
      throw new Error(`gates.yml: unexpected line: ${trimmed}`);
    }
    if (mode !== 'gates') throw new Error('gates.yml: missing gates key');
    if (trimmed === '- paths:' || trimmed === '- bases:') {
      current = { paths: [], labels: [], bases: [], basesSet: false };
      gates.push(current);
      section = trimmed === '- paths:' ? 'paths' : 'bases';
      if (section === 'bases') current.basesSet = true;
      continue;
    }
    if (trimmed === 'paths:') {
      if (!current) throw new Error('gates.yml: paths before gate');
      section = 'paths';
      continue;
    }
    if (trimmed === 'labels:') {
      if (!current) throw new Error('gates.yml: labels before paths');
      section = 'labels';
      continue;
    }
    if (trimmed === 'bases:') {
      if (!current) throw new Error('gates.yml: bases before gate');
      current.basesSet = true;
      section = 'bases';
      continue;
    }
    if (
      trimmed.startsWith('- ') &&
      (section === 'paths' || section === 'labels' || section === 'bases')
    ) {
      const value = unquote(trimmed.slice(2).trim());
      if (!value) throw new Error('gates.yml: empty list item');
      current[section].push(value);
      continue;
    }
    throw new Error(`gates.yml: unexpected line: ${trimmed}`);
  }

  if (gates.length === 0) throw new Error('gates.yml: no gates');
  for (const gate of gates) {
    if (gate.paths.length === 0)
      throw new Error('gates.yml: gate missing paths');
    if (gate.labels.length === 0)
      throw new Error('gates.yml: gate missing labels');
    if (gate.basesSet && gate.bases.length === 0)
      throw new Error('gates.yml: empty bases');
  }
  return { gates, actors };
};

const gateOnBase = (gate, baseRef) =>
  gate.bases.length === 0 || gate.bases.includes(baseRef);

const gateMatchedFiles = (gate, files) => {
  if (gate.paths.includes('**')) {
    return files.length > 0 ? [...files].sort() : ['**'];
  }
  return files
    .filter((file) => gate.paths.some((glob) => matchGlob(file, glob)))
    .sort();
};

const gateApplies = (gate, files, baseRef) => {
  if (!gateOnBase(gate, baseRef)) return false;
  if (gate.paths.includes('**')) return true;
  return files.some((file) => gate.paths.some((glob) => matchGlob(file, glob)));
};

const readPaths = () => {
  if (process.env.CHANGED_FILES !== undefined) {
    return process.env.CHANGED_FILES.split('\n').filter(Boolean);
  }
  const buf = fs.readFileSync(0);
  if (buf.length === 0) return [];
  const text = buf.toString('utf8');
  const parts = text.includes('\0') ? text.split('\0') : text.split('\n');
  return parts.map((p) => p.replace(/^\.\//, '')).filter(Boolean);
};

const parseLabels = (value) =>
  (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const evaluate = ({ files, labels, body, gates, baseRef }) => {
  const failures = [];
  if (!PART_OF_RE.test(body)) {
    failures.push({ kind: 'missing-part-of' });
  }
  const closing = body.match(CLOSING_RE);
  if (closing?.[0]) {
    failures.push({ kind: 'closing-keyword', match: closing[0] });
  }
  const labelSet = new Set(labels);
  for (const gate of gates) {
    if (!gateApplies(gate, files, baseRef)) continue;
    const matched = gateMatchedFiles(gate, files);
    if (!gate.labels.some((name) => labelSet.has(name))) {
      failures.push({
        kind: 'missing-label',
        labels: gate.labels,
        paths: matched,
      });
    }
  }
  return failures;
};

const formatFailure = (failure) => {
  if (failure.kind === 'missing-part-of') return 'missing Part of #N';
  if (failure.kind === 'closing-keyword') {
    return `closing keyword ${failure.match}`;
  }
  if (failure.kind === 'missing-label') {
    return `missing label ${failure.labels.join(' or ')} (paths: ${failure.paths.join(', ')})`;
  }
  if (failure.kind === 'missing-overlaps') return 'missing Overlaps: section';
  if (failure.kind === 'process-in-flight') {
    return `process PR in flight: #${failure.other} (paths: ${failure.paths.join(', ')})`;
  }
  if (failure.kind === 'release-ancestry') return failure.reason;
  const given = failure.sha ? ` (given at ${failure.sha})` : '';
  return `missing label ${failure.label}${given}: ${failure.reason}. ${REVALIDATE}`;
};

const gitRun = (cwd, args, input = undefined) =>
  spawnSync('git', args, { cwd, encoding: 'utf8', input });

const reachable = (cwd, sha) =>
  Boolean(sha) &&
  gitRun(cwd, ['cat-file', '-e', `${sha}^{commit}`]).status === 0;

const mergeBase = (cwd, a, b) => {
  const result = gitRun(cwd, ['merge-base', a, b]);
  if (result.status !== 0) return null;
  return result.stdout.trim() || null;
};

const diffNames = (cwd, from, to) => {
  const result = gitRun(cwd, [
    'diff',
    '--name-only',
    '--no-renames',
    '-z',
    from,
    to,
  ]);
  if (result.status !== 0) return null;
  return result.stdout.split('\0').filter(Boolean);
};

/**
 * Whitespace-sensitive hash of merge-base(base, sha)...sha on gated
 * paths only. `git patch-id --stable` ignores whitespace, which would
 * keep an old approval valid for an indent-only YAML change.
 */
const gatedPatchId = (cwd, base, sha, globs) => {
  if (!reachable(cwd, base) || !reachable(cwd, sha)) return null;
  const mb = mergeBase(cwd, base, sha);
  if (!mb) return null;
  const names = diffNames(cwd, mb, sha);
  if (!names) return null;
  const gated = names
    .filter((file) => globs.some((glob) => matchGlob(file, glob)))
    .sort();
  if (gated.length === 0) return '';
  const diff = gitRun(cwd, ['diff', '--no-renames', mb, sha, '--', ...gated]);
  if (diff.status !== 0) return null;
  return createHash('sha256').update(diff.stdout, 'utf8').digest('hex');
};

const eventTime = (raw) => {
  if (raw.event === 'committed') {
    return raw.author?.date ?? raw.committer?.date ?? null;
  }
  return raw.created_at ?? null;
};

const eventSha = (raw) => {
  if (raw.event === 'committed') return raw.sha ?? null;
  if (raw.event === 'head_ref_force_pushed') return raw.commit_id ?? null;
  return null;
};

const normalize = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.event === 'labeled') {
    const at = eventTime(raw);
    const label = raw.label?.name ?? null;
    const actor = raw.actor?.login ?? null;
    return { type: 'labeled', at, label, actor };
  }
  if (raw.event === 'committed' || raw.event === 'head_ref_force_pushed') {
    return { type: 'head', at: eventTime(raw), sha: eventSha(raw) };
  }
  return null;
};

/**
 * Head SHA when the most recent labeled event for `name` was recorded.
 * Timeline array order is GitHub's order. Equal timestamps or a missing
 * commit/force-push event before that label are ambiguous and fail closed.
 */
const headWhenLabeled = (timeline, name) => {
  const events = [];
  for (const raw of timeline) {
    const event = normalize(raw);
    if (event) events.push(event);
  }
  let labeledIdx = -1;
  for (let i = 0; i < events.length; i += 1) {
    const event = events[i];
    if (event.type === 'labeled' && event.label === name) labeledIdx = i;
  }
  if (labeledIdx < 0) {
    return { ok: false, reason: 'no labeled event' };
  }
  const labeled = events[labeledIdx];
  if (!labeled.at || !labeled.actor) {
    return { ok: false, reason: 'ambiguous labeled event' };
  }
  let head = null;
  for (let i = 0; i < labeledIdx; i += 1) {
    const event = events[i];
    if (event.type !== 'head') continue;
    if (!event.at || event.at === labeled.at || event.at > labeled.at) {
      return { ok: false, reason: 'ambiguous timeline', sha: event.sha };
    }
    head = event;
  }
  if (!head) {
    return { ok: false, reason: 'no commit event before label' };
  }
  if (!head.sha) {
    return { ok: false, reason: 'ambiguous head event' };
  }
  return { ok: true, sha: head.sha, actor: labeled.actor };
};

const MAIN_WORKFLOW_GLOB = '.github/workflows/**';

/**
 * On PRs into main, workflow files count in the gated patch even when
 * the label's own path list does not include them.
 */
const mainPatchGlobs = (baseRef, globs) => {
  if (
    baseRef !== 'main' ||
    globs.includes('**') ||
    globs.includes(MAIN_WORKFLOW_GLOB)
  ) {
    return globs;
  }
  return [...globs, MAIN_WORKFLOW_GLOB];
};

const bindLabel = ({
  name,
  timeline,
  allow,
  cwd,
  base,
  head,
  globs,
  exactHead,
}) => {
  const found = headWhenLabeled(timeline, name);
  if (!found.ok) {
    return {
      kind: 'unbound-label',
      label: name,
      sha: found.sha,
      reason: found.reason,
    };
  }
  if (!allow.includes(found.actor)) {
    return {
      kind: 'unbound-label',
      label: name,
      sha: found.sha,
      reason: `actor ${found.actor} is not allowlisted`,
    };
  }
  if (found.sha === head) return null;
  if (exactHead) {
    return {
      kind: 'unbound-label',
      label: name,
      sha: found.sha,
      reason: 'not at current head',
    };
  }
  if (!cwd || !base || !head) {
    return {
      kind: 'unbound-label',
      label: name,
      sha: found.sha,
      reason: 'incomparable gated patch',
    };
  }
  const left = gatedPatchId(cwd, base, found.sha, globs);
  const right = gatedPatchId(cwd, base, head, globs);
  if (left === null || right === null) {
    return {
      kind: 'unbound-label',
      label: name,
      sha: found.sha,
      reason: 'incomparable gated patch',
    };
  }
  if (left !== right) {
    return {
      kind: 'unbound-label',
      label: name,
      sha: found.sha,
      reason: 'gated patch changed',
    };
  }
  return null;
};

const argValue = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const value = i >= 0 ? process.argv[i + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
};

const loadConfig = () => {
  const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../..',
  );
  const configPath = path.resolve(
    argValue('--config', path.join(repoRoot, '.github/gates.yml')),
  );
  try {
    return parseGatesYml(fs.readFileSync(configPath, 'utf8'));
  } catch (error) {
    fail(error instanceof Error ? error.message : 'gates.yml: invalid');
  }
};

const loadTimeline = () => {
  if (process.env.PR_TIMELINE !== undefined) {
    try {
      const parsed = JSON.parse(process.env.PR_TIMELINE);
      if (!Array.isArray(parsed))
        fail('timeline: PR_TIMELINE must be an array');
      return parsed;
    } catch (error) {
      if (error && typeof error === 'object' && 'message' in error) {
        fail(`timeline: ${String(error.message)}`);
      }
      fail('timeline: invalid PR_TIMELINE JSON');
    }
  }
  const repo = process.env.GITHUB_REPOSITORY ?? '';
  const number = process.env.PR_NUMBER ?? '';
  if (!repo || !number) {
    fail('timeline: missing GITHUB_REPOSITORY or PR_NUMBER');
  }
  const result = spawnSync(
    'gh',
    ['api', '--paginate', `repos/${repo}/issues/${number}/timeline`],
    { encoding: 'utf8', maxBuffer: 10_000_000, env: process.env },
  );
  if (result.status !== 0) {
    fail(`timeline: ${(result.stderr || result.stdout).trim()}`);
  }
  try {
    const parsed = JSON.parse(result.stdout);
    if (!Array.isArray(parsed))
      fail('timeline: GitHub response is not an array');
    return parsed;
  } catch {
    fail('timeline: invalid GitHub response');
  }
};

const emitFailures = (failures) => {
  if (failures.length === 0) return;
  const lines = failures.map((failure) => formatFailure(failure));
  for (const line of lines) process.stderr.write(`${line}\n`);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    fs.appendFileSync(summary, `${lines.join('\n')}\n`);
  }
  process.exit(1);
};

const bindPresent = ({ config, files, labels, failures, baseRef }) => {
  const labelSet = new Set(labels);
  const needsBind = config.gates.some(
    (gate) =>
      gateApplies(gate, files, baseRef) &&
      gate.labels.some((name) => labelSet.has(name)),
  );
  if (!needsBind) return;
  const timeline = loadTimeline();
  const cwd = path.resolve(argValue('--repo', '.'));
  const base = process.env.BASE_SHA ?? '';
  const head = process.env.HEAD_SHA ?? '';
  for (const gate of config.gates) {
    if (!gateApplies(gate, files, baseRef)) continue;
    for (const name of gate.labels) {
      if (!labelSet.has(name)) continue;
      const bound = bindLabel({
        name,
        timeline,
        allow: config.actors[name] ?? [],
        cwd,
        base,
        head,
        globs: mainPatchGlobs(baseRef, gate.paths),
        exactHead: baseRef === 'main' && name === 'security-cleared',
      });
      if (bound) failures.push(bound);
    }
  }
};

/**
 * `release/*` → `main` may skip path gates only when HEAD is already
 * on `origin/develop`. Fetch or check errors fail closed.
 */
const isReleaseToMain = (baseRef, headRef) =>
  baseRef === 'main' &&
  headRef.startsWith('release/') &&
  headRef.length > 'release/'.length;

const RELEASE_FETCH_FAIL = 'release ancestry: fetch origin/develop failed';
const RELEASE_NOT_ANCESTOR =
  'release ancestry: HEAD is not an ancestor of origin/develop';
const RELEASE_CHECK_FAIL = 'release ancestry: check failed';

const checkReleaseAncestry = (cwd, headSha) => {
  if (!headSha) return { ok: false, reason: RELEASE_CHECK_FAIL };
  const fetched = gitRun(cwd, ['fetch', '--no-tags', 'origin', 'develop']);
  if (fetched.status !== 0) return { ok: false, reason: RELEASE_FETCH_FAIL };
  const check = gitRun(cwd, [
    'merge-base',
    '--is-ancestor',
    headSha,
    'origin/develop',
  ]);
  if (check.status === 0) return { ok: true };
  if (check.status === 1) return { ok: false, reason: RELEASE_NOT_ANCESTOR };
  return { ok: false, reason: RELEASE_CHECK_FAIL };
};

const isProcessPath = (file) =>
  PROCESS_GLOBS.some((glob) => matchGlob(file, glob));

const touchesProcess = (files) => files.some(isProcessPath);

/**
 * Require an Overlaps: section when the PR touches process paths.
 * The section may be a heading or a `Overlaps:` line. The colon is
 * optional. Body after the colon, or the next non-empty lines until
 * the next heading, counts. An empty section does not count.
 */
const hasOverlapsSection = (body) => {
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const match = /^#{0,3}\s*Overlaps:?\s*(.*)$/.exec(lines[i] ?? '');
    if (!match) continue;
    if ((match[1] ?? '').trim().length > 0) return true;
    for (let j = i + 1; j < lines.length; j += 1) {
      const next = lines[j] ?? '';
      if (/^#{1,6}\s+\S/.test(next)) return false;
      if (next.trim().length > 0) return true;
    }
    return false;
  }
  return false;
};

/**
 * GitHub pull file names: `filename` is the new path. A rename out of
 * a process path only appears in `previous_filename`.
 */
const processPathNames = (file) => {
  if (typeof file === 'string' && file.length > 0) return [file];
  if (!file || typeof file !== 'object') return [];
  const names = [];
  for (const key of ['filename', 'previous_filename']) {
    const value = file[key];
    if (typeof value === 'string' && value.length > 0) names.push(value);
  }
  return names;
};

const flattenProcessFiles = (files) => {
  if (!Array.isArray(files)) return [];
  return files.flatMap(processPathNames);
};

const parseProcessPrs = () => {
  if (process.env.PROCESS_OPEN_PRS !== undefined) {
    try {
      const parsed = JSON.parse(process.env.PROCESS_OPEN_PRS);
      if (!Array.isArray(parsed)) {
        fail('process PRs: PROCESS_OPEN_PRS must be an array');
      }
      return parsed
        .filter((pr) => pr && pr.draft !== true)
        .map((pr) => ({
          number: pr.number,
          files: flattenProcessFiles(pr.files ?? []),
        }));
    } catch (error) {
      if (error && typeof error === 'object' && 'message' in error) {
        fail(`process PRs: ${String(error.message)}`);
      }
      fail('process PRs: invalid PROCESS_OPEN_PRS JSON');
    }
  }
  if (process.env.GITHUB_ACTIONS !== 'true') return [];
  const repo = process.env.GITHUB_REPOSITORY ?? '';
  if (!repo) fail('process PRs: missing GITHUB_REPOSITORY');
  const list = spawnSync(
    'gh',
    ['api', '--paginate', `repos/${repo}/pulls?state=open&per_page=100`],
    { encoding: 'utf8', maxBuffer: 10_000_000, env: process.env },
  );
  if (list.status !== 0) {
    fail(`process PRs: ${(list.stderr || list.stdout).trim()}`);
  }
  let pulls;
  try {
    pulls = JSON.parse(list.stdout);
  } catch {
    fail('process PRs: invalid GitHub response');
  }
  if (!Array.isArray(pulls)) {
    fail('process PRs: GitHub response is not an array');
  }
  const current = Number(process.env.PR_NUMBER ?? '0');
  const others = pulls.filter(
    (pr) =>
      pr &&
      typeof pr === 'object' &&
      pr.draft !== true &&
      Number(pr.number) !== current,
  );
  return others.map((pr) => {
    const number = Number(pr.number);
    const filesRes = spawnSync(
      'gh',
      ['api', '--paginate', `repos/${repo}/pulls/${number}/files?per_page=100`],
      { encoding: 'utf8', maxBuffer: 10_000_000, env: process.env },
    );
    if (filesRes.status !== 0) {
      fail(
        `process PRs: #${number} files ${(filesRes.stderr || filesRes.stdout).trim()}`,
      );
    }
    let files;
    try {
      files = JSON.parse(filesRes.stdout);
    } catch {
      fail(`process PRs: #${number} invalid files`);
    }
    if (!Array.isArray(files)) {
      fail(`process PRs: #${number} files not an array`);
    }
    return {
      number,
      files: flattenProcessFiles(files),
    };
  });
};

const checkProcessExclusive = () => {
  const current = Number(process.env.PR_NUMBER ?? '0');
  const others = parseProcessPrs();
  for (const other of others) {
    if (Number(other.number) === current) continue;
    const hit = (other.files ?? []).filter((file) => isProcessPath(file));
    if (hit.length > 0) {
      return {
        kind: 'process-in-flight',
        other: Number(other.number),
        paths: [...hit].sort(),
      };
    }
  }
  return null;
};

const checkProcessRules = (files, body, failures) => {
  if (!touchesProcess(files)) return;
  if (!hasOverlapsSection(body)) {
    failures.push({ kind: 'missing-overlaps' });
  }
  const inFlight = checkProcessExclusive();
  if (inFlight) failures.push(inFlight);
};

const runCheck = (config) => {
  const files = readPaths();
  const labels = parseLabels(process.env.PR_LABELS);
  const body = process.env.PR_BODY ?? '';
  const baseRef = process.env.BASE_REF ?? '';
  const headRef = process.env.HEAD_REF ?? '';
  if (isReleaseToMain(baseRef, headRef)) {
    const cwd = path.resolve(argValue('--repo', '.'));
    const head = process.env.HEAD_SHA ?? '';
    const ancestry = checkReleaseAncestry(cwd, head);
    if (!ancestry.ok) {
      emitFailures([{ kind: 'release-ancestry', reason: ancestry.reason }]);
      return;
    }
    const failures = evaluate({
      files: [],
      labels,
      body,
      gates: config.gates,
      baseRef,
    });
    if (!labels.includes('cto-approved')) {
      failures.push({
        kind: 'missing-label',
        labels: ['cto-approved'],
        paths: ['release to main'],
      });
    } else {
      const bound = bindLabel({
        name: 'cto-approved',
        timeline: loadTimeline(),
        allow: config.actors['cto-approved'] ?? [],
        cwd,
        base: process.env.BASE_SHA ?? '',
        head,
        globs: mainPatchGlobs(baseRef, ['**']),
        exactHead: false,
      });
      if (bound) failures.push(bound);
    }
    bindPresent({ config, files: [], labels, failures, baseRef });
    checkProcessRules(files, body, failures);
    emitFailures(failures);
    return;
  }
  const failures = evaluate({
    files,
    labels,
    body,
    gates: config.gates,
    baseRef,
  });
  bindPresent({ config, files, labels, failures, baseRef });
  checkProcessRules(files, body, failures);
  emitFailures(failures);
};

const invoked =
  process.argv[1] !== undefined &&
  path.normalize(fileURLToPath(import.meta.url)) ===
    path.normalize(path.resolve(process.argv[1]));

if (invoked) {
  runCheck(loadConfig());
}
