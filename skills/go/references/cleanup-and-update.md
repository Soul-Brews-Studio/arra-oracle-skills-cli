# `/go cleanup` and `/go update` — reinstall, pull, and the MCP-server drift check

> Loaded on demand by `go`. `cleanup` is the safe fresh install; `update` pulls the newest skills from GitHub. Both end with the MCP-server drift check (#426), which is the part that catches a half-updated machine. Read it when reinstalling or updating.

### `/go cleanup` — fresh install (safe)

Crosscheck installed skills, remove stale arra-managed ones, fetch latest, reinstall. External skills are never touched.

**Step 1: Crosscheck** — list all installed skills, classify by `installer:` field in SKILL.md:

```bash
SKILLS_DIR="$HOME/.claude/skills"
LATEST=$(curl -s https://api.github.com/repos/Soul-Brews-Studio/arra-oracle-skills-cli/tags | grep -m1 '"name"' | cut -d'"' -f4)

echo "📋 Crosscheck (latest: $LATEST):"
ARRA_COUNT=0; EXT_COUNT=0; STALE_COUNT=0; CONFLICT_COUNT=0
for dir in "$SKILLS_DIR"/*/; do
  [ -d "$dir" ] || continue
  name=$(basename "$dir")
  version=$(grep -o 'v[0-9][0-9.]*' "$dir/SKILL.md" 2>/dev/null | head -1)
  installer=$(grep 'installer:' "$dir/SKILL.md" 2>/dev/null | head -1)

  if echo "$installer" | grep -q "arra-oracle"; then
    # Arra-managed skill — check version
    if [ "$version" = "$LATEST" ]; then
      echo "  ✓ arra: $name ($version)"
      ARRA_COUNT=$((ARRA_COUNT + 1))
    else
      echo "  ⚠️ stale: $name ($version → $LATEST)"
      STALE_COUNT=$((STALE_COUNT + 1))
    fi
  else
    echo "  ○ external: $name — will keep"
    EXT_COUNT=$((EXT_COUNT + 1))
  fi
done
echo ""
echo "  Summary: $ARRA_COUNT ok, $STALE_COUNT stale, $EXT_COUNT external"
```

**Step 2: Combined table** — crosscheck + usage in ONE table. Mine session JSONL files, then display everything together:

```bash
# Mine usage data from all sessions
TOTAL=0
for jsonl in "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/projects/*/*.jsonl; do
  [ -f "$jsonl" ] || continue
  TOTAL=$((TOTAL + 1))
done
```

Build the combined table. For each of the 29 arra skills, show: profile tier, installed status, version, status, and usage count from session mining.

```
📋 Skills Overview (29 arra + N external) — $TOTAL sessions mined:

  #  Skill                    Profile    Installed  Version   Status       Usage
  ── ──────────────────────── ────────── ────────── ───────── ──────────── ─────
  1  about-oracle             standard   ✓          v3.7.2    ✓ ok         2
  2  awaken                   standard   ✓          v3.7.2    ✓ ok         7
  4  contacts                 lab        ✓          v3.7.2    ✓ ok         5
  5  create-shortcut          lab        ✗          —         —            3
  6  dig                      standard   ✓          v3.7.2    ✓ ok         6
  7  dream                    lab        ✗          —         —            5
  8  feel                     lab        ✗          —         —            4
  9  forward                  standard   ✓          v3.7.2    ✓ ok         4
  10 go                       standard   ✓          v3.7.2    ✓ ok         3
  11 inbox                    lab        ✓          v3.7.2    ✓ ok         4
  12 incubate                 full       ✓          v3.7.2    ✓ ok         6
  13 learn                    standard   ✓          v3.7.2    ✓ ok         7
  14 oracle-family-scan       standard   ✓          v3.7.2    ✓ ok         4
  15 oracle-soul-sync-update  standard   ✓          v3.7.2    ✓ ok         3
  16 philosophy               full       ✗          —         —            4
  17 project                  full       ✗          —         —            6
  18 recap                    standard   ✓          v3.7.2    ✓ ok         7
  19 resonance                full       ✗          —         —            6
  20 rrr                      standard   ✓          v3.7.2    ✓ ok         7
  21 schedule                 lab        ✗          —         —            3
  22 standup                  standard   ✓          v3.7.2    ✓ ok         3
  23 talk-to                  standard   ✓          v3.7.2    ✓ ok         6
  24 team-agents              lab        ✗          —         —            1
  25 trace                    standard   ✓          v3.7.2    ✓ ok         5
  26 vault                    lab        ✗          —         —            5
  27 where-we-are             full       ✗          —         —            4
  28 who-are-you              full       ✓          v1.0.22   ⚠️ stale     6
  29 xray                     standard   ✓          v3.7.2    ✓ ok         4

  External (will keep):
  ○ drink, mawjs, mawjs-local, ultrathink

  💡 Skills with 0 usage might not need to be in your profile.
```

**How to get usage counts**: for each skill, count sessions containing `/$skill`:

```bash
for skill in about-oracle awaken contacts create-shortcut \
  dig dream feel forward go inbox incubate learn oracle-family-scan \
  oracle-soul-sync-update philosophy project recap resonance rrr \
  schedule standup talk-to team-agents trace vault where-we-are who-are-you xray; do
  count=$(grep -rl "/$skill" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/projects/*/*.jsonl 2>/dev/null | wc -l)
  echo "$count $skill"
done | sort -rn
```

Status legend:
- `✓ ok` — arra-managed, current version
- `⚠️ stale` — arra-managed but outdated (needs update)
- `—` — not installed (available in higher profile)

**Step 3: Confirm** — now with full context:

```
Proceed with cleanup?
  - Conflicts will be replaced (backed up to .bak)
  - External skills kept untouched
  - Which profile? [standard / full / lab]
```

**Step 4: Clean + reinstall** (only after user confirms):

```bash
# Uninstall arra-managed via CLI
$ARRA uninstall -g -y

# For each conflict skill: rename to .bak (Nothing is Deleted)
for name in [conflicting skills]; do
  mv "$SKILLS_DIR/$name" "$SKILLS_DIR/${name}.bak.$(date +%s)"
done

# Fresh install at latest
LATEST=$(curl -s https://api.github.com/repos/Soul-Brews-Studio/arra-oracle-skills-cli/tags | grep -m1 '"name"' | cut -d'"' -f4)
~/.bun/bin/bunx --bun arra-oracle-skills@github:Soul-Brews-Studio/arra-oracle-skills-cli#$LATEST install -g -y
```

**Output:**
```
🧹 Cleanup complete!
  Kept: [N] external skills
  Replaced: [N] conflicts (backed up to .bak)
  Installed: [N] fresh at $LATEST
  Restart required.
```

**When to use:**
- Stale skills from old versions mixed with new
- `[hidden]` flags persisting after unhide
- Version mismatch (some v3.6.1, some v3.7.0)
- Want a clean slate without losing personal skills

### `/go update` — pull the newest skills from GitHub

**Never update through the installed `$ARRA` binary.** It ships its own copy of the skills,
frozen at whatever version you installed it — so `$ARRA install` re-writes those frozen
skills over your current ones. When the binary is older than your skills (the normal case
after a few weeks), "update" quietly becomes a **downgrade**. Observed live: a
`26.5.15` binary overwriting `26.7.25` skills.

Always fetch from GitHub instead, so the newest skills come from the branch rather than
from whatever is cached on disk:

```bash
CURRENT=$($ARRA --version 2>/dev/null || echo "unknown")
LATEST=$(curl -s https://api.github.com/repos/Soul-Brews-Studio/arra-oracle-skills-cli/tags | grep -m1 '"name"' | cut -d'"' -f4)
echo "  CLI binary:   $CURRENT"
echo "  Latest tag:   $LATEST"

# The update itself — always from GitHub, never from $ARRA
$ARRA_INSTALL install -g -y
```

`#alpha` is the branch every cut lands on first; it is also the repo's default branch, so
this is the same code the plugin marketplace serves. Pin a tag (`#$LATEST`) instead when
you deliberately want a specific release.

**Already on the plugin?** If `claude plugin list` shows `oracle-skills@oracle-skills`, that
install updates itself — run `/plugin update oracle-skills@oracle-skills` and stop here.
Running both leaves two copies of every skill and it stops being obvious which one loads.

**Refreshing a specific set** — `-s` takes a LIST of names, so each name must arrive as its
own argument. In zsh (the default shell here) `$VAR` does **not** word-split, so a variable
holding names collapses into one bogus argument and the CLI silently installs only the
default profile:

```bash
NAMES="dig learn talk-to"
… install -g -y -s $NAMES      # zsh: ONE argument → wrong, installs default profile only
… install -g -y -s ${=NAMES}   # zsh: three arguments → correct
… install -g -y -s dig learn talk-to   # always correct, in any shell
```

Also note `-s` is **additive on top of the default profile** — it adds the named skills, it
does not restrict the install to them.

### MCP-server drift (#426)

Skills are only half of what goes stale. The `arra-oracle` MCP server is wired
separately in `~/.claude.json`, so it drifts on its own — a real case had it
pinned **161 commits / 30 days** behind while `/go update` still reported
everything synced, because the skills matched. Check both, or "synced" is a
half-truth.

```bash
python3 - <<'PY'
import json, os, re, subprocess
cfg = (json.load(open(os.path.expanduser('~/.claude.json'))).get('mcpServers') or {}).get('arra-oracle')
if not cfg:
    print('  arra-oracle MCP: not configured — nothing to check'); raise SystemExit

args = ' '.join(cfg.get('args') or [])

# 1. Local checkout — drift is commits behind upstream.
repo = next((a for a in (cfg.get('args') or []) if a.startswith('/')), None)
if repo:
    while repo != '/' and not os.path.isdir(os.path.join(repo, '.git')):
        repo = os.path.dirname(repo)
    if repo != '/':
        subprocess.run(['git', '-C', repo, 'fetch', '--quiet', 'origin'], check=False)
        behind = subprocess.run(['git', '-C', repo, 'rev-list', '--count', 'HEAD..@{u}'],
                                capture_output=True, text=True).stdout.strip() or '?'
        print(f'  arra-oracle MCP: local checkout {repo}')
        print(f'    {"up to date" if behind == "0" else behind + " commits behind upstream — git -C " + repo + " pull"}')
        raise SystemExit

# 2. Git-pinned bunx — drift is the pinned ref vs upstream HEAD.
m = re.search(r'github:([\w.-]+/[\w.-]+)#([\w.-]+)', args)
if m:
    slug, ref = m.groups()
    head = subprocess.run(['git', 'ls-remote', f'https://github.com/{slug}', 'HEAD'],
                          capture_output=True, text=True).stdout.split()
    print(f'  arra-oracle MCP: pinned {slug}#{ref}')
    print(f'    upstream HEAD {head[0][:12] if head else "unknown"} — repin if this is stale')
    raise SystemExit

# 3. Unpinned bunx — resolves from bun's cache, so version is whatever was cached.
print('  arra-oracle MCP: unpinned bunx — resolves from cache, version unknowable')
print('    pin a tag, or clear with: bun pm cache rm')
PY
```

Report drift alongside the skills version; never auto-edit `~/.claude.json` —
that file holds credentials for every MCP server the user has, and a wrong write
costs more than a stale server. Print the fix and let them run it.

- `/go update` → fetch latest from GitHub and reinstall in place
- Does NOT change your profile — pass `-p <name>` only if you also want to switch tiers
- Safe to run anytime — idempotent

