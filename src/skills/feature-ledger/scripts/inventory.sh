#!/usr/bin/env zsh
# inventory.sh <repo dir> <ref>  — what a ref HAS (not what changed): the "old features" baseline.
# Counts from git ls-tree, so no checkout. Run once for the base and once for HEAD, then compare.
R=$1 REF=$2
ls_() { git -C $R ls-tree -r --name-only $REF -- "$@" 2>/dev/null; }
dirs_() { git -C $R ls-tree -d --name-only $REF "$1/" 2>/dev/null | sed "s#^$1/##"; }
echo "ref $REF @ $(git -C $R rev-parse --short $REF) · $(git -C $R log -1 --format=%ad --date=short $REF)"
if git -C $R cat-file -e ${REF}:src/routes 2>/dev/null; then
  echo "route clusters  $(dirs_ src/routes | wc -l | tr -d ' '):  $(dirs_ src/routes | tr '\n' ' ')"
  echo "mcp tools       $(git -C $R grep -h -o "name: 'oracle_[a-z_]*'" $REF -- 'src/tools/*.ts' 'src/tools/**/*.ts' 2>/dev/null | sort -u | wc -l | tr -d ' ')"
  echo "cli commands    $(dirs_ cli/src/commands | wc -l | tr -d ' '):  $(dirs_ cli/src/commands | tr '\n' ' ')"
  echo "src files       $(ls_ src | rg -c '\.ts$' ) .ts   tests $(ls_ src tests | rg -c '\.test\.tsx?$')"
fi
if git -C $R cat-file -e ${REF}:apps 2>/dev/null; then
  echo "apps            $(dirs_ apps | tr '\n' ' ')"
  echo "studio pages    $(ls_ apps/studio/src/pages | rg -o '[^/]+\.tsx$' | sed 's/\.tsx//' | tr '\n' ' ')"
  echo "shared-ui comps $(ls_ packages/shared-ui/src/components | rg -o '[^/]+\.tsx$' | rg -v test | sed 's/\.tsx//' | tr '\n' ' ')"
fi
