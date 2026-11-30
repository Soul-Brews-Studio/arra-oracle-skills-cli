#!/usr/bin/env bash
# No build junk tracked under skills/ or src/skills/.
#
# Four `__pycache__/*.pyc` files reached the shelf — and release v26.11.30-alpha.1459 —
# through a `git add -A` after running the /rrr python tests. Nothing ignored them, and
# the "no untracked generated artifacts" gate only watches .claude-plugin and README.md,
# so eight green gates said nothing. Everything under skills/ is copied verbatim onto a
# user's disk by `npx skills` and by our own installer, so a stray .pyc is shipped, is
# tied to one interpreter version (cpython-314), and is never read by anything.
set -euo pipefail

PATTERN='(^|/)(__pycache__/|\.DS_Store$|node_modules/)|\.(pyc|pyo|class|o|so|dylib|log|tmp|swp|orig|rej)$'

hits=$(git ls-files skills src/skills | grep -E "$PATTERN" || true)

if [ -n "$hits" ]; then
  echo "Build junk is tracked under the shelf/vault — these ship to every user:"
  echo "$hits" | sed 's/^/  /'
  echo
  echo "Remove with:  git rm --cached -r <path>   (and add a .gitignore rule)"
  exit 1
fi

count=$(git ls-files skills src/skills | wc -l | tr -d ' ')
echo "✓ $count tracked shelf/vault files, no build junk"
