<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# ADR-0039: CSP on the Pages Router without `unsafe-inline`

- Status: Superseded, CSP standard under review
- Date: 2026-12-05
- Deciders: CTO (Exit Bar S7, decision D2). Accepted option 2 on 7 Dec 2026. Superseded 12 Dec 2026 (David, via CTO).
- Relates to: [ADR-0023](0023-baseline-security-headers.md), [ADR-0014](0014-pages-router-only.md), spec §10, Exit Bar P12
- Measured on: `develop` at `56c9f08a168800bb0f3e0c5f11652ad8782dee50`, Next.js 16.4.6 (Turbopack production build)

Updated: 12 Dec 2026. David, via the CTO: stop enforcing script CSP. `src/proxy.ts` sends `Content-Security-Policy` with only `frame-ancestors 'self'`, `base-uri 'self'`, `object-src 'none'`, and `form-action 'self'`. The full policy, including `script-src` without hashes, is `Content-Security-Policy-Report-Only`. The post-build hash pipeline (`scripts/csp-hashes.mjs`, the `csp-manifest.json` artefact, and `.vc-config.json` `filePathMap` patching) is removed. The CI job `csp` asserts both headers on a live response from the built app. The CSP standard is under review.

The CTO decided not to wait for the bundle-diet PRs. The numbers below are from this tree, not a dieted build.

## Context and problem statement

`src/lib/security-headers.ts` sends `script-src` with `'unsafe-inline'` and `'unsafe-eval'`. Exit Bar S7 requires both gone. The headers function is static. `src/proxy.ts` already runs on HTML and only sets `x-request-id`.

The choice is how to allow Next's remaining inline script without those two keywords, without giving up the shared HTML cache that P12 wants.

## Decision drivers

- Drop `'unsafe-inline'` and `'unsafe-eval'` from production `script-src`
- Keep public HTML cacheable where it already is (P12, and the two talent pages that set `s-maxage=60`)
- Stay on the Pages Router. Do not move product pages to the App Router for CSP
- Do not add a new third party. Privy Turnstile already loads `https://challenges.cloudflare.com/turnstile/v0/api.js`
- Development may keep `'unsafe-eval'`. React uses `eval` for debug stacks. Next's Pages CSP guide says production React and Next do not

## Measured facts

Pages routes in this build: 14 static (`○`), 1 SSG (`●` `/earn/agents`), 42 `getServerSideProps` (`ƒ`). 59 Pages client-build-manifest files exist. OFL-00 emits `public/sw.js` from Serwist configurator mode after Turbopack `next build`. The worker is `worker-src 'self'`. Registration is `public/register-sw.js` under `script-src 'self'`. There is no `next/script` usage and no Google Tag Manager.

Prerendered HTML under `.next/server/pages/` (17 files, including root `404.html`, `500.html`, and `/earn/404`):

| Kind                           | Count                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| External `<script src>`        | 666, all `/_next/static/...` (host `self`)                                                                          |
| Executable inline              | 1 Turbopack bootstrap per file (17 unique SHA-256 hashes). Root `404.html` also has 2 App Router `__next_f` inlines |
| `__NEXT_DATA__`                | 16, `type="application/json"` (not `script-src`)                                                                    |
| JSON-LD                        | 1, on `/earn/sponsor`, `type="application/ld+json"`                                                                 |
| GTM, `gtag`, third-party `src` | 0                                                                                                                   |
| Theme FOUC script              | 0. `data-theme="light"` is a static attribute on `<Html>`                                                           |

Each Turbopack inline is two `TURBOPACK.push({otherChunks, runtimeModuleIds})` calls in one tag. Size 1,033 to 1,696 bytes on product Pages HTML (211 bytes on the App Router 404). The chunk list is per route and is fixed at build. It does not include `__NEXT_DATA__`.

A live `GET /earn/signin/` from `next start` returned the same 1,198-byte inline as the prerendered file. SHA-256 (base64) `dam50Ex5BWgljzNsfiJV/U6B9d0K524iTRnw6jb8MKk=`. The response had no `Cache-Control`. `proxy.ts` set `x-request-id` only.

`eval(` does not appear in the 698 production client JS files. `Function(` appears 21 times. Most are `Function("return this")` in `socket.io-client` (Privy pulls MetaMask SDK) as a fallback after `globalThis`. One is a Turnstile CSP probe `Function("")` inside `try/catch`. One is the nomodule polyfill. `WebAssembly` appears only as a name in a string list. Next's Pages CSP guide says `'unsafe-eval'` is for development, not production.

## Considered options

### 1. Per-request nonces in `src/proxy.ts`

Next's Pages CSP guide. `proxy` mints a nonce, puts `'nonce-...'` in `script-src`, and Next stamps it on framework tags. Every HTML body becomes unique. Static optimization and ISR stop. CDN cache of HTML needs `no-store` (or equivalent). The 14 static pages and `/earn/agents` become dynamic. The two talent pages that set `s-maxage=60` can no longer share a body. 42 pages are already `ƒ`, so nonce does not make those slower to render, but it still unique-ifies the bytes P12 wants to cache.

