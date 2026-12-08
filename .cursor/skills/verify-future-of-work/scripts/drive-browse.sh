#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Drive the public listings board and write evidence. Does not sign in.
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SKILL_DIR=$(cd "$SCRIPT_DIR/.." && pwd)
RUN_DIR="$SKILL_DIR/.run"
PLAYWRIGHT_VERSION="1.65.1"

if [[ ! -f "$RUN_DIR/env" || ! -f "$RUN_DIR/port" ]]; then
  echo "Run launch.sh before drive-browse.sh"
  exit 1
fi

# shellcheck disable=SC1091
source "$RUN_DIR/env"
VERIFY_PORT=$(<"$RUN_DIR/port")
export VERIFY_PORT

node_cmd=(node)
if command -v mise >/dev/null 2>&1; then
  node_cmd=(mise exec -- node)
fi

if "${node_cmd[@]}" --input-type=module -e "import 'playwright'" >/dev/null 2>&1; then
  pnpm exec playwright install chromium
else
  dlx_bin=$(pnpm dlx --package "playwright@${PLAYWRIGHT_VERSION}" node -e 'process.stdout.write(process.env.PATH.split(":").find((entry) => entry.includes("/pnpm/dlx/")) || "")')
  if [[ -z "$dlx_bin" ]]; then
    echo "pnpm dlx did not provide Playwright ${PLAYWRIGHT_VERSION}."
    exit 1
  fi
  export PLAYWRIGHT_ENTRY
  PLAYWRIGHT_ENTRY="$(dirname "$dlx_bin")/playwright/index.mjs"
  "$dlx_bin/playwright" install chromium
fi

exec "${node_cmd[@]}" "$SKILL_DIR/scripts/drive-browse.mjs"
