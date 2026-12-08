import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = 'src/pages';
const hits = [];

const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      walk(path);
      continue;
    }
    if (/\.(test|spec)\./.test(name)) {
      hits.push(path);
    }
  }
};

walk(root);

if (hits.length > 0) {
  console.error(
    `Test files under src/pages are compiled as public routes:\n${hits.join('\n')}`,
  );
  process.exit(1);
}
