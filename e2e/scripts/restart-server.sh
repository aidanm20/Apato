#!/usr/bin/env bash
# Rebuilds the e2e build and (re)starts it on :3100 in the foreground.
set -e
cd "$(dirname "$0")/../.."
PID=$(netstat -ano | grep ":3100 " | grep LISTEN | awk '{print $5}' | head -1)
[ -n "$PID" ] && taskkill //PID "$PID" //F >/dev/null 2>&1 || true
set -a; . e2e/.env.test; set +a
export NEXT_DIST_DIR=.next-e2e
npx next build > test-results/build.log 2>&1 || { tail -30 test-results-build.log; exit 1; }
exec npx next start -p 3100
