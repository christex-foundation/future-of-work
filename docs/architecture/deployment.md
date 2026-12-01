# Deployment

Checked against `integration` at `b6c208cf6`. **Planned** sections are [ADR-0004](../adr/0004-hosting-on-prem-primary-cloud-standby-cdn.md). Nothing in this repository deploys an on-prem site yet.

## Current

GitHub Actions (`.github/workflows/ci.yml`) runs on pull requests and on pushes to `main` and `integration`. Both jobs use Node 24 and pnpm 10, and install with `pnpm install --frozen-lockfile`. The `check` job lints, typechecks, runs `pnpm test`, and runs `scripts/sldtp/upstream-triage.py --check-imported`. The `audit` job is non-blocking.

`vercel.json` sets `installCommand` to `pnpm install --frozen-lockfile`. `next.config.ts` rewrites `/docs-keep/*` to PostHog and `/cdn/*` to third-party CDNs. The Content Security Policy names Privy, Solana, PostHog, Sumsub, WalletConnect, and Cloudinary. It does not name `earn-vibe-production.up.railway.app`. `src/lib/security-headers.ts` owns the baseline response headers, and `next.config.ts` `headers()` sends them on `/:path*`. See [ADR-0023](../adr/0023-baseline-security-headers.md).

Environment is `APP_ENV` (`development`, `test`, `staging`, or `production`) and the public origin is `NEXT_PUBLIC_SITE_URL`. Both are required. `src/lib/env.ts` throws at Node boot when either is missing, and when `APP_ENV` is `production` and `SKIP_EMAIL_VALIDATION=true`. Robots and the sitemap allow indexing only in production. Other values send `X-Robots-Tag: noindex`. See [ADR-0021](../adr/0021-app-env-helper.md). Each environment runs its own `next build`. Do not promote a build across environments.

There is no `Dockerfile`, Compose file, `deploy.sh`, `.nvmrc`, or `ops/` tree. `next.config.ts` does not set `output: 'standalone'` or `images.unoptimized`.

`docs/strip/check-strip.mjs` is not a CI job.

### Rate limit client address

`clientIp` in `src/lib/client-ip.ts` is the rate-limit key. The decision is [ADR-0022](../adr/0022-redis-optional-in-memory-fallback.md).

On Vercel, set nothing else. `VERCEL=1` uses the rightmost `x-vercel-forwarded-for` hop, then `x-real-ip`.

Off Vercel, set `TRUSTED_PROXY_IPS` to the addresses of the reverse proxy, separated by commas. Use the address the app socket reports for that proxy. Leave `TRUSTED_PROXY_HEADER` unset so the app reads `x-real-ip`. Set it to `x-forwarded-for` only when the proxy writes that header instead.

The proxy replaces the chosen header with the client address. It does not copy or append a value the client sent.

```nginx
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $remote_addr;
```

A Pages route trusts the header only when the socket address is in `TRUSTED_PROXY_IPS`. A request from any other address keeps the socket address.

App Router routes, including `GET /api/og/get`, have no socket address. When `TRUSTED_PROXY_IPS` is set, those routes use the proxy header. Run the app so only the proxy can connect to it. On a Docker network, publish the proxy port and do not publish the app port.

Leave `TRUSTED_PROXY_IPS` unset and the process logs one warning at startup. Forwarded headers are ignored. Pages routes then share the proxy socket address, and App Router routes share the key `unknown`.

## Planned normal operation

Primary site at the MoCTI data centre. One app VM and one database VM. Public lesson media on object storage behind a CDN. Nightly encrypted dumps and private files go to a standby bucket. The standby VM stays stopped or minimal and runs the same release tag.

```mermaid
flowchart TB
  users(["Users"])
  subgraph dc ["MoCTI data centre, primary"]
    subgraph appvm ["app VM"]
      nginx["nginx, TLS"]
      nodeapp["sldtp.service<br>Next.js standalone, Node 24"]
      disk["private files on disk"]
    end
    subgraph dbvm ["db VM"]
      maria[("MariaDB 10.11")]
      dump["nightly encrypted dump"]
    end
    smtp[["MoCTI SMTP"]]
  end
  subgraph cloud ["Cloud standby and media"]
    obj[("public lesson media")]
    cdn["CDN"]
    standby[("encrypted dumps, 30 days")]
    standbyvm["standby VM, same release"]
  end
  privy[["Privy"]]
  ci["GitHub Actions, release tarball"]
  users --> nginx --> nodeapp
  nodeapp --> maria
  nodeapp --> disk
  nodeapp --> smtp
  users --> cdn --> obj
  users -.-> privy
  dump --> standby
  disk -.-> standby
  ci -.-> nodeapp
```

ADR-0004 names Node 24 LTS for `sldtp.service`. On 27 Nov 2026 Node 24 is Maintenance LTS. Active LTS is Node 26. CI on this head is Node 22. The plan stays Node 24 until ADR-0004 changes. See [ADR-0019](../adr/0019-future-of-work-project-stack.md).

Rejected for production: Docker, Kubernetes, PM2, a load balancer, and live replication. Compose is for local development only.

## Planned failover

Manual, by runbook. Proposed targets for the Inception Report: RPO 24 hours, RTO 8 hours in working hours. Restore is tested before UAT and then each quarter. Active-active is rejected.

```mermaid
sequenceDiagram
  participant Ops as On-call
  participant VM as Standby VM
  participant Bucket as Standby bucket
  participant DNS as DNS
  Ops->>Ops: Declare the primary outage
  Ops->>VM: Start the VM and install the release tag
  VM->>Bucket: Fetch the latest encrypted dump and files
  VM->>VM: Decrypt, restore MariaDB, migrate deploy
  VM->>VM: Smoke test health and a learner journey
  Ops->>DNS: Point the hostname at the standby
  Ops->>Ops: Fail back with a fresh dump once the DC is healthy
```

Media keeps serving during failover because it is already on the CDN.

`deploy.sh` unpacks the CI tarball into `releases/<tag>`, runs `prisma migrate deploy`, switches the `current` symlink, restarts the service, and curls `/api/health`. Rollback is the previous symlink. Migrations stay additive inside a release.

## Planned data residency

| Data                                              | Where                  | Personal data                | Safeguard                                                                                                   |
| ------------------------------------------------- | ---------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Learner, employer, application, attendance, audit | MoCTI MariaDB          | Yes                          | Primary home                                                                                                |
| CVs, employer logos, certificate PDFs             | App VM disk            | Yes for CVs and certificates | Never on the CDN                                                                                            |
| Lesson video, captions, lesson PDFs               | Object storage and CDN | No                           | Public course content. The import script refuses other files                                                |
| Nightly dumps and private-file copies             | Standby bucket         | Yes, encrypted               | Encrypted before upload. MoCTI holds the key outside the cloud account                                      |
| Email address, Privy user id, login metadata      | Privy                  | Yes                          | [ADR-0017](../adr/0017-privy-saas-identity-and-data-residency.md). Open against the ToR data-centre wording |

Provider, region, and the standby quote are still open. Privy's Core tier is about $299 a month at 500 to 2,499 monthly active users, from the pricing page cited in ADR-0017 on 27 Nov 2026.
