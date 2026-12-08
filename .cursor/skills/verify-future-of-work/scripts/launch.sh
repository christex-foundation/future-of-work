#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Apply migrations via mise, seed, and start next dev. Prints ready only when browse works.
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SKILL_DIR=$(cd "$SCRIPT_DIR/.." && pwd)
ROOT=$(cd "$SKILL_DIR/../../.." && pwd)
RUN_DIR="$SKILL_DIR/.run"

PORT="${VERIFY_PORT:-3000}"

if [[ ! -f "$ROOT/package.json" ]]; then
  echo "Repo root was not found at $ROOT"
  exit 1
fi

if ! command -v mise >/dev/null 2>&1; then
  echo "Install mise. Setup is in README.md."
  exit 1
fi

if [[ ! -f "$ROOT/.env" ]]; then
  echo "Create .env from .env.example and set DATABASE_URL. See README.md."
  exit 1
fi

env_get() {
  mise exec -- node --env-file="$ROOT/.env" -e "process.stdout.write(process.env['$1'] || '')"
}

DATABASE_URL="${DATABASE_URL:-$(env_get DATABASE_URL)}"
export DATABASE_URL
if [[ -z "${DATABASE_URL}" ]]; then
  echo "DATABASE_URL is missing in .env."
  exit 1
fi
case "$DATABASE_URL" in
  postgres://* | postgresql://*) ;;
  *)
    echo "DATABASE_URL must be a Postgres URL."
    exit 1
    ;;
esac

DATABASE_URL_UNPOOLED="${DATABASE_URL_UNPOOLED:-$(env_get DATABASE_URL_UNPOOLED)}"
SHADOW_DATABASE_URL="${SHADOW_DATABASE_URL:-$(env_get SHADOW_DATABASE_URL)}"

postgres_hosts() {
  U="$1" mise exec -- node --input-type=module -e '
    const raw = process.env.U ?? "";
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      process.exit(2);
    }
    const hosts = [];
    if (parsed.hostname) hosts.push(parsed.hostname);
    for (const key of ["host", "hostname"]) {
      for (const value of parsed.searchParams.getAll(key)) {
        for (const part of value.split(",")) {
          const host = part.trim();
          if (host.length > 0) hosts.push(host);
        }
      }
    }
    process.stdout.write(hosts.join("\n"));
  '
}

assert_loopback_postgres_url() {
  local label="$1"
  local url="$2"
  local hosts
  if ! hosts=$(postgres_hosts "$url"); then
    echo "$label host must be 127.0.0.1 or localhost. This skill does not run mise run setup, prisma migrate, or db:seed against any other host." >&2
    exit 1
  fi
  if [[ -z "$hosts" ]]; then
    echo "$label host must be 127.0.0.1 or localhost. This skill does not run mise run setup, prisma migrate, or db:seed against any other host." >&2
    exit 1
  fi
  local host
  local marker=""
  while IFS= read -r host; do
    [[ -z "$host" ]] && continue
    if [[ "$host" != "127.0.0.1" && "$host" != "localhost" ]]; then
      echo "$label host must be 127.0.0.1 or localhost. This skill does not run mise run setup, prisma migrate, or db:seed against any other host." >&2
      exit 1
    fi
    marker="$host"
  done <<<"$hosts"
  printf '%s\n' "$marker"
}

db_marker=$(assert_loopback_postgres_url DATABASE_URL "$DATABASE_URL")
if [[ -n "${DATABASE_URL_UNPOOLED}" ]]; then
  assert_loopback_postgres_url DATABASE_URL_UNPOOLED "$DATABASE_URL_UNPOOLED" >/dev/null
fi
if [[ -n "${SHADOW_DATABASE_URL}" ]]; then
  assert_loopback_postgres_url SHADOW_DATABASE_URL "$SHADOW_DATABASE_URL" >/dev/null
