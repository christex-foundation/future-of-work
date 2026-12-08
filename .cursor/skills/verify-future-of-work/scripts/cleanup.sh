#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Stop the Next.js process this skill started. Leave evidence and the database.
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SKILL_DIR=$(cd "$SCRIPT_DIR/.." && pwd)
RUN_DIR="$SKILL_DIR/.run"
PID_FILE="$RUN_DIR/pid"

if [[ ! -f "$PID_FILE" ]]; then
  rm -f "$RUN_DIR/env"
  echo "cleanup: no pid file at $PID_FILE"
  exit 0
fi

pid=$(<"$PID_FILE")

if [[ ! "$pid" =~ ^[0-9]+$ ]]; then
  echo "cleanup: pid file is not a process id"
  rm -f "$PID_FILE" "$RUN_DIR/env"
  exit 0
fi

if ! kill -0 "$pid" 2>/dev/null; then
  echo "cleanup: process $pid is already gone"
  rm -f "$PID_FILE" "$RUN_DIR/env"
  exit 0
fi

pgid=$(ps -o pgid= -p "$pid" | tr -d ' ')
if [[ -z "$pgid" ]]; then
  echo "cleanup: could not read the process group for $pid"
  exit 1
fi

echo "cleanup: stopping process group $pgid"
kill -TERM -- "-$pgid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true

for _ in 1 2 3 4 5 6 7 8 9 10; do
  if ! kill -0 "$pid" 2>/dev/null; then
    break
  fi
  sleep 0.5
done

if kill -0 "$pid" 2>/dev/null; then
  kill -KILL -- "-$pgid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
fi

rm -f "$PID_FILE" "$RUN_DIR/env"
echo "cleanup: stopped $pid. Evidence under $SKILL_DIR/evidence was kept."
