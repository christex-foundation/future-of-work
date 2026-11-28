#!/usr/bin/env bash
# Drive the public listings board and write evidence. Does not sign in.
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SKILL_DIR=$(cd "$SCRIPT_DIR/.." && pwd)
RUN_DIR="$SKILL_DIR/.run"

if [[ ! -f "$RUN_DIR/env" || ! -f "$RUN_DIR/port" ]]; then
  echo "Run launch.sh before drive-browse.sh"
  exit 1
fi

if [[ ! -d "$SKILL_DIR/node_modules/playwright" || ! -d "$SKILL_DIR/node_modules/mysql2" ]]; then
  echo "Installing Playwright and mysql2 in the skill directory."
  npm install --prefix "$SKILL_DIR" playwright mysql2
fi

node "$SKILL_DIR/node_modules/playwright/cli.js" install chromium

# shellcheck disable=SC1091
source "$RUN_DIR/env"
VERIFY_PORT=$(<"$RUN_DIR/port")
export VERIFY_PORT

exec node "$SKILL_DIR/scripts/drive-browse.mjs"
