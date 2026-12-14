#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C

usage() {
  cat <<'EOF'
emit-diff.sh [base-ref]    (default base-ref: HEAD)

Compares the JavaScript tsc emits for base-ref against the working tree, to
separate edits that only move types from edits that move executable code.

What a PASS does and does not mean. It means: every emitted file compared was
either identical, or identical after formatting. It does not mean behaviour is
unchanged. Extracting a function moves emitted code without changing behaviour,
and both sides are compiled with the working tree's tsconfig, so a PASS says
nothing about a compiler-option change. Read the differences; do not cite this
exit status as proof.

Exit 0 = compared clean.  Exit 1 = emitted code differs.  Exit 2 = the
comparison could not be made, which is never a pass.
EOF
}

if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then usage; exit 0; fi

BASE_REF="${1:-HEAD}"
REPO_ROOT="$(git rev-parse --show-toplevel)"
WORK="$(mktemp -d -t emit-diff-XXXXXX)"
BASE_TREE="$WORK/base-tree"

cleanup() {
  git -C "$REPO_ROOT" worktree remove --force "$BASE_TREE" 2>/dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT

emit() {
  local tree="$1" out="$2" label="$3"
  ( cd "$tree" && npx tsc -p tsconfig.json \
      --noEmit false --outDir "$out" \
      --declaration false --sourceMap false --inlineSourceMap false \
      --removeComments true --incremental false --tsBuildInfoFile /dev/null \
      >/dev/null 2>&1 ) || true

  if [ ! -d "$out" ] || [ -z "$(find "$out" -name '*.js' -print -quit 2>/dev/null)" ]; then
    echo "ERROR  emitted no JavaScript for $label."
    echo "       tsc tolerates type errors here, so this means it could not run:"
    echo "       a missing node_modules, an unresolvable tsconfig, or no npx."
    echo "       The comparison cannot be made. This is not a pass."
    exit 2
  fi
}

echo "base-ref : $BASE_REF"
git -C "$REPO_ROOT" worktree add --detach --quiet "$BASE_TREE" "$BASE_REF"
ln -s "$REPO_ROOT/node_modules" "$BASE_TREE/node_modules"

if ! diff -q "$BASE_TREE/tsconfig.json" "$REPO_ROOT/tsconfig.json" >/dev/null 2>&1; then
  echo
  echo "BLIND SPOT  tsconfig.json differs between $BASE_REF and the working tree."
  { diff -u "$BASE_TREE/tsconfig.json" "$REPO_ROOT/tsconfig.json" || true; } \
    | tail -n +3 | sed 's/^/  /'
  echo
  echo "  Both sides are compiled with the working tree's tsconfig so that only"
  echo "  source edits can move the output. That makes the result below blind to"
  echo "  the compiler-option change itself. A PASS says nothing about it."
  echo "  Verify a tsconfig change against the shipping path instead."
  echo
fi

cp "$REPO_ROOT/tsconfig.json" "$BASE_TREE/tsconfig.json"

echo "emitting base..."
emit "$BASE_TREE" "$WORK/base" "$BASE_REF"
echo "emitting working tree..."
emit "$REPO_ROOT" "$WORK/head" "the working tree"

diff -r -q "$WORK/base" "$WORK/head" >"$WORK/report" 2>&1 && rc=0 || rc=$?

if [ "$rc" -ge 2 ]; then
  echo "ERROR  diff exited $rc, which means it could not complete the comparison."
  sed 's/^/  /' "$WORK/report" | head -10
  echo "       This is not a pass."
  exit 2
fi

if [ "$rc" -eq 0 ]; then
  echo "PASS  emitted JS byte-identical across every compared file"
  exit 0
fi

cosmetic=0
real=0
real_report="$WORK/real"
: >"$real_report"

normalise() {
  npx prettier --parser babel --no-config "$1" >"$2" 2>/dev/null
}

while read -r _ a _ b _; do
  [ -f "${a:-}" ] && [ -f "${b:-}" ] || continue
  rel="${a#"$WORK/base/"}"
  if normalise "$a" "$WORK/na" && normalise "$b" "$WORK/nb" \
     && diff -q "$WORK/na" "$WORK/nb" >/dev/null 2>&1; then
    cosmetic=$((cosmetic + 1))
    continue
  fi
  real=$((real + 1))
  {
    echo "--- $rel"
    { diff -u "$a" "$b" || true; } | tail -n +3 | sed 's/^/  /' | head -40
  } >>"$real_report"
done < <(grep '^Files ' "$WORK/report" || true)

while IFS= read -r line; do
  [ -n "$line" ] || continue
  real=$((real + 1))
  echo "--- $line" >>"$real_report"
done < <(grep '^Only in ' "$WORK/report" || true)

unparsed="$(grep -cvE '^(Files |Only in )' "$WORK/report" || true)"
if [ "${unparsed:-0}" -gt 0 ]; then
  echo "ERROR  diff reported $unparsed line(s) in a shape this script does not parse:"
  grep -vE '^(Files |Only in )' "$WORK/report" | sed 's/^/  /' | head -10
  echo "       Only 'Files X and Y differ' and 'Only in' are counted, so anything"
  echo "       else would be silently dropped and read as cleanliness."
  echo "       The comparison cannot be trusted. This is not a pass."
  exit 2
fi

if [ "$real" -eq 0 ]; then
  echo "PASS  $cosmetic file(s) differ only in formatting after normalisation"
  echo "      no emitted code moved; read the usage note on what that excludes"
  exit 0
fi

echo "FAIL  $real file(s) differ in emitted code ($cosmetic formatting-only)"
echo
cat "$real_report"
exit 1