fi
# prisma.config.ts migrate uses DATABASE_URL_UNPOOLED. Pin it to the
# checked URL. Drop SHADOW_DATABASE_URL so migrate cannot target another host.
export DATABASE_URL_UNPOOLED="$DATABASE_URL"
unset SHADOW_DATABASE_URL
export SHADOW_DATABASE_URL=
# Pin the seed marker to the allowlisted loopback name. Do not copy
# STAGING_NEON_ENDPOINT from .env or from the URL hostname.
export STAGING_NEON_ENDPOINT="$db_marker"

unset UPSTASH_REDIS_REST_URL UPSTASH_REDIS_REST_TOKEN REDIS_URL AGENT_REDIS_URL
export UPSTASH_REDIS_REST_URL=
export UPSTASH_REDIS_REST_TOKEN=
export REDIS_URL=
export AGENT_REDIS_URL=
unset CLOUDINARY_API_KEY CLOUDINARY_CLOUD_NAME CLOUDINARY_API_SECRET FEEPAYER_PRIVATE_KEY
export CLOUDINARY_API_KEY=
export CLOUDINARY_CLOUD_NAME=
export CLOUDINARY_API_SECRET=
export FEEPAYER_PRIVATE_KEY=

APP_ENV="${APP_ENV:-$(env_get APP_ENV)}"
NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL:-$(env_get NEXT_PUBLIC_SITE_URL)}"
IS_LOCAL="${IS_LOCAL:-$(env_get IS_LOCAL)}"
NEXT_PUBLIC_PRIVY_APP_ID="${NEXT_PUBLIC_PRIVY_APP_ID:-$(env_get NEXT_PUBLIC_PRIVY_APP_ID)}"
PRIVY_APP_SECRET="${PRIVY_APP_SECRET:-$(env_get PRIVY_APP_SECRET)}"
PRIVY_VERIFICATION_KEY="${PRIVY_VERIFICATION_KEY:-$(env_get PRIVY_VERIFICATION_KEY)}"

export APP_ENV="${APP_ENV:-development}"
export NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL:-http://127.0.0.1:${PORT}}"
export IS_LOCAL="${IS_LOCAL:-true}"

if [[ -z "${NEXT_PUBLIC_RPC_URL:-}" ]]; then
  NEXT_PUBLIC_RPC_URL=example.invalid
fi
if [[ -z "${NEXT_PUBLIC_RPC_WS_URL:-}" ]]; then
  NEXT_PUBLIC_RPC_WS_URL=wss://example.invalid
fi
case "$NEXT_PUBLIC_RPC_URL" in
  example.invalid | api.devnet.solana.com) ;;
  *)
    echo "NEXT_PUBLIC_RPC_URL must be example.invalid or api.devnet.solana.com. This skill does not inherit any other Solana RPC from .env."
    exit 1
    ;;
esac
case "$NEXT_PUBLIC_RPC_WS_URL" in
  wss://example.invalid | wss://api.devnet.solana.com) ;;
  *)
    echo "NEXT_PUBLIC_RPC_WS_URL must be wss://example.invalid or wss://api.devnet.solana.com. This skill does not inherit any other Solana RPC from .env."
    exit 1
    ;;
esac
export NEXT_PUBLIC_RPC_URL
export NEXT_PUBLIC_RPC_WS_URL

if [[ -n "${PRIVY_TEST_APP_ID:-}" && -z "${NEXT_PUBLIC_PRIVY_APP_ID:-}" ]]; then
  export NEXT_PUBLIC_PRIVY_APP_ID="$PRIVY_TEST_APP_ID"
fi
if [[ -n "${PRIVY_TEST_APP_SECRET:-}" && -z "${PRIVY_APP_SECRET:-}" ]]; then
  export PRIVY_APP_SECRET="$PRIVY_TEST_APP_SECRET"
fi
if [[ -n "${PRIVY_TEST_VERIFICATION_KEY:-}" && -z "${PRIVY_VERIFICATION_KEY:-}" ]]; then
  export PRIVY_VERIFICATION_KEY="$PRIVY_TEST_VERIFICATION_KEY"
fi

VERIFY_PRIVY_PLACEHOLDER=0
if [[ -z "${NEXT_PUBLIC_PRIVY_APP_ID:-}" ]]; then
  export NEXT_PUBLIC_PRIVY_APP_ID=clverify00000000000000000
  VERIFY_PRIVY_PLACEHOLDER=1
