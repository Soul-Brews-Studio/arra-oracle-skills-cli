---
name: go
description: Manage Oracle skills — list, install, remove, find, switch profiles, update. Use when user says "go", "install skill", "remove skill", "find skill", "switch profile", "go list", "go update", "go install", "go find". Single entry point for all skill management.
argument-hint: "[list] | <standard|full|lab|cleanup|update> | install|remove|find <skill...>"
disable-model-invocation: true
group: toolkit
tier: minimal
---

# /go

> Switch gear. Single source of truth.

## Usage

```
/go                     # all skills — profile tier + installed status
/go list                # same as /go (no args)
/go minimal             # newcomer essentials (7 skills, default)
/go standard            # daily driver (13 skills)
/go full                # all stable (excludes lab-only experiments)
/go lab                 # everything including experimental
/go cleanup             # remove ALL skills → fetch latest → fresh install
/go update              # check for new version + upgrade in-place
/go install team-agents # cherry-pick install specific skills
/go remove watch        # uninstall specific skills
/go find feel           # search all available skills by name
```

> ⚠ NEW (#285): `/go <profile>` now ALIGNS your installed skills to the target profile.
> arra-managed skills NOT in the target profile will be **removed**.
> External / non-arra skills are never touched.
> A pre-removal diff is shown before any deletion occurs.

---

## CLI Detection

Before running any command, detect the CLI path. It may not be in `$PATH` on all machines.

Two variables, because reading and writing have different safety requirements.

```bash
# $ARRA — READ-ONLY commands (profiles, list, --version). The local binary is fine
# here: it is fast, and a slightly stale profile listing is harmless.
if command -v arra-oracle-skills &>/dev/null; then
  ARRA="arra-oracle-skills"
elif [ -x "$HOME/.bun/bin/arra-oracle-skills" ]; then
  ARRA="$HOME/.bun/bin/arra-oracle-skills"
else
  ARRA="$HOME/.bun/bin/bunx --bun github:Soul-Brews-Studio/arra-oracle-skills-cli#alpha"
fi

# $ARRA_INSTALL — anything that WRITES skills to disk. Always from GitHub.
ARRA_INSTALL="$HOME/.bun/bin/bunx --bun github:Soul-Brews-Studio/arra-oracle-skills-cli#alpha"
```

**Why they differ.** The installed binary carries its own frozen copy of every skill — the
set as of the day you installed it. Installing through it therefore writes *those* skills
over whatever you have now. Once the binary is older than your skills (normal after a few
weeks) every "install" is really a downgrade; a `26.5.15` binary was seen overwriting
`26.7.25` skills. Reading through it costs you nothing, so keep the fast path for reads and
take the network hit only when writing.

Use `$ARRA` for reads and `$ARRA_INSTALL` for installs/updates below.

---

## Execution

Parse the user's `/go` arguments and run the matching `$ARRA` command.

### `/go` or `/go list`

Writes a script to `/tmp/go-list.sh` and runs it; profile membership is discovered from the CLI, so no skill name is hardcoded. Read it when listing. See [references/list.md](references/list.md).

### `/go <profile>` — switch profile

```bash
$ARRA_INSTALL install -g --profile <name> -y
```

Profiles: `minimal`, `standard`, `full`, `lab`

- `/go minimal` → `$ARRA_INSTALL install -g --profile minimal -y`
- `/go standard` → `$ARRA_INSTALL install -g --profile standard -y`
- `/go full` → `$ARRA_INSTALL install -g --profile full -y`
- `/go lab` → `$ARRA_INSTALL install -g --profile lab -y`

> Note: passing `--profile` explicitly triggers alignment — arra-managed skills NOT in the target
> are removed automatically. External skills are never touched.

### `/go cleanup` and `/go update`

`cleanup` is the safe fresh install; `update` pulls the newest skills from GitHub. Both end with the MCP-server drift check (#426), which is the part that catches a half-updated machine. Read it when reinstalling or updating. See [references/cleanup-and-update.md](references/cleanup-and-update.md).

### `/go install <skill...>` — cherry-pick specific skills

```bash
$ARRA_INSTALL install -g -s <skill...> -y
```

- `/go install team-agents` → `$ARRA_INSTALL install -g -s team-agents -y`
- `/go install dig hey xray` → `$ARRA_INSTALL install -g -s dig hey xray -y`

Works for ANY skill — standard, lab, or even zombie. Does not change your profile; just adds the named skills on top of whatever you have.

### `/go remove <skill...>` — uninstall specific skills

```bash
$ARRA uninstall -g -s <skill...> -y
```

- `/go remove watch` → `$ARRA uninstall -g -s watch -y`

### `/go find <query>` — search available skills

```bash
$ARRA profiles lab 2>/dev/null
```

Show all skills from the lab profile (the superset) and highlight any matching the query. If the user says `/go find feel`, search the profile output for "feel" and show where it lives (which tier, installed or not).

- `/go find feel` → show feel is in lab tier, not installed, description
- `/go find team` → show team-agents in standard tier, installed

---

## Available Profiles

| Profile | Count | Description |
|---------|-------|-------------|
| **minimal** | 7 | Newcomer essentials — lite lifecycle, trace, update (token-optimized) |
| **standard** | 13 | Daily driver — essential Oracle skills |
| **full** | ~30 | All stable skills (excludes lab-only + minimal-only lite variants) |
| **lab** | ~48 | Everything including experimental (excludes minimal-only lite variants) |

---

## Rules

1. **Always `-g`** — global (user-level) skills
2. **Always `-y`** — skip confirmation
3. **Restart required** — agent loads skills at session start
4. **`go` is always preserved** — it's in every profile
5. **Show result** — after running the command, tell the user what changed and remind them to restart

---

ARGUMENTS: $ARGUMENTS
