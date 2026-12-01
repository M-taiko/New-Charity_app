#!/usr/bin/env bash
# Rebuilds the audit's own library (e2e/audit/lib/*.ts) into one ESM bundle that plain-Node measurement
# scripts (e2e/audit/fix/*.mjs) can import without the Playwright test runner.
# Run from anywhere: bash frontend/e2e/audit/fix/lib/build-lib.sh
# It reads the library only — nothing in e2e/*.spec.ts or e2e/gates* is written.
set -euo pipefail
cd "$(dirname "$0")/../../../.."
rm -f e2e/audit/fix/lib/index.mjs
# the banner must hold a Windows path: a Git Bash "/e/..." would resolve against the current drive as E:\e\...
LIB_DIR="$(cygpath -m "$PWD")/e2e/audit/lib"
node_modules/.bin/esbuild e2e/audit/fix/lib/index.ts \
  --bundle --format=esm --platform=node --outfile=e2e/audit/fix/lib/index.mjs \
  --external:@playwright/test \
  --banner:js="const __dirname = '$LIB_DIR';"
