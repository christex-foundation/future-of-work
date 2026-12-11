// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/check-assets.mjs');

interface CheckerResult {
  readonly status: number;
  readonly stdout: string;
}

const roots: string[] = [];

afterEach(() => {
  for (const dir of roots.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const runChecker = (mode: string, root: string): CheckerResult => {
  const result = spawnSync(process.execPath, [script, mode, '--root', root], {
    encoding: 'utf8',
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
  };
};

const writeTree = (files: Readonly<Record<string, string>>): string => {
  const root = mkdtempSync(path.join(tmpdir(), 'check-assets-'));
  roots.push(root);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(root, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return root;
};

describe('check-assets media', () => {
  it('accepts the repo', () => {
    const result = runChecker('media', repoRoot);
    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails Google Fonts CSS, missing swap, and an autoplaying unmuted video', () => {
    const root = writeTree({
      'src/lib/media-policy.ts':
        "export const prefersSaveData = () => false;\nconst t = 'f_auto,q_auto';\n",
      'src/lib/security-headers.ts': 'const x = "font-src \'self\'";\n',
      'src/pages/_app.tsx':
        'import { Inter } from \'next/font/google\';\n<link href="https://fonts.googleapis.com/css2" />\n',
      'src/theme/bad.ts':
        "import localFont from 'next/font/local';\nconst font = localFont({ src: './a.woff2' });\n",
      'src/ui/player.tsx': '<video autoPlay src="/clip.webm" />\n',
      'public/assets/banner/hero.avif': 'not-an-image-but-small',
    });

    const result = runChecker('media', root);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('fonts.googleapis.com');
    expect(result.stdout).toContain('next/font/google');
    expect(result.stdout).toContain("localFont missing display: 'swap'");
    expect(result.stdout).toContain('autoplaying video is not muted');
    expect(result.stdout).toContain('missing hero.webp');
  });
});

describe('check-assets unreferenced', () => {
  it('[AC:P11] accepts the repo', () => {
    const result = runChecker('unreferenced', repoRoot);
    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails a public file that no source path names', () => {
    const root = writeTree({
      'public/used.svg': '<svg />',
      'public/orphan.webp': 'x',
      'src/app.tsx': 'const src = "/used.svg";\n',
    });

    const result = runChecker('unreferenced', root);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('orphan.webp');
    expect(result.stdout).not.toContain('used.svg');
  });

  it('treats a template literal with a static suffix as a reference', () => {
    const root = writeTree({
      'public/assets/backgrounds/1-desktop.avif': 'x',
      'src/bg.tsx':
        'const src = `/assets/backgrounds/${bgNum}-desktop.avif`;\n',
    });

    const result = runChecker('unreferenced', root);
    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });
});
