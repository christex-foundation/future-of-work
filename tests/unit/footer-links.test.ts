// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

const HREF_RE = /\bhref\s*[:=]\s*(?:\{\s*)?['"]([^'"]+)['"]/g;
const FOOTER_BLOCK_RE = /<footer\b[\s\S]*?<\/footer>/gi;
const CONFIG_ROUTE_RE = /source:\s*'([^']+)',\s*destination:\s*'([^']+)'/g;
const GSSP_REDIRECT_RE =
  /getServerSideProps[\s\S]*?redirect:\s*\{\s*destination:\s*['"]([^'"]+)['"]/;

type InventoryRoute = {
  readonly path: string;
  readonly kind: string;
  readonly auth: string;
};

type FooterHref = {
  readonly file: string;
  readonly href: string;
  readonly pathname: string;
};

const SKIP_DIRS = new Set([
  '.git',
  '.next',
  'coverage',
  'node_modules',
  'out',
  'src/generated',
]);

const walkTsx = (dir: string, out: string[]): void => {
  if (!existsSync(dir)) {
    return;
  }
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = path.relative(repoRoot, abs).split(path.sep).join('/');
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || SKIP_DIRS.has(rel)) {
        continue;
      }
      walkTsx(abs, out);
      continue;
    }
    if (entry.name.endsWith('.tsx')) {
      out.push(rel);
    }
  }
};

const readRepo = (rel: string): string =>
  readFileSync(path.join(repoRoot, rel), 'utf8');

const extractHrefs = (source: string): readonly string[] => {
  const hrefs: string[] = [];
  for (const match of source.matchAll(HREF_RE)) {
    const href = match[1];
    if (href !== undefined) {
      hrefs.push(href);
    }
  }
  return hrefs;
};

const footerScanSource = (file: string, source: string): string => {
  if (/(^|\/)Footer[^/]*\.tsx$/.test(file)) {
    return source;
  }
  return [...source.matchAll(FOOTER_BLOCK_RE)].map((m) => m[0]).join('\n');
};

const isInternalHref = (href: string): boolean => {
  if (href.startsWith('mailto:') || href.startsWith('tel:')) {
    return false;
  }
  if (href.startsWith('#') || href.startsWith('//')) {
    return false;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
    return false;
  }
  return href.startsWith('/');
};

const pathnameOf = (href: string): string => {
  const url = new URL(href, 'http://footer.invalid');
  const pathname = url.pathname.replace(/\/+$/, '');
  return pathname === '' ? '/' : pathname;
};

