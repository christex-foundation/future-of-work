# ADR-0025: TLS to MySQL is off until DATABASE_SSL=require

- Status: Accepted
- Date: 2026-12-01
- Deciders: implementation of the database TLS requirement. The engine choice in ADR-0005 is unchanged.
- Relates to: [ADR-0005](0005-mariadb-prisma-migrations-only.md)

## Context and problem statement

`src/prisma.ts` builds the MariaDB adapter from `DATABASE_URL` and does not pass `ssl`. The driver then opens a plaintext connection. MySQL 8.4 authenticates with `caching_sha2_password` by default. That plugin can send the password over TLS. It cannot, with this driver, complete a first plaintext login unless the client also allows the server to send its RSA public key. This record does not add that option.

The database used for the current restore may or may not speak TLS. A change that turns TLS on by itself can stop that restore from booting.

## Decision drivers

- The connection stays as it is until someone sets a new variable
- When TLS is on, the client checks the server certificate
- A private CA can be supplied without putting it in the repository
- Production can require TLS with the same switch
- `prisma migrate` keeps using `DATABASE_URL` alone

## Considered options

1. Read `sslmode` or `sslaccept` from `DATABASE_URL` (rejected). A vendor connection string can already carry those parameters. Honouring them would change the restore connection without a new setting. The app ignores them.
2. Try TLS and fall back to plaintext (rejected). A certificate check that fails must not fall back. A probe would also open a connection while the module loads.
3. Require TLS whenever `APP_ENV` is `production` (rejected). That changes the restore connection before TLS is known to work.
4. **`DATABASE_SSL=require` turns TLS on. Unset, empty, and `off` leave it off (chosen).**

## Decision outcome

Option 4. `readDatabaseSsl` in `src/lib/database-ssl.ts` is the only reader. `createPrismaClient` in `src/prisma.ts` calls it before it picks an adapter. A PlanetScale URL still uses the PlanetScale adapter, and `require` does not log the MariaDB line for that URL. An invalid `DATABASE_SSL`, or an unreadable `DATABASE_SSL_CA`, still throws at startup, including when the URL is PlanetScale.

Set these in the environment, not in the image:

```
DATABASE_SSL=require
DATABASE_SSL_CA=<PEM or file path>
```

`DATABASE_SSL_CA` is optional. If the value contains `-----BEGIN`, it is a PEM. A literal `\n` in that PEM becomes a newline, so a single environment line can hold the certificate. Any other value is a file path. The file is read only when mode is `require`. A missing file throws at startup. If `DATABASE_SSL_CA` is unset, Node verifies the server with its built-in CA store. A private CA, which is what MySQL generates for itself, fails that check.

Verification is on in `require` mode. `rejectUnauthorized` is true. When the URL host is a DNS name, that name is the TLS server name. When the URL host is an IP address, the certificate must contain that IP. There is no setting that skips verification.

Any other `DATABASE_SSL` value throws at startup. A typo does not silently stay on plaintext.

On the MariaDB path, `require` writes one JSON line to stdout before the first query:

```
{"time":"<ISO-8601>","level":"info","msg":"database tls on"}
```

The `time` value is when the client is constructed. The line means TLS is configured. It does not mean the handshake succeeded. The first query does that. Grep for `"msg":"database tls on"`. The line has no host, user, or certificate.

`prisma.config.ts` is unchanged. `prisma migrate deploy` still uses `DATABASE_URL` and does not read `DATABASE_SSL`. When the server later rejects plaintext, the migrate command needs its own TLS connection as well.

### Consequences

- Good: shipping this does not change the current pool. TLS is one variable, and a bad certificate is rejected.
- Bad: the Prisma CLI does not follow `DATABASE_SSL`. The MariaDB pool reports a failed TLS handshake as a pool timeout after its own acquire timeout. The driver error is the certificate failure. The query still does not run. On a MariaDB server, this driver forces `rejectUnauthorized` off on the socket and checks a fingerprint instead. The CA check in this record is for MySQL, which is what `src/lib/database-ssl.live.test.ts` runs.

### Confirmation

`src/lib/database-ssl.test.ts` checks that an unset variable omits `ssl`, and that `require` sets `rejectUnauthorized` and the CA. `src/lib/database-ssl.live.test.ts` starts `mysql:8.4` with `require_secure_transport=ON` and `caching_sha2_password`. It runs when `DB_TLS_PROOF=1`. A query through `createPrismaClient` returns 1 and `Ssl_cipher` starts with `TLS_`. A wrong CA and a missing CA fail. An unset `DATABASE_SSL` does not log the boot line and does not negotiate TLS. The `db-tls` CI job runs that file.