### 2. Build-time SHA-256 hashes of the Turbopack bootstrap (recommended)

`script-src 'self' 'sha256-...' ...` plus `https://challenges.cloudflare.com`. One hash per route's inline tag. 17 unique Turbopack hashes from prerendered HTML today, plus 2 `__next_f` hashes on the App 404. Up to 59 if every Pages route's bootstrap is distinct. That is about 3 KB of header, under common proxy limits. HTML bytes stay identical across requests, so P12 cache classes still work. `__NEXT_DATA__` stays JSON. PR 18 collects the hashes after `next build` from `.next/server/pages/**/*.html`, and from a document render of the remaining `ƒ` routes (their bootstraps are still build-time constants). Development keeps `'unsafe-eval'`. Next experimental SRI (`experimental.sri`) is App Router only and hashes external files, not this inline.

### 3. Move the inline bootstrap to an external file

`script-src 'self'` would then be enough for our HTML. The only executable inline is Next's Turbopack bootstrap, emitted by the framework, not by `_document.tsx`. Replacing `NextScript` to write that tag as a file is a fork of Next internals. The payload is 1 to 2 KB of chunk names. Not worth it.

## Decision outcome

Accepted (CTO, 7 Dec 2026): option 2. Build-time SHA-256 hashes. No per-request nonces.

Production `script-src` becomes `'self'`, the SHA-256 hashes of every Pages (and App `_not-found`) inline bootstrap, and `https://challenges.cloudflare.com` for Privy Turnstile. No `'unsafe-inline'`. No `'unsafe-eval'`. Development may add `'unsafe-eval'`. `style-src 'unsafe-inline'` stays.

`scripts/csp-hashes.mjs` runs after `next build`. It hashes executable inline scripts (not `__NEXT_DATA__` or `application/ld+json`) from `.next/server/pages/**/*.html` and `.next/server/app/**/*.html`. For remaining `getServerSideProps` (`ƒ`) routes it renders the same NextScript bootstrap Next emits: `getTurbopackChunkGroupBootstrap` from `.next/build-manifest.json` for `['/_app', page]`, then `htmlEscapeJsonString`. Those bootstraps are build-time constants. The script writes `.next/csp-manifest.json` (and copies into standalone). If `.next/output` exists, it then adds `.next/server/csp-manifest.json` to `filePathMap` in the proxy or middleware function's `.vc-config.json` under `.next/output/functions`. Vercel's Next adapter writes those function file lists from traced assets during `onBuildComplete`, inside `next build`. Post-build `.nft.json` edits are not read. The hasher finds that function by `useWebApi` (the adapter sets this only for Node middleware), by a handler or `filePathMap` entry for `.next/server/middleware.js` or `.next/server/proxy.js`, or by an Edge function named `middleware` or `proxy`. It does not hard-code the `.func` folder name. If `.next/output` is missing, this step is skipped (local and CI `next build` have no adapter output). If the directory exists and the proxy function cannot be found or patched, the script exits non-zero so a Vercel build cannot ship a hashless CSP. Hashes are never committed as constants in `src/lib/security-headers.ts` or anywhere else in source.

`next.config.ts` `headers()` does not emit `Content-Security-Policy`. It evaluates before the post-build hashes exist, and a leftover `'unsafe-inline'` header would AND with the hashed policy. `src/proxy.ts` (Node.js) reads the manifest at request time and sets the complete production CSP from `contentSecurityPolicy('production', hashes)`. The deployed header cannot drift from the build: each `next build` overwrites the manifest, `pnpm build` runs the hasher, and the proxy only serves hashes from that artefact. Missing hashes fail closed (no `'unsafe-inline'` fallback).

Dead hosts to remove in the same PR 18 pass (not present in `src/` except this policy, or only used on the server):

| Host                                               | Directive                  | Why dead                                                                                 |
| -------------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------- |
| `unpkg.com`                                        | `style-src`                | No reference in `src/`                                                                   |
| `fonts.googleapis.com`                             | `style-src`, `font-src`    | `next/font` self-hosts. `src/utils/ogHelpers.ts` fetches CSS on the server for OG images |
| `fonts.gstatic.com`                                | `font-src`                 | No reference in `src/`                                                                   |
| `us-assets.i.posthog.com`                          | `script-src`               | Browser uses same-origin `/docs-keep` (rewrite in `next.config.ts`)                      |
| `us.posthog.com`                                   | `style-src`, `connect-src` | No reference in `src/`                                                                   |
| `internal-j.posthog.com`                           | `connect-src`              | No reference in `src/`                                                                   |
| `ipapi.co`                                         | `connect-src`              | `src/pages/api/location.ts` is server-only                                               |
| `*.helius-rpc.com`, `wss://mainnet.helius-rpc.com` | `connect-src`              | No RPC usage. `helius.webp` is a local image                                             |
| `loom.com`, `www.loom.com`                         | `child-src`, `frame-src`   | No embed in `src/`                                                                       |

