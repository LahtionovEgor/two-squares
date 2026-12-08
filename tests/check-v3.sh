#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

for script in src/*.js tests/*.test.js; do
  node --check "$script"
done

for test in infinity portals ui physics materials world-v3 regions-v3 portal-world migration performance; do
  node "tests/$test.test.js"
done
