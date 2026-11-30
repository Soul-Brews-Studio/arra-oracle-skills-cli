#!/usr/bin/env zsh
# scan.sh <repo dir> <base ref> [since-sha]
# Facts for the ledger: merge-base, commits, size, areas, commit list, new/removed files,
# routes and env vars added. Read-only. With since-sha, only what came after it.
setopt pipefail
R=$1 BASE=$2 SINCE=${3:-}
[ -d "$R" ] || { echo "no repo $R" >&2; exit 1; }
git -C $R fetch -q origin ${BASE#origin/} 2>/dev/null
MB=$(git -C $R merge-base HEAD $BASE) || exit 1
FROM=${SINCE:-$MB}
echo "repo        $(git -C $R rev-parse --show-toplevel)"
echo "branch      $(git -C $R branch --show-current) @ $(git -C $R rev-parse --short HEAD)"
echo "base        $BASE @ $(git -C $R rev-parse --short $BASE)  merge-base $(git -C $R log -1 --format='%h %ad' --date=short $MB)"
echo "range       $(git -C $R rev-parse --short $FROM)..HEAD"
echo "commits     $(git -C $R rev-list --count $FROM..HEAD) ahead · $(git -C $R rev-list --count HEAD..$BASE) behind base"
echo "size        $(git -C $R diff --shortstat $FROM HEAD)"
echo; echo "== areas (dirstat, files %)"; git -C $R diff --dirstat=files,3 $FROM HEAD
echo; echo "== commits (oldest first)"; git -C $R log --reverse --format='%h %ad %s' --date=short $FROM..HEAD
echo; echo "== files added"; git -C $R diff --name-status --diff-filter=A $FROM HEAD | cut -f2 | rg -v '(^|/)(bun\.lock|package-lock\.json)$' | head -150
echo; echo "== files removed"; git -C $R diff --name-status --diff-filter=D $FROM HEAD | cut -f2 | head -60
echo; echo "== routes added (+ lines with .get/.post/.put/.delete('/...'))"
git -C $R diff $FROM HEAD -- 'src/**/*.ts' ':!**/*.test.ts' ':!**/__tests__/**' | rg "^\+.*\.(get|post|put|patch|delete)\(\s*['\"\`]/" | sed 's/^+\s*//' | head -60
echo; echo "== env vars mentioned in added lines"
git -C $R diff $FROM HEAD -- ':!**/*.test.ts' | rg -o "^\+.*" | rg -o "\b(ORACLE|ARRA|VITE)_[A-Z0-9_]+" | sort | uniq -c | sort -rn | head -40
echo; echo "== dependencies changed"; git -C $R diff $FROM HEAD -- '**/package.json' package.json | rg '^[+-]\s+"[@a-z]' | head -30
