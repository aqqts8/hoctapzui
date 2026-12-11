#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[Loi] May chua cai Node.js (>= 18). Tai tai https://nodejs.org/"
  exit 1
fi

node scripts/run-local.mjs

