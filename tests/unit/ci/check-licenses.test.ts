// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const script = path.join(repoRoot, 'scripts/ci/check-licenses.mjs');
const repoLicense = path.join(repoRoot, 'LICENSE');
const mitText = readFileSync(
  path.join(repoRoot, 'scripts/ci/license-texts/MIT.txt'),
  'utf8',
);

interface CheckerResult {
  readonly status: number;
  readonly stdout: string;
}

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const runChecker = (args: readonly string[]): CheckerResult => {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
  };
};

const writeTree = (files: Readonly<Record<string, string>>): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'check-licenses-'));
  temps.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return dir;
};

const licensesJson = (groups: Readonly<Record<string, unknown>>): string =>
  `${JSON.stringify(groups, null, 2)}\n`;

describe('check-licenses', () => {
  it('[AC:H13] accepts the repo LICENSE file', () => {
    const result = runChecker(['--root', repoRoot, '--skip-tree']);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails when LICENSE is not the AGPL-3.0 text', () => {
    const root = writeTree({ LICENSE: 'not the licence\n' });
    const result = runChecker(['--root', root, '--skip-tree']);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('license-file-not-agpl-3.0');
  });

  it('fails a dependency licensed SSPL', () => {
    const root = writeTree({
      LICENSE: readFileSync(repoLicense, 'utf8'),
      'licenses.json': licensesJson({
        'SSPL-1.0': [{ name: 'wiredtiger', license: 'SSPL-1.0' }],
      }),
    });
    const result = runChecker([
      '--root',
      root,
      '--licenses-json',
      path.join(root, 'licenses.json'),
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('forbidden wiredtiger@? SSPL-1.0');
  });

  it('fails an unlisted CC-BY-4.0 code package', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        'CC-BY-4.0': [{ name: 'evil-code', license: 'CC-BY-4.0' }],
      }),
      'exceptions.txt':
        'data-docs\tcaniuse-lite\tCC-BY-4.0\tBrowser compatibility data tables, not executable code.\n',
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
      '--exceptions',
      path.join(root, 'exceptions.txt'),
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('data-docs evil-code@? CC-BY-4.0');
  });

  it('passes caniuse-lite as a named CC-BY-4.0 data package', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        'CC-BY-4.0': [{ name: 'caniuse-lite', license: 'CC-BY-4.0' }],
      }),
      'exceptions.txt':
        'data-docs\tcaniuse-lite\tCC-BY-4.0\tBrowser compatibility data tables, not executable code.\n',
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
      '--exceptions',
      path.join(root, 'exceptions.txt'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('fails an Unknown package whose LICENSE file is ambiguous', () => {
    const root = writeTree({
      'node_modules/weird/LICENSE': `${mitText}\n\nYou must also pay a fee.\n`,
      'licenses.json': licensesJson({
        Unknown: [
          {
            name: 'weird',
            license: 'Unknown',
            paths: ['node_modules/weird'],
          },
        ],
      }),
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('ambiguous weird@? Unknown');
  });

  it('passes an Unknown package whose LICENSE matches MIT after copyright and whitespace normalisation', () => {
    const root = writeTree({
      'node_modules/eyes/LICENSE': mitText,
      'licenses.json': licensesJson({
        Unknown: [
          {
            name: 'eyes',
            license: 'Unknown',
            paths: ['node_modules/eyes'],
          },
        ],
      }),
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('accepts an allowlisted MIT tree', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        MIT: [{ name: 'ms', license: 'MIT' }],
      }),
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('treats MIT OR Apache-2.0 as allowed', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        '(MIT OR Apache-2.0)': [
          { name: 'some-pkg', license: 'MIT OR Apache-2.0' },
        ],
      }),
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('passes a dual licence when one option is allowed', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        '(MIT OR BSL-1.1)': [{ name: 'mixed', license: 'MIT OR BSL-1.1' }],
      }),
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('does not let an elect line waive a forbidden licence', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        'SSPL-1.0': [{ name: 'wiredtiger', license: 'SSPL-1.0' }],
      }),
      'exceptions.txt': 'elect\twiredtiger\tBSD-3-Clause\n',
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
      '--exceptions',
      path.join(root, 'exceptions.txt'),
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('forbidden wiredtiger@? SSPL-1.0');
  });

  it('passes a waived package that would otherwise fail', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        'EPL-2.0': [{ name: 'elkjs', license: 'EPL-2.0' }],
      }),
      'exceptions.txt':
        'waive\telkjs\tstanding\tEPL-2.0 (unmodified, transitive).\n',
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
      '--exceptions',
      path.join(root, 'exceptions.txt'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('waives a scoped package that matches an explicit glob', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        Unknown: [
          {
            name: '@reown/appkit-ui',
            license: 'Unknown',
          },
        ],
      }),
      'exceptions.txt':
        'waive\t@reown/appkit*\tuntil-public-launch\tProprietary/community licence in a client bundle handed to MoCTI; remove the wallet stack or bring an ADR before launch.\n',
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
      '--exceptions',
      path.join(root, 'exceptions.txt'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('passes a version-pinned waiver only for that version', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        Unknown: [
          {
            name: 'text-encoding-utf-8',
            license: 'Unknown',
            versions: ['1.0.2'],
          },
        ],
      }),
      'exceptions.txt':
        'waive\ttext-encoding-utf-8@1.0.2\tstanding\tUnlicense with a WHATWG encoding-standard attribution preamble, so not an exact LICENSE match.\n',
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
      '--exceptions',
      path.join(root, 'exceptions.txt'),
    ]);

    expect(result.stdout).toBe('OK\n');
    expect(result.status).toBe(0);
  });

  it('does not let a version-pinned waiver cover another version', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        Unknown: [
          {
            name: 'text-encoding-utf-8',
            license: 'Unknown',
            versions: ['1.0.3'],
          },
        ],
      }),
      'exceptions.txt':
        'waive\ttext-encoding-utf-8@1.0.2\tstanding\tUnlicense with a WHATWG encoding-standard attribution preamble, so not an exact LICENSE match.\n',
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
      '--exceptions',
      path.join(root, 'exceptions.txt'),
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'no-licence text-encoding-utf-8@1.0.3 Unknown',
    );
  });

  it('does not let a scope glob waive an unlisted sibling package', () => {
    const root = writeTree({
      'licenses.json': licensesJson({
        Unknown: [
          {
            name: '@metamask/eth-json-rpc-provider',
            license: 'Unknown',
          },
        ],
      }),
      'exceptions.txt':
        'waive\t@metamask/sdk*\tuntil-public-launch\tMetaMask SDK client bundle.\n',
    });
    const result = runChecker([
      '--root',
      root,
      '--skip-file',
      '--licenses-json',
      path.join(root, 'licenses.json'),
      '--exceptions',
      path.join(root, 'exceptions.txt'),
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      'no-licence @metamask/eth-json-rpc-provider@? Unknown',
    );
  });
});
