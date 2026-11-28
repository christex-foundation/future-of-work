#!/usr/bin/env bash
# Apply schema, seed listings, and start next dev. Prints ready only when browse works.
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SKILL_DIR=$(cd "$SCRIPT_DIR/.." && pwd)
ROOT=$(cd "$SKILL_DIR/../../.." && pwd)
RUN_DIR="$SKILL_DIR/.run"

PORT="${VERIFY_PORT:-3000}"
export DATABASE_URL="${VERIFY_DATABASE_URL:-mysql://fow:fow@127.0.0.1:3306/fow_verify}"
export REDIS_URL="${VERIFY_REDIS_URL:-redis://127.0.0.1:6379}"
export AGENT_REDIS_URL="${AGENT_REDIS_URL:-$REDIS_URL}"
export NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL:-http://127.0.0.1:${PORT}/}"
export NEXT_PUBLIC_RPC_URL="${NEXT_PUBLIC_RPC_URL:-example.invalid}"
export NEXT_PUBLIC_RPC_WS_URL="${NEXT_PUBLIC_RPC_WS_URL:-wss://example.invalid}"
export IS_LOCAL="${IS_LOCAL:-true}"
export UPSTASH_REDIS_REST_URL="${UPSTASH_REDIS_REST_URL:-https://example.invalid}"
export UPSTASH_REDIS_REST_TOKEN="${UPSTASH_REDIS_REST_TOKEN:-verify-unused}"
export NEXTAUTH_SECRET="${NEXTAUTH_SECRET:-verify-next-auth-unused}"
export NEXTAUTH_URL="${NEXTAUTH_URL:-http://127.0.0.1:${PORT}}"
export HUSKY=0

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

node_major=$(node -p "process.versions.node.split('.')[0]")
if [[ "$node_major" != "24" ]]; then
  echo "Node 24 is required. This shell is $(node -v). package.json engines is >=24 <25."
  exit 1
fi

if [[ ! -f "$ROOT/package.json" ]]; then
  echo "Repo root was not found at $ROOT"
  exit 1
fi

mkdir -p "$RUN_DIR"
umask 077
{
  printf 'export DATABASE_URL=%q\n' "$DATABASE_URL"
  printf 'export REDIS_URL=%q\n' "$REDIS_URL"
  printf 'export AGENT_REDIS_URL=%q\n' "$AGENT_REDIS_URL"
  printf 'export NEXT_PUBLIC_SITE_URL=%q\n' "$NEXT_PUBLIC_SITE_URL"
  printf 'export NEXT_PUBLIC_RPC_URL=%q\n' "$NEXT_PUBLIC_RPC_URL"
  printf 'export NEXT_PUBLIC_RPC_WS_URL=%q\n' "$NEXT_PUBLIC_RPC_WS_URL"
  printf 'export IS_LOCAL=%q\n' "$IS_LOCAL"
  printf 'export UPSTASH_REDIS_REST_URL=%q\n' "$UPSTASH_REDIS_REST_URL"
  printf 'export UPSTASH_REDIS_REST_TOKEN=%q\n' "$UPSTASH_REDIS_REST_TOKEN"
  printf 'export NEXTAUTH_SECRET=%q\n' "$NEXTAUTH_SECRET"
  printf 'export NEXTAUTH_URL=%q\n' "$NEXTAUTH_URL"
  printf 'export VERIFY_PRIVY_PLACEHOLDER=%q\n' "$VERIFY_PRIVY_PLACEHOLDER"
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

if ! redis-cli -u "$REDIS_URL" ping 2>/dev/null | grep -qx PONG; then
  echo "Redis did not answer PING at $REDIS_URL"
  exit 1
fi

if [[ ! -d "$SKILL_DIR/node_modules/mysql2" ]]; then
  echo "Installing mysql2 for the seed script."
  npm install --prefix "$SKILL_DIR" mysql2
fi

if [[ ! -d "$ROOT/node_modules/next" ]]; then
  echo "Installing repo dependencies."
  (cd "$ROOT" && pnpm install --frozen-lockfile)
fi

schema_ready=0
if node "$SKILL_DIR/scripts/sql.mjs" "SELECT 1 AS ok FROM \`User\` LIMIT 1" >/dev/null 2>&1; then
  schema_ready=1
fi

if [[ "$schema_ready" -ne 1 ]]; then
  echo "Applying the Prisma schema to the empty database."
  (
    cd "$ROOT"
    if [[ -d prisma/migrations ]] && find prisma/migrations -mindepth 1 -maxdepth 1 -type d ! -name '.*' | grep -q .; then
      pnpm exec prisma migrate deploy
    else
      pnpm exec prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script \
        | pnpm exec prisma db execute --stdin
    fi
  )
fi

seeded=$(node "$SKILL_DIR/scripts/sql.mjs" "SELECT slug FROM Bounties WHERE slug = 'design-fow-brand-kit'")
if [[ "$seeded" == "[]" ]]; then
  echo "Seeding listings with scripts/seed-listings.mjs"
  (
    cd "$ROOT"
    node --import "$SKILL_DIR/scripts/register-mysql2.mjs" scripts/seed-listings.mjs
  )
else
  echo "Seed listing design-fow-brand-kit is already present."
fi

base="http://127.0.0.1:${PORT}"
api="${base}/api/listings?context=all&tab=all&category=All&status=open&sortBy=Date&order=asc"

if [[ -f "$RUN_DIR/port" && "$(<"$RUN_DIR/port")" != "$PORT" && -f "$RUN_DIR/pid" ]]; then
  old_pid=$(<"$RUN_DIR/pid")
  if [[ "$old_pid" =~ ^[0-9]+$ ]] && kill -0 "$old_pid" 2>/dev/null; then
    echo "A server is already recorded on port $(<"$RUN_DIR/port"). Run cleanup.sh before VERIFY_PORT=$PORT."
    exit 1
  fi
fi

if [[ -f "$RUN_DIR/pid" ]]; then
  old_pid=$(<"$RUN_DIR/pid")
  if [[ "$old_pid" =~ ^[0-9]+$ ]] && kill -0 "$old_pid" 2>/dev/null; then
    echo "Reusing the server started as pid $old_pid"
  else
    rm -f "$RUN_DIR/pid"
  fi
fi

if [[ ! -f "$RUN_DIR/pid" ]]; then
  if ss -ltn "sport = :$PORT" 2>/dev/null | awk 'NR>1 { found=1 } END { exit found ? 0 : 1 }'; then
    echo "Port $PORT is already in use. Set VERIFY_PORT or stop that process yourself. Do not kill a process you did not start."
    exit 1
  fi
  echo "Starting pnpm dev on $base"
  node --input-type=module -e '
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
  page=$(curl -fsS --max-time 30 "$base/earn/all" 2>/dev/null || true)
  body=$(curl -fsS --max-time 30 "$api" 2>/dev/null || true)
  if [[ "$page" == *"own cover"* && "$body" == *"design-fow-brand-kit"* ]]; then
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
