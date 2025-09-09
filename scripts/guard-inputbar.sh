#!/usr/bin/env bash
set -euo pipefail

FILE="src/renderer/src/components/InputBar.tsx"
PATTERN='items-end|h-20|min-h-\[80px\]|\bmt-\d+|\bmb-\d+|\bpb-\d+|translate-y-'

if grep -nE "$PATTERN" "$FILE" >/dev/null; then
  echo "Guard failed: Forbidden class found in $FILE" >&2
  grep -nE "$PATTERN" "$FILE" >&2 || true
  exit 1
fi

echo "Guard passed: $FILE is clean."
