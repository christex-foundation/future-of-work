import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

async function testFilesUnder(dir: string): Promise<string[]> {
  const found: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await testFilesUnder(full)));
      continue;
    }
    if (/\.(?:test|spec)\./.test(entry.name)) {
      found.push(path.relative(root, full));
    }
  }
  return found;
}

describe('src/pages', () => {
  it('contains no test files, because Next serves every file there', async () => {
    const found = await testFilesUnder(path.join(root, 'src/pages'));
    expect(found).toEqual([]);
  });
});
