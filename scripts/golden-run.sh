#!/usr/bin/env bash
# Seed 42: 500 years must match the saved events, and 4,500 years the saved hash.
# Use --update only when the change in history is intended, and say so in the job summary.
set -euo pipefail
cd "$(dirname "$0")/.."

case "${1:-}" in
  "") ;;
  --update) export UPDATE_GOLDEN=1 ;;
  *) echo "usage: scripts/golden-run.sh [--update]" >&2; exit 2 ;;
esac

cargo test --quiet --manifest-path core/Cargo.toml --test golden --test history golden_

if [[ -n "${UPDATE_GOLDEN:-}" ]]; then
  echo "golden file updated"
else
  echo "golden run matches"
fi
