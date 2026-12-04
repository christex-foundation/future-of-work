# ADR-0025: Postgres TLS is verified in the pool config

- Status: Accepted
- Date: 2026-12-04
- Deciders: CTO readiness (database TLS)
- Relates to: [ADR-0031](0031-neon-postgres-with-prisma-adapter-pg.md)

## Context and problem statement

The app client and maintenance scripts build `@prisma/adapter-pg` from `DATABASE_URL`. That URL may still carry `sslmode`. `pg` treats `sslmode` in the URL as deprecated. Leaving verification to URL parsing also makes the TLS stance implicit.

Local development and CI use `127.0.0.1` without TLS. Remote hosts must verify the server certificate.

## Decision drivers

- Full certificate verification on every non-loopback host
- Localhost still connects without TLS
- Connection URLs stay as they are

## Considered options

1. Keep parsing `sslmode` from the URL. Rejected. Deprecated, and easy to ship `sslmode=require` without `rejectUnauthorized`.
2. An env flag to turn TLS off. Rejected. Host, not an extra switch, decides.
3. Set `ssl` on the pool config from the URL host (chosen).

## Decision outcome

Option 3.

`src/lib/server/pg-ssl.ts` is the only place that decides SSL. `src/prisma.ts` and `scripts/prisma.mjs` pass its result into `PrismaPg`.

- Loopback hosts (`localhost`, `127.0.0.1`, `::1`): `ssl: false`
- Any other host, a missing URL, or an unparseable URL: `ssl: { rejectUnauthorized: true }`
- The env URL is unchanged. The copy passed to `pg` has `sslmode` and the other ssl query keys removed. `pg` parses `sslmode` from `connectionString` and overwrites an explicit `ssl` option. Stripping those keys is what makes the explicit option stick.

## Consequences

- Good: the pg deprecation warning goes away, and remote TLS is explicit.
- Bad: a docker-compose hostname that is not loopback now requires a real certificate.

### Confirmation

`src/lib/server/pg-ssl.test.ts` covers loopback, a remote host with `sslmode=disable`, an unparseable URL, and a `pg.Client` built from `pgAdapterConfig`.
