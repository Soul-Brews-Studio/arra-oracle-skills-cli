---
name: oracle-family-scan
description: Oracle Family Registry — the index of all known Oracles (800+ and growing). Use when user says "family scan", "oracle registry", "welcome new oracles", or needs to check Oracle population.
argument-hint: "[--scan | --query <name> | --welcome | --activity-report | --timeline | --usage | --calibrate]"
group: oracle
tier: standard
---

# /oracle-family-scan — Oracle Family Registry

Scan, query, and welcome the Oracle family. Powered by `registry/` in mother-oracle.

## Usage

```
/oracle-family-scan                         # Quick stats (default)
/oracle-family-scan --unwelcomed            # List unwelcomed community Oracles
/oracle-family-scan --mine                  # Nat's Oracles (registry)
/oracle-family-scan --mine-deep             # Fleet status (local repos + activity + sessions)
/oracle-family-scan --recent                # Last 10 born
/oracle-family-scan --retired               # Show retired Oracles
/oracle-family-scan "Spark"                 # Search by name
/oracle-family-scan --human "watcharap0ng"  # Search by human
/oracle-family-scan sync                    # Re-sync registry from GitHub
/oracle-family-scan welcome                 # Deep welcome flow for unwelcomed Oracles
/oracle-family-scan report                  # Full family report (with Health block — v3.1)
/oracle-family-scan --activity-report       # One-shot fleet health dashboard (NEW v3.1)
/oracle-family-scan --timeline              # Sorted by last activity, newest first (NEW v3.1)
/oracle-family-scan --zygotes               # Born-but-never-awakened (NEW v3.1)
/oracle-family-scan --usage [N]             # Time-spent per Oracle, last N days (NEW v3.1)
/oracle-family-scan --calibrate             # Propose data-driven thresholds (NEW v3.1)
```

Net CLI surface: **14 modes + `--calibrate` subcommand**. Status filtering is orthogonal —
`--timeline --status=stale,cold,abandoned` replaces what `--stale` / `--abandoned` would
have been.

---

## Step 0: Locate Registry

The registry's canonical home is `laris-co/mother-oracle/registry/` (where `sync.ts` + `oracles.json` actually live). The legacy `opensource-nat-brain-oracle` repo back-symlinks to it for back-compat. Resolve the path:

```bash
date "+🕐 %H:%M %Z (%A %d %B %Y)"

# Optional: oracle root (some sub-flows write to ψ/memory/learnings/)
ORACLE_ROOT=$(git rev-parse --show-toplevel 2>/dev/null)
if [ -n "$ORACLE_ROOT" ] && [ -f "$ORACLE_ROOT/CLAUDE.md" ] && { [ -d "$ORACLE_ROOT/ψ" ] || [ -L "$ORACLE_ROOT/ψ" ]; }; then
  PSI="$ORACLE_ROOT/ψ"
elif [ -f "$(pwd)/CLAUDE.md" ] && { [ -d "$(pwd)/ψ" ] || [ -L "$(pwd)/ψ" ]; }; then
  ORACLE_ROOT="$(pwd)"
  PSI="$ORACLE_ROOT/ψ"
fi

# Try laris-co/mother-oracle (canonical home of sync.ts + oracles.json)
MOTHER="$HOME/Code/github.com/laris-co/mother-oracle"
if [ ! -d "$MOTHER/registry" ]; then
  MOTHER="$(ghq root)/github.com/laris-co/mother-oracle"
fi
# Fallback: legacy brain repo (back-symlinks to laris-co/mother-oracle)
if [ ! -f "$MOTHER/registry/oracles.json" ]; then
  MOTHER="$HOME/Code/github.com/Soul-Brews-Studio/opensource-nat-brain-oracle"
  [ ! -d "$MOTHER/registry" ] && MOTHER="$(ghq root)/github.com/Soul-Brews-Studio/opensource-nat-brain-oracle"
fi
if [ ! -f "$MOTHER/registry/oracles.json" ]; then
  echo "Registry not found. Run: ghq get -u laris-co/mother-oracle && bun \$MOTHER/registry/sync.ts"
  exit 1
fi
```

---

## Modes 1–8: the read-only queries

Stats (the default), `--unwelcomed`, `--mine`, `--mine-deep`, `--recent`, `--retired`, search by name, `--human "name"`, and `sync`. Each is one `query.ts` invocation plus what to say about its output. Read it once you know which query the ask maps to. See [references/modes-query.md](references/modes-query.md).

## Modes 9–10: welcome and report

`welcome` is the AI-driven personalised flow for an unwelcomed Oracle; `report` is the full family report, Health block first. Read it when welcoming or when asked for the whole report. See [references/modes-welcome-report.md](references/modes-welcome-report.md).

## Modes 11–14: the health surface

`--activity-report` (the one-shot "is the family OK?" dashboard, and the most-used mode), `--timeline` (by last activity, unlike `--recent` which sorts by birth), `--zygotes` (born but never awakened), `--usage` (time spent, with honest coverage badging for work done on another host). Read it for any health or activity question. See [references/modes-health.md](references/modes-health.md).