Keep `https://challenges.cloudflare.com` (`script-src` and `frame-src`). `@marsidev/react-turnstile` (via Privy) loads `https://challenges.cloudflare.com/turnstile/v0/api.js`. Keep Privy, Cloudinary, YouTube, PostHog `connect-src` and `ui_host` (`app.posthog.com`, `us.i.posthog.com`), and WalletConnect verify hosts that Privy still pulls.

`style-src 'unsafe-inline'` stays until a later change. styled-jsx and `next/font` inline CSS. S7 names `script-src`.

### Consequences

- Good: production HTML can stay cacheable. One post-build hash list is the source of truth. Dead hosts leave the policy.
- Bad: a new route or a chunk-graph change needs a new hash. CI must fail when an inline script appears without a matching hash. `ƒ` routes are not in the prerendered HTML set, so PR 18 must hash their bootstraps too.
- Bad: Turnstile still needs a Cloudflare script host. Bot-check scripts that use `Function("")` in `try/catch` keep working without `'unsafe-eval'`.

### Confirmation

Production `script-src` has no `'unsafe-inline'` or `'unsafe-eval'`. The unit test fails if they return, if a listed dead host returns, or if a source file stores hash constants. CI reruns the inventory after `next build` and fails on an unhashed executable inline, a restored unsafe directive, or a restored dead host. After `next start`, one static and one dynamic route return a `Content-Security-Policy` that matches the manifest.

## Appendix: rerun the measurements

Required env for `next build` is in `.env.example` (`APP_ENV`, `NEXT_PUBLIC_SITE_URL`, `AGENT_EMAIL_DOMAIN`, and the Privy placeholders). Use dummy local values. Do not commit them.

```bash
pnpm exec next build
```

The build used Next.js 16.4.6 with Turbopack on `56c9f08a168800bb0f3e0c5f11652ad8782dee50`.

```bash
# Inline vs external scripts in prerendered Pages HTML
python3 - <<'PY'
from pathlib import Path
import re, hashlib, base64, collections
root = Path('.next/server/pages')
script_re = re.compile(r'<script\b([^>]*)>(.*?)</script>', re.I | re.S)
kinds = collections.Counter()
hashes = []
for p in sorted(root.rglob('*.html')):
    html = p.read_text()
    print(p.relative_to(root), 'bytes', len(html.encode()))
    for attrs, body in script_re.findall(html):
        src = re.search(r'\bsrc="([^"]+)"', attrs)
        typ = re.search(r'\btype="([^"]+)"', attrs)
        sid = re.search(r'\bid="([^"]+)"', attrs)
        if src:
            kinds['external'] += 1
        elif sid and sid.group(1) == '__NEXT_DATA__':
            kinds['next-data-json'] += 1
        elif typ and typ.group(1) == 'application/ld+json':
            kinds['json-ld'] += 1
        else:
            text = body.strip()
            kinds['inline-executable'] += 1
            h = base64.b64encode(hashlib.sha256(text.encode()).digest()).decode()
            hashes.append((str(p.relative_to(root)), len(text), h, text[:60].replace('\n',' ')))
print('kinds', dict(kinds), 'unique_inline_hashes', len({h for _,_,h,_ in hashes}))
for row in hashes:
    print(row)
PY
```

This build printed 17 unique Turbopack hashes plus 2 `__next_f` hashes on root `404.html`. `/earn/signin` inline: 1,198 bytes, `sha256-dam50Ex5BWgljzNsfiJV/U6B9d0K524iTRnw6jb8MKk=`.

```bash
# eval / Function / WebAssembly in client JS
python3 - <<'PY'
from pathlib import Path
import re, collections
pat = {
  'eval_call': re.compile(r'(?<![A-Za-z0-9_$])eval\s*\('),
  'function_ctor': re.compile(r'Function\s*\('),
  'wasm': re.compile(r'WebAssembly'),
}
c = collections.Counter()
for p in Path('.next/static').rglob('*.js'):
    t = p.read_text(errors='replace')
    for k, rx in pat.items():
        c[k] += len(rx.findall(t))
print(dict(c), 'js_files', len(list(Path('.next/static').rglob('*.js'))))
PY
```

On this build: `eval_call` 0, `function_ctor` 21, `wasm` 3 (string names only), 698 JS files.

```bash
# Hosts named in CSP vs src/ (skip src/lib/security-headers.ts)
rg -n 'unpkg.com|fonts.googleapis.com|fonts.gstatic.com|us-assets.i.posthog.com|loom.com|ipapi.co|helius-rpc.com|internal-j.posthog.com' src next.config.ts --glob '!src/lib/security-headers.ts'

# Page data methods
rg -l 'getServerSideProps' src/pages --glob '*.tsx' | wc -l
rg -l 'getStaticProps' src/pages --glob '*.tsx' | wc -l
```

Live check after `pnpm exec next start -p 3010`:

```bash
curl -sS -D - http://127.0.0.1:3010/earn/signin/ -o /tmp/signin.html | grep -i content-security-policy
```