const pagesRoutePath = (file: string): string | null => {
  if (!file.startsWith('src/pages/')) {
    return null;
  }
  const base = path.basename(file);
  if (base.startsWith('_')) {
    return null;
  }
  if (file.startsWith('src/pages/api/')) {
    return null;
  }
  if (!/\.(tsx|ts|jsx|js)$/.test(file)) {
    return null;
  }
  const rest = file
    .replace(/^src\/pages\//, '')
    .replace(/\.(tsx|ts|jsx|js)$/, '')
    .replace(/\/index$/, '');
  if (rest.includes('[')) {
    return null;
  }
  return rest === 'index' ? '/' : `/${rest}`;
};

const appPagePath = (file: string): string | null => {
  if (!file.startsWith('src/app/') || !/\/page\.(tsx|ts|jsx|js)$/.test(file)) {
    return null;
  }
  const rest = file
    .replace(/^src\/app\//, '')
    .replace(/\/page\.(tsx|ts|jsx|js)$/, '');
  if (rest.includes('[')) {
    return null;
  }
  return rest === 'page' || rest === '' ? '/' : `/${rest}`;
};

const collectStaticPages = (): ReadonlyMap<string, string> => {
  const files: string[] = [];
  walkTsx(path.join(repoRoot, 'src/pages'), files);
  walkTsx(path.join(repoRoot, 'src/app'), files);
  const pages = new Map<string, string>();
  for (const file of files) {
    const route = pagesRoutePath(file) ?? appPagePath(file);
    if (route === null || route.endsWith('/404')) {
      continue;
    }
    pages.set(route, file);
  }
  return pages;
};

const collectConfigRoutes = (): ReadonlyMap<string, string> => {
  const src = readRepo('next.config.ts');
  const routes = new Map<string, string>();
  for (const match of src.matchAll(CONFIG_ROUTE_RE)) {
    const source = match[1];
    const destination = match[2];
    if (source === undefined || destination === undefined) {
      continue;
    }
    if (source.includes(':') || source.includes('*')) {
      continue;
    }
    routes.set(source.replace(/\/+$/, '') || '/', pathnameOf(destination));
  }
  return routes;
};

const collectRoleGatedPages = (): ReadonlySet<string> => {
  const inventory = JSON.parse(
    readRepo('docs/architecture/route-inventory.json'),
  ) as { readonly routes: readonly InventoryRoute[] };
  return new Set(
    inventory.routes
      .filter((route) => route.kind === 'page' && route.auth === 'role-gated')
      .map((route) => route.path),
  );
};

const publicFileExists = (pathname: string): boolean => {
  const rel = pathname.replace(/^\//, '');
  return existsSync(path.join(repoRoot, 'public', rel));
};

const gsspRedirect = (file: string): string | null => {
  const src = readRepo(file);
  if (src.includes('notFound')) {
    return null;
  }
  const match = src.match(GSSP_REDIRECT_RE);
  const destination = match?.[1];
  if (destination === undefined) {
    return null;
  }
  return pathnameOf(destination);
};

const collectFooterHrefs = (): readonly FooterHref[] => {
  const files: string[] = [];
  walkTsx(path.join(repoRoot, 'src'), files);
  const found: FooterHref[] = [];
  for (const file of files) {
    const source = readRepo(file);
    if (!source.includes('<footer')) {
      continue;
    }
    const scan = footerScanSource(file, source);
    for (const href of extractHrefs(scan)) {
      if (!isInternalHref(href)) {
        continue;
      }
      found.push({ file, href, pathname: pathnameOf(href) });
    }
  }
  return found;
};

const resolvePublicTarget = (
  pathname: string,
  staticPages: ReadonlyMap<string, string>,
  configRoutes: ReadonlyMap<string, string>,
  roleGated: ReadonlySet<string>,
): { ok: true } | { ok: false; reason: string } => {
  const seen = new Set<string>();
  let current = pathname;
  for (let i = 0; i < 5; i += 1) {
    if (seen.has(current)) {
      return { ok: false, reason: `redirect loop at ${current}` };
    }
    seen.add(current);
    if (publicFileExists(current)) {
      return { ok: true };
    }
    const configDest = configRoutes.get(current);
    if (configDest !== undefined && configDest !== current) {
      current = configDest;
      continue;
    }
    const pageFile = staticPages.get(current);
    if (pageFile === undefined) {
      return {
        ok: false,
        reason: `no Pages/App static page, public file, or config redirect`,
      };
    }
    const next = gsspRedirect(pageFile);
    if (next !== null && next !== current) {
      current = next;
      continue;
    }
    if (roleGated.has(current)) {
      return {
        ok: false,
        reason: `${current} is role-gated and 404s for non-sponsors`,
      };
    }
    return { ok: true };
  }
  return { ok: false, reason: `too many redirects from ${pathname}` };
};

describe('site footer internal links', () => {
  it('[AC:FOOTER-404-1] every internal footer href resolves to a public non-404 route', () => {
    const hrefs = collectFooterHrefs();
    const staticPages = collectStaticPages();
    const configRoutes = collectConfigRoutes();
    const roleGated = collectRoleGatedPages();

    expect(hrefs.length).toBeGreaterThan(0);

    const dead = hrefs.flatMap((item) => {
      const result = resolvePublicTarget(
        item.pathname,
        staticPages,
        configRoutes,
        roleGated,
      );
      if (result.ok) {
        return [];
      }
      return [`${item.file}: ${item.href} (${result.reason})`];
    });

    expect(dead, dead.join('\n')).toEqual([]);
  });
});
