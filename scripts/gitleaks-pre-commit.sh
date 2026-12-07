#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2026 Christex Foundation
# Lightweight Git pre-commit hook: Gitleaks on staged changes.
# Copied from christex-foundation/engineering-standards@400eff2211ea077a316b0556937503e48536f198
# Use this if you do not want the pre-commit framework.
# Install: scripts/install-gitleaks-hook.sh
# This repo also has Husky + lint-staged; the installer refuses to overwrite
# a non-Gitleaks hook, so prefer the pre-commit framework if Husky is in use.
set -euo pipefail

if ! command -v gitleaks >/dev/null 2>&1; then
  cat >&2 <<'EOF'
gitleaks is not installed. Install it, then retry the commit:
  https://github.com/gitleaks/gitleaks#installing
  macOS:  brew install gitleaks
  else:   see the Gitleaks releases page
Or use the pre-commit framework instead (see .pre-commit-config.yaml).
EOF
  exit 1
fi

config_args=()
if [ -f .gitleaks.toml ]; then
  config_args+=(--config .gitleaks.toml)
elif [ -f gitleaks.toml ]; then
  config_args+=(--config gitleaks.toml)
fi

exec gitleaks protect --staged --redact "${config_args[@]}"