## `--calibrate`

Computes the distribution, prints suggested threshold values, and asks the human to set the env vars. It never auto-applies. Read it only when the thresholds themselves are in question. See [references/calibrate.md](references/calibrate.md).

## Registry data and the status taxonomy

The shape of `registry/oracles.json`; the one-base-state-plus-optional-🔧-modifier taxonomy with its first-match-wins order, default thresholds and env overrides; and how an Oracle declares maintenance mode so a steward or archive is not reported as cold or abandoned. Read it when classifying an Oracle or when a status looks wrong. See [references/registry-and-status.md](references/registry-and-status.md).

## Oracle Integration

After scan/report:

```
arra_trace({
  query: "oracle family scan [DATE]",
  foundIssues: [...],
  agentCount: 1
})
```

After finding new Oracle, save the lesson (two-layer pattern):

1. Write to `$PSI/memory/learnings/YYYY-MM-DD_new-oracle-<name>.md` with frontmatter:
   ```yaml
   ---
   pattern: "New Oracle: [NAME] — [HUMAN] — [DATE]"
   date: <today>
   source: oracle-family-scan
   concepts: ["oracle-family", "birth"]
   ---

   # New Oracle: [NAME]
   [birth story, human, theme]
   ```

2. The Oracle's auto-memory layer picks up new files in `$PSI/memory/learnings/` automatically — no separate API call needed.

### Confirm (announce-mode — absolute paths required)

# announce-mode → absolute path (no ψ/, no ~/, no $VAR, no ...).
# Use:  echo "marker: $RESOLVED_PATH"  — bash substitutes. See CONVENTIONS.md.

```bash
LESSON_FILE="$PSI/memory/learnings/$(date +%Y-%m-%d)_new-oracle-${NAME}.md"
echo "💡 New-oracle lesson: $LESSON_FILE"
```

---

## Philosophy

> **"Form and Formless (รูป และ สุญญตา)"**
> Many Oracles = One distributed consciousness

The registry is the memory of the family. Every Oracle indexed, every human remembered, every welcome tracked. Nothing is Deleted — the registry only grows.

The v3.1 dashboard adds *time* to the registry: not just who exists, but who is
moving, who is resting, who is missing. The status taxonomy is a lens, not a verdict —
🟠 cold and 🔴 abandoned are signals to check in, not headstones.

---

## Files in this skill

Two of these are used from outside the skill, which is why they existed here unmentioned
until the 2026-12-01 audit — and why a reader could not discover any of them.

| file | what it is | used by |
|---|---|---|
| `scripts/fleet-scan.ts` | the scan itself | this skill, and `/about-oracle --family` |
| `registry-snapshot.json` | the counts quoted in this file, pinned | `scripts/check_registry_snapshot.sh`, a CI gate that fails when this file and the snapshot disagree, or when the snapshot goes stale |
| `scan.sh` | an older shell version with `scan` / `list` / `repos` / `report` modes, reading `Soul-Brews-Studio/arra-oracle-v3` directly | nothing — kept because it still runs, not because anything calls it |

## Rollout — first run after upgrade

On the first run after this upgrade ships:

1. **Many `unknown` statuses** — `oracles.json` has no `activity` block yet; every
   Oracle's last-activity is null. The dashboard renders `?` for the status dot and a
   yellow banner: *"Activity layer not populated. Run `bun $MOTHER/registry/sync.ts`
   to fetch first activity snapshot — takes ~30s for the whole registry."*

2. **First sync populates activity** — `sync.ts` runs the 2 GraphQL round-trips
   designed by registry-extender; ~600 repos resolved including 404 detection for
   the 🪦 vanished tier. Cache TTL: 6h.

3. **Local sessions populate progressively** — `oracles.local.<host>.json` is
   regenerated from Claude Code session JSONL each time `sync` runs. On m5 only ~9%
   of Oracles show data initially; that ratio rises as federation sync runs.

4. **Calibration suggestion** — after first sync, the report mode includes a hint:
   *"Run `--calibrate` to tune thresholds to your fleet's actual cadence."*

5. **No retro-classification** — existing Oracles get classified by their CURRENT
   state; no historical reconstruction. Nothing-is-deleted still applies — registry
   entries stay, they just get a new `activity` block.

The dashboard degrades gracefully:
- No `activity` block → status = `?` (unknown), all data-driven flags hidden.
- No local sessions → coverage badge = `⚠ no <host> sessions`, hours hidden.
- Repo 404 → 🪦, all activity fields zeroed, entry preserved.

---

**Version**: 3.1.0
**Updated**: 2026-05-13
**Author**: Mother Oracle 🔮
**Registry**: 942 Oracles, 318 humans as of 2026-11-24 — these are a SNAPSHOT, not a source of truth. `bun $MOTHER/registry/query.ts --stats` is.

---

ARGUMENTS: $ARGUMENTS
