#!/usr/bin/env bash
# Read-only check. Exit 0 when this instance is worth driving.
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SKILL_DIR=$(cd "$SCRIPT_DIR/.." && pwd)
ROOT=$(cd "$SKILL_DIR/../../.." && pwd)
RUN_DIR="$SKILL_DIR/.run"
fail=0

say() {
  printf '%s\n' "$1"
}

note_fail() {
  say "$1"
  fail=1
}

if [[ ! -f "$RUN_DIR/env" || ! -f "$RUN_DIR/pid" || ! -f "$RUN_DIR/port" || ! -f "$RUN_DIR/sha" ]]; then
  note_fail "doctor: launch has not recorded a run in $RUN_DIR"
  exit 1
fi

# shellcheck disable=SC1091
source "$RUN_DIR/env"

pid=$(<"$RUN_DIR/pid")
port=$(<"$RUN_DIR/port")
sha=$(<"$RUN_DIR/sha")
head_sha=$(git -C "$ROOT" rev-parse HEAD)

if kill -0 "$pid" 2>/dev/null; then
  say "process=up pid=$pid"
else
  note_fail "process=down pid=$pid"
fi

if [[ "$sha" == "$head_sha" ]]; then
  say "build=$sha"
else
  note_fail "build=mismatch launched=$sha head=$head_sha"
fi

dirty=$(git -C "$ROOT" status --porcelain)
if [[ -n "$dirty" ]]; then
  say "dirty=yes"
else
  say "dirty=no"
fi

listener=""
if command -v ss >/dev/null 2>&1; then
  listener=$(ss -ltnp "sport = :$port" 2>/dev/null | awk -F'pid=' 'NR>1 && /pid=/ { split($2, a, ","); print a[1]; exit }')
fi

ours=0
if [[ -n "$listener" ]]; then
  cur=$listener
  while [[ -n "$cur" && "$cur" != "0" && "$cur" != "1" ]]; do
    if [[ "$cur" == "$pid" ]]; then
      ours=1
      break
    fi
    cur=$(ps -o ppid= -p "$cur" 2>/dev/null | tr -d ' ' || true)
  done
fi

if [[ "$ours" == "1" ]]; then
  say "port=$port owner=$listener launched=$pid"
else
  note_fail "port=$port owner=${listener:-unknown} launched=$pid"
fi

export PATH="$SKILL_DIR/node_modules/.bin:${PATH:-}"
if ! version_json=$(node "$SKILL_DIR/scripts/sql.mjs" "SELECT VERSION() AS version"); then
  note_fail "database=down"
else
  version=$(node -e 'const rows=JSON.parse(process.argv[1]); process.stdout.write(String(rows[0]?.version ?? ""))' "$version_json")
  if [[ "$version" == 10.11.* ]]; then
    count_json=$(node "$SKILL_DIR/scripts/sql.mjs" "SELECT COUNT(*) AS n FROM Bounties WHERE slug = 'design-fow-brand-kit'")
    count=$(node -e 'const rows=JSON.parse(process.argv[1]); process.stdout.write(String(rows[0]?.n ?? "0"))' "$count_json")
    say "database=up version=$version slug=design-fow-brand-kit rows=$count"
    if [[ "$count" == "0" ]]; then
      note_fail "database=missing-seed slug=design-fow-brand-kit"
    fi
  else
    note_fail "database=wrong-version version=$version expected=10.11"
  fi
fi

redis_target="${REDIS_URL:-redis://127.0.0.1:6379}"
if redis-cli -u "$redis_target" ping 2>/dev/null | grep -qx PONG; then
  say "redis=up url=$redis_target"
else
  note_fail "redis=down url=$redis_target"
fi

app_id="${NEXT_PUBLIC_PRIVY_APP_ID:-}"
app_secret="${PRIVY_APP_SECRET:-}"
verification_key="${PRIVY_VERIFICATION_KEY:-}"
app_len=${#app_id}
secret_len=${#app_secret}
key_ok=0
if [[ "$verification_key" == *"BEGIN PUBLIC KEY"* && "$verification_key" == *"END PUBLIC KEY"* ]]; then
  key_ok=1
fi

if [[ "${VERIFY_PRIVY_PLACEHOLDER:-0}" == "1" ]]; then
  say "auth=blocked reason=placeholder"
elif [[ "$app_len" -eq 25 && "$secret_len" -gt 0 && "$key_ok" -eq 1 ]]; then
  say "auth=valid appIdLength=25"
else
  missing=""
  if [[ "$app_len" -ne 25 ]]; then
    missing="${missing} NEXT_PUBLIC_PRIVY_APP_ID"
  fi
  if [[ "$secret_len" -eq 0 ]]; then
    missing="${missing} PRIVY_APP_SECRET"
  fi
  if [[ "$key_ok" -eq 0 ]]; then
    missing="${missing} PRIVY_VERIFICATION_KEY"
  fi
  say "auth=blocked missing=${missing# }"
fi

if [[ "$fail" -ne 0 ]]; then
  exit 1
fi