fi
if [[ -z "${PRIVY_APP_SECRET:-}" ]]; then
  export PRIVY_APP_SECRET=verify-local-not-a-privy-secret
  VERIFY_PRIVY_PLACEHOLDER=1
fi
export VERIFY_PRIVY_PLACEHOLDER

node_major=$(mise exec -- node -p "process.versions.node.split('.')[0]")
if [[ "$node_major" != "24" ]]; then
  echo "Node 24 is required. mise exec -- node is v$(mise exec -- node -v)."
  exit 1
fi

mkdir -p "$RUN_DIR"
umask 077
{
  printf 'export DATABASE_URL=%q\n' "$DATABASE_URL"
  printf 'export DATABASE_URL_UNPOOLED=%q\n' "$DATABASE_URL_UNPOOLED"
  printf 'export APP_ENV=%q\n' "$APP_ENV"
  printf 'export NEXT_PUBLIC_SITE_URL=%q\n' "$NEXT_PUBLIC_SITE_URL"
  printf 'export NEXT_PUBLIC_RPC_URL=%q\n' "$NEXT_PUBLIC_RPC_URL"
  printf 'export NEXT_PUBLIC_RPC_WS_URL=%q\n' "$NEXT_PUBLIC_RPC_WS_URL"
  printf 'export IS_LOCAL=%q\n' "$IS_LOCAL"
  printf 'export VERIFY_PRIVY_PLACEHOLDER=%q\n' "$VERIFY_PRIVY_PLACEHOLDER"
  printf 'unset UPSTASH_REDIS_REST_URL UPSTASH_REDIS_REST_TOKEN REDIS_URL AGENT_REDIS_URL\n'
  printf 'export UPSTASH_REDIS_REST_URL=\n'
  printf 'export UPSTASH_REDIS_REST_TOKEN=\n'
  printf 'export REDIS_URL=\n'
  printf 'export AGENT_REDIS_URL=\n'
  printf 'export SHADOW_DATABASE_URL=\n'
  printf 'unset CLOUDINARY_API_KEY CLOUDINARY_CLOUD_NAME CLOUDINARY_API_SECRET FEEPAYER_PRIVATE_KEY\n'
  printf 'export CLOUDINARY_API_KEY=\n'
  printf 'export CLOUDINARY_CLOUD_NAME=\n'
  printf 'export CLOUDINARY_API_SECRET=\n'
  printf 'export FEEPAYER_PRIVATE_KEY=\n'
  if [[ -n "${STAGING_NEON_ENDPOINT:-}" ]]; then
    printf 'export STAGING_NEON_ENDPOINT=%q\n' "$STAGING_NEON_ENDPOINT"
  fi
  if [[ -n "${NEXT_PUBLIC_PRIVY_APP_ID:-}" ]]; then
    printf 'export NEXT_PUBLIC_PRIVY_APP_ID=%q\n' "$NEXT_PUBLIC_PRIVY_APP_ID"
  fi
  if [[ -n "${PRIVY_APP_SECRET:-}" ]]; then
    printf 'export PRIVY_APP_SECRET=%q\n' "$PRIVY_APP_SECRET"
  fi
  if [[ -n "${PRIVY_VERIFICATION_KEY:-}" ]]; then
    printf 'export PRIVY_VERIFICATION_KEY=%q\n' "$PRIVY_VERIFICATION_KEY"
  fi
} >"$RUN_DIR/env"
# shellcheck disable=SC1091
source "$RUN_DIR/env"

if [[ "${VERIFY_SKIP_SETUP:-}" != "1" ]]; then
  echo "Running mise run setup."
  (cd "$ROOT" && mise run setup)
fi

base="http://127.0.0.1:${PORT}"
api="${base}/api/listings?context=all&tab=all&category=All&status=open&sortBy=Date&order=asc"

