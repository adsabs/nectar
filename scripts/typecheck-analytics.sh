#!/bin/bash

set -uo pipefail

TMP_OUT=$(mktemp)

echo "Running tsc --noEmit..."
npx tsc --noEmit > "$TMP_OUT" 2>&1
TSC_EXIT=$?

ANALYTICS_LINES=$(grep "src/lib/analytics" "$TMP_OUT" || true)
TOTAL_ERRORS=$(grep -c "error TS" "$TMP_OUT" || true)

FAILED=0

if [ "$TSC_EXIT" -ne 0 ] && [ "$TOTAL_ERRORS" -eq 0 ]; then
  echo "FAIL: tsc exited $TSC_EXIT but produced no 'error TS' lines. That means tsc failed to run (missing binary, bad flag, crash) rather than that the project is clean. Captured output:"
  cat "$TMP_OUT"
  FAILED=1
fi

if [ "$TSC_EXIT" -eq 0 ] && [ "$TOTAL_ERRORS" -gt 0 ]; then
  echo "FAIL: tsc exited 0 but its output contains $TOTAL_ERRORS 'error TS' line(s). That combination should not happen; this script's parsing no longer matches tsc's real behavior."
  FAILED=1
fi

if [ -n "$ANALYTICS_LINES" ]; then
  echo "FAIL: tsc reported errors under src/lib/analytics:"
  echo "$ANALYTICS_LINES"
  FAILED=1
fi

rm -f "$TMP_OUT"

if [ "$FAILED" -ne 0 ]; then
  exit 1
fi

echo "OK: 0 analytics errors ($TOTAL_ERRORS elsewhere)."
exit 0
