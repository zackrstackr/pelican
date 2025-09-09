#!/usr/bin/env bash
set -euo pipefail

FILE="src/renderer/src/components/InputBar.tsx"
if [ ! -f "$FILE" ]; then
  echo "guard: $FILE not found, skipping"
  exit 0
fi

pat='(items-end|h-20|min-h-\[80px\]|translate-y-[^"'\''[:space:]]+|\bmt-[0-9]+\b|\bmb-[0-9]+\b|\bpb-[0-9]+\b)'
if grep -nE "$pat" "$FILE"; then
  echo "guard: forbidden pattern found in $FILE"
  exit 1
fi

echo "guard: OK"
