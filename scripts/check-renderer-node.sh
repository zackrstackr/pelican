#!/usr/bin/env bash
set -euo pipefail

# Only scan our renderer source, not dependencies
ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
TARGET_DIR="$ROOT_DIR/src/renderer"

if [ ! -d "$TARGET_DIR" ]; then
  echo "Renderer directory not found: $TARGET_DIR" >&2
  exit 1
fi

echo "Checking renderer for Node API imports (fs, path, child_process)..."

# Look for explicit imports or requires of Node core modules
violations=$(rg -n \
  "(^|\s)from ['\"]fs['\"]|require\(['\"]fs['\"]\)|(^|\s)from ['\"]path['\"]|require\(['\"]path['\"]\)|(^|\s)from ['\"]child_process['\"]|require\(['\"]child_process['\"]\)" \
  "$TARGET_DIR" || true)

if [ -n "$violations" ]; then
  echo "\n❌ Disallowed Node imports found in renderer:"
  echo "$violations"
  echo "\nRenderer must not import 'fs', 'path', or 'child_process'."
  exit 1
fi

echo "✅ No disallowed Node imports found in renderer."
exit 0

