#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
node tests/core.mjs
node cli.mjs ferry > dist/ferry.json
cmp dist/ferry.json evidence/ferry.json
node cli.mjs --verify dist/ferry.json
if [ "${BENCH:-0}" = 1 ]; then
  python3 -V
  python3 -B tests/oracle.py > dist/oracle.json
  cat dist/oracle.json
  python3 -B tests/pairs.py > dist/pairs.json
  cat dist/pairs.json
  node tests/bench.mjs > dist/bench.json
  node -e "const b=require('./dist/bench.json'); console.log('Peak RSS KiB',b.peakRssKiB,'stress median ms',b.stress.medianMs)"
fi
if [ "${BROWSER:-0}" = 1 ]; then
  node tests/browser.mjs
fi
