#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
BUNDLE_DIR="$ROOT_DIR/out/renderer"
ALLOWLIST_FILE="$ROOT_DIR/config/renderer-allowlist.txt"

if [ ! -d "$BUNDLE_DIR" ]; then
  echo "Renderer bundle not found at $BUNDLE_DIR. Run build first." >&2
  exit 2
fi

if [ ! -f "$ALLOWLIST_FILE" ]; then
  echo "Allowlist not found at $ALLOWLIST_FILE" >&2
  exit 2
fi

echo "Scanning renderer bundle for Node globals (process, Buffer, __dirname)..."

matches=$(rg -n --no-heading -S "\\bprocess\\b|\\bBuffer\\b|__dirname" "$BUNDLE_DIR" || true)

if [ -z "$matches" ]; then
  echo "✅ No Node globals found in renderer bundle."
  exit 0
fi

# Filter against allowlist patterns (regex, one per line, ignore comments/blanks)
filtered=""
while IFS= read -r line; do
  file_and_text="$line"
  text_part="${file_and_text#*:}"
  text_part="${text_part#*:}"

  skip=false
  while IFS= read -r pattern || [ -n "$pattern" ]; do
    [[ -z "$pattern" || "$pattern" =~ ^# ]] && continue
    if echo "$text_part" | rg -q -S "$pattern"; then
      skip=true
      break
    fi
  done < "$ALLOWLIST_FILE"

  if [ "$skip" != true ]; then
    filtered+="$file_and_text"$'\n'
  fi
done <<< "$matches"

if [ -n "$filtered" ]; then
  echo "\n❌ Disallowed Node global usages detected in renderer bundle:"
  echo "$filtered"
  echo "\nIf a line is a safe defensive check, add a precise regex to $ALLOWLIST_FILE."
  exit 1
fi

echo "✅ Renderer bundle scan passed (no unguarded Node globals)."
exit 0

