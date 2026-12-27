#!/usr/bin/env bash
# remove-slide.sh — delete a deck folder and unregister it from the hub.
#
# Usage:
#   bash scripts/remove-slide.sh <deck-id>
#
# Find the id on the hub homepage (the 🗑 button copies the full command),
# or list them with:  ls slides/
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"

ID="${1:-}"
if [[ -z "$ID" ]]; then
  echo "usage: remove-slide.sh <deck-id>" >&2
  echo "existing decks:" >&2; ls slides/ 2>/dev/null >&2 || true
  exit 1
fi


node "$ROOT/scripts/manifest-edit.mjs" remove "$ID"

echo ""
echo "  next:  bash scripts/publish.sh \"remove: $ID\""