if [[ -f "$RUN_DIR/port" && "$(<"$RUN_DIR/port")" != "$PORT" && -f "$RUN_DIR/pid" ]]; then
  old_pid=$(<"$RUN_DIR/pid")
  if [[ "$old_pid" =~ ^[0-9]+$ ]] && kill -0 "$old_pid" 2>/dev/null; then
    echo "A server is already recorded on a different port. Run cleanup.sh before VERIFY_PORT=$PORT."
    exit 1
  fi
fi

if [[ -f "$RUN_DIR/pid" ]]; then
  old_pid=$(<"$RUN_DIR/pid")
  if [[ "$old_pid" =~ ^[0-9]+$ ]] && kill -0 "$old_pid" 2>/dev/null; then
    recorded_sha=""
    if [[ -f "$RUN_DIR/sha" ]]; then
      recorded_sha=$(<"$RUN_DIR/sha")
    fi
    head_sha=$(git -C "$ROOT" rev-parse HEAD)
    if [[ "$recorded_sha" != "$head_sha" ]]; then
      echo "The recorded server is for a different git SHA than HEAD. Run cleanup.sh and launch again."
      exit 1
    fi
    echo "Reusing the server started as pid $old_pid"
  else
    rm -f "$RUN_DIR/pid"
  fi
fi

if [[ ! -f "$RUN_DIR/pid" ]]; then
  port_busy=1
  if command -v ss >/dev/null 2>&1; then
    if ss -ltn "sport = :$PORT" 2>/dev/null | awk 'NR>1 { found=1 } END { exit found ? 0 : 1 }'; then
      port_busy=0
    fi
  else
    if mise exec -- node --input-type=module -e '
      import net from "node:net";
      const port = Number(process.argv[1]);
      const server = net.createServer();
      server.once("error", () => process.exit(0));
      server.once("listening", () => {
        server.close(() => process.exit(1));
      });
      server.listen({ host: "127.0.0.1", port });
    ' "$PORT"; then
      port_busy=0
    fi
  fi
  if [[ "$port_busy" -eq 0 ]]; then
    echo "Port $PORT is already in use. Set VERIFY_PORT or stop that process yourself. Do not kill a process you did not start."
    exit 1
  fi
  echo "Starting pnpm dev on $base"
  mise exec -- node --input-type=module -e '
    import { spawn } from "node:child_process";
    import { openSync } from "node:fs";
    const log = openSync(process.argv[1], "w");
    const child = spawn("pnpm", ["dev", "-H", "127.0.0.1", "-p", process.argv[2]], {
      cwd: process.argv[3],
      detached: true,
      stdio: ["ignore", log, log],
      env: process.env,
    });
    child.unref();
    process.stdout.write(String(child.pid));
  ' "$RUN_DIR/server.log" "$PORT" "$ROOT" >"$RUN_DIR/pid"
fi

printf '%s\n' "$PORT" >"$RUN_DIR/port"
git -C "$ROOT" rev-parse HEAD >"$RUN_DIR/sha"

ready=0
for _ in $(seq 1 90); do
  health=$(curl -fsS --max-time 30 "$base/healthz" 2>/dev/null || true)
  page=$(curl -fsS --max-time 30 "$base/earn/all" 2>/dev/null || true)
  body=$(curl -fsS --max-time 30 "$api" 2>/dev/null || true)
  if [[ "$health" == *'"status":"ok"'* && "$page" == *"own cover"* && "$body" == *'"slug":"qa-open-bounty"'* ]]; then
    ready=1
    break
  fi
  if [[ -f "$RUN_DIR/pid" ]]; then
    live=$(<"$RUN_DIR/pid")
    if [[ "$live" =~ ^[0-9]+$ ]] && ! kill -0 "$live" 2>/dev/null; then
      echo "The dev server exited. Last log lines:"
      tail -n 40 "$RUN_DIR/server.log" || true
      exit 1
    fi
  fi
  sleep 2
done

if [[ "$ready" -ne 1 ]]; then
  echo "The server never became usable. Last log lines:"
  tail -n 40 "$RUN_DIR/server.log" || true
  bash "$SKILL_DIR/scripts/cleanup.sh" || true
  exit 1
fi

echo "ready $base/earn/all"
