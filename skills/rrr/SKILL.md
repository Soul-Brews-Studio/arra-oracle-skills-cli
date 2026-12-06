---
name: rrr
description: Create a session retrospective with an AI diary and reusable lessons. Runs in the foreground by default; `--bg` hands it to a background writer that reads the saved session.
argument-hint: "[--bg] [--relic]"
group: session
tier: minimal
---
# /rrr

> "Reflect to grow, document to remember."

Create a truthful session retrospective, record reusable learning, and append the
session-metrics row. Never invent timestamps or claim evidence that the active host
cannot provide.

## Mode router

You state intent. The host decides how (see [HOSTS.md](HOSTS.md)); no flag names a mechanism.

```text
/rrr                 # default: date + git evidence + this conversation. No mining.
/rrr --bg            # a background writer reads the saved session. The only mode that mines.
/rrr --bg --relic    # ...and also asks the relic5 hub for history that is not on this disk
```

| mode | mines the saved session | writer | returns |
|---|---|---|---|
| *(none)* | no | this turn | the paths, when written |
| `--bg` | yes | one background writer | the destination, immediately |
| `--relic` | yes, plus the hub | a modifier of `--bg`, not a mode | as `--bg` |

`--relic` without `--bg`, or two modes at once: stop and print the syntax above.

### Retired flags — an unlisted flag never reaches the default path

A flag this router does not list must never quietly fall through to the default. The human
asked for something specific, and a different mode run without notice hands back a retro
they did not ask for with no way to tell. That has already happened once: `2fef064`
(2026-08-20) deleted `--quick`, `--detail`, `--deep` and `--teammate` without a tombstone,
and every one of them has silently run the default path since.

| typed | what happens | why |
|---|---|---|
| `--fg` | silently runs the default | it only ever meant the default, so nothing changes behaviour, and other skills' text still spells it |
| `--fork` | one line naming `/rrr --bg`, then runs `--bg` | forking this session is one way a capable host starts the writer, never a separate choice |
| `--light` | one line naming `/rrr`, then runs the default | 0 uses in 3.5 months of exposure (added 2026-08-21, `035769e`). A small session gets short sections, not a different mode |
| `--combo` | one line naming `/rrr --bg`, then runs `--bg` | 1 use ever (2026-10-11), and its foreground-draft-then-enrich contract never ran once |
| `--quick` `--detail` `--deep` `--teammate` | one line naming the replacement, then **stop** — write nothing | removed 2026-08-20 with no tombstone; they are not modes and must never silently become one again |

Retiring a flag is a usage judgement, so it needs exposure as well as a count: a flag
nobody typed in 3.5 months is evidence, a flag added last week is not. `--relic`
(2026-11-30) and forking (2026-12-06) are both too new to judge that way, so neither was
cut on usage — `--relic` stays a flag because only the human knows the work spanned
machines, and forking became a host decision because only the host knows if it can.

### Why the default never mines

Mining even "just timestamps" means opening a persisted transcript: a cost on every run,
and a trust question on hosts where reading session storage is not free to assume. `date`
plus git commit history needs no host adapter and is always available.

The failure this guards against is worse than `Duration: unknown`: pre-2026-08-20 retros
filled timeline gaps with **estimated** times marked `~`, back-filled from the known end
time. They are recognisable by impossible regularity — `~04:11 ~04:12 ~04:13 …`, neat
five-minute steps — because real timestamps cluster unevenly.

The ban stands in every mode: never emit an estimated timestamp, with or without a tilde.
If no commit landed this session, say `unknown`; do not decorate the gap, and do not reach
for the session clock just to fill it. That reach is `--bg`'s job, on request.

### Thin-timeline guard (Nat, 2026-12-06: "you missed the timeline?")

Git-only evidence fails quietly when a session commits once at the end. On 2026-12-06 the
retro for a 37-minute session with ~20 user requests and one commit shipped a **two-row
timeline**, and nobody noticed until Nat did. A thin timeline is a missed timeline, not an
honest `unknown`.

After step 1, count the timeline rows git gives you. **Fewer than 3 rows, or any gap over
15 minutes**, while the conversation clearly had more work than that, means the guard fires:

- **Default** — still no transcript reads. Walk the current conversation and
  write **one row per user request**, in order (merge requests in the same minute). Rows a
  commit time covers keep their `HH:MM`; the rest stay untimed — never guessed. Close the
  section with one line: `Timeline thin: N requests, M timed by git — /rrr --bg gives
  observed times.`
- **`--bg`** — ask the host adapter for the **session clock** (when) and **session events**
  (what: each user prompt, skill, agent and push, with its minute), per
  [HOSTS.md](HOSTS.md). Build one row per user request plus every commit/push row, and tag
  `Evidence Source: session-clock + session-events + git-commit-times`.
- Adapter returns `evidence: none` — fall back to the default's per-request rows.

## Host capabilities

`--bg` needs two things from the host: a way to run a background agent, and a saved session
it can attribute to this conversation. Detect them from [HOSTS.md](HOSTS.md); never assume
Claude paths, a JSONL schema, an agent API, or a model name. Public output says **session
mining**, not JSONL mining.

If either is missing, `--bg` runs the default path and the retro's evidence line says
`Persisted session mining: unavailable — <reason>`. Never announce a background writer that
was not started, or a completion that did not happen.

## Oracle root detection

Run this before every `ψ/` write. Do not assume the current directory is the Oracle repo.

```bash
ORACLE_ROOT=$(git rev-parse --show-toplevel 2>/dev/null)

if [ -n "$ORACLE_ROOT" ] && { [ -f "$ORACLE_ROOT/CLAUDE.md" ] || [ -f "$ORACLE_ROOT/AGENTS.md" ]; } \
   && { [ -d "$ORACLE_ROOT/ψ" ] || [ -L "$ORACLE_ROOT/ψ" ]; }; then
  PSI="$ORACLE_ROOT/ψ"
elif { [ -f "$(pwd)/CLAUDE.md" ] || [ -f "$(pwd)/AGENTS.md" ]; } \
   && { [ -d "$(pwd)/ψ" ] || [ -L "$(pwd)/ψ" ]; }; then
  ORACLE_ROOT="$(pwd)"
  PSI="$ORACLE_ROOT/ψ"
else
  echo "⚠️ Not in an Oracle repo. Writing under the current repository."
  ORACLE_ROOT="${ORACLE_ROOT:-$(pwd)}"
  PSI="$ORACLE_ROOT/ψ"
fi

PSI_RESOLVED=$(readlink -f "$PSI" 2>/dev/null || printf '%s' "$PSI")
```

## Shared workflow

### 1. Gather repository evidence

All retro times and date-stamped paths use **GMT+7 (Asia/Bangkok)**. Pin it once so
every `date` call and git timestamp below renders in GMT+7 regardless of the host's
local zone:

```bash
export TZ='Asia/Bangkok'   # GMT+7 — retro timeline, header, and path stamps
```

```bash
date "+%H:%M %Z (%A %d %B %Y)"
git -C "$ORACLE_ROOT" status --short
git -C "$ORACLE_ROOT" log --oneline -10
git -C "$ORACLE_ROOT" diff --stat HEAD~5 2>/dev/null || true

# Verified commit timestamps in GMT+7. --date=format-local honors the TZ above.
git -C "$ORACLE_ROOT" log --since='18 hours ago' \
  --date=format-local:'%H:%M' --format='%ad — %s (%h)' --reverse
```

Build the Timeline from those commit timestamps (real `HH:MM` rows) with the current
`date` as the closing row. This is every mode's baseline; the default uses
nothing else, and a thin result is filled by the guard above.

**Session clock — `--bg` only.** Ask the host for observed times. *How* is the adapter's
business; **what** it must satisfy is the SessionClock contract in [HOSTS.md](HOSTS.md):
observed never estimated, attributable to this session, gap-aware, beats not spans, cheap,
and `evidence: none` when it cannot. Resolve it the way your harness allows; do not run one
host's implementation against another host's layout.

Place rows on beats. Never interpolate a time between two beats. On `evidence: none`, fall
back to commit times, then to untimed ordered bullets.

**`--relic` — an extra source for `--bg`, never a faster default (#519).** relic5 holds
every machine's history, so it can say what this session did on a box whose transcript is
not on this disk. Ask by the rarest literal you have (a session id, a filename, an error).
Every number taken from the hub still cites it: `evidence: session-clock + relic5`. An
unreachable hub is not a failure: the evidence is the session clock alone, or `none`.
relic3 was frozen 2026-10-15; never name it in an `Evidence Source` line.

### 2. Resolve artifact paths

```bash
# TZ='Asia/Bangkok' (GMT+7) was exported in step 1, so these stamps are Bangkok-local.
DATE_PATH=$(date +%Y-%m/%d)
TODAY=$(date +%Y-%m-%d)
HHMM=$(date +%H.%M)
mkdir -p "$PSI/memory/retrospectives/$DATE_PATH" "$PSI/memory/learnings"
```

Write:

- retrospective: `$PSI/memory/retrospectives/$DATE_PATH/${HHMM}_${SLUG}.md`
- lesson: `$PSI/memory/learnings/${TODAY}_${SLUG}.md`
- metrics: `$PSI/memory/learnings/session-metrics.md`

### 3. Execute the selected mode

#### Default (no flag, or `--fg`)

Write the artifact synchronously from current conversation context and repository
evidence only. Set the header `Start / End` to the first and last commit time (or the
current `date` clock when there are no commits), and `Duration` to their span. State
`Persisted session mining: disabled` in the evidence note. Do not inspect persisted session
transcripts, JSONL, rollout files or session databases, and do not launch a hidden mining
agent.

#### Background (`--bg`)

Resolve every path and capability first. Start **one** writer, chosen as
[HOSTS.md](HOSTS.md) directs: a fork of this session when the host can (it inherits the
conversation, so the Diary and Honest Feedback are written from it), otherwise a fresh
writer given the conversation summary. Either way give it the repository evidence, the
session clock and session events the adapter returned, the three destination paths,
TEMPLATE.md, and these instructions: build the Timeline from session clock and events, one
row per user request; make no git writes. Make `$PSI_RESOLVED` writable to it (a `ψ` symlink
into another oracle's vault is outside a headless session's directory unless granted). Use
the host's own model routing; never require a named vendor model. Return at once with the
resolved absolute destination.

**The writer is the background unit.** It runs its steps inline and never spawns a detached
job of its own: a job started inside a writer outlives it, so its exit code has no reader
and a retro that was never written reads as a finished one (and one `/rrr` becomes N writers
times M jobs — how m5 froze three times in July 2026). A subagent already runs off the
parent's turn. Output a human must watch live goes through the host's pane runner
(`/herdr-pane-run` on this fleet), which reports the real exit code to a named, live agent.

**Sign-off.** When the writer reports, the parent opens the retro at the destination and
counts timeline rows against user requests before announcing it. The writer drafts; the
parent signs off. A retro that is not at the destination is never reported as saved.

If a background writer cannot be started, run the default path and say so.

### 4. Retrospective content

Use [TEMPLATE.md](TEMPLATE.md) for every mode. It preserves the detailed retrospective
shape: session metadata, summary, timeline, technical details, key changes, architecture
decisions, AI Diary, wins, improvements, blockers, Honest Feedback, lessons, next steps,
related resources, and Self-Audit — the written retro ends at Self-Audit.

Before saving, silently verify the retro against TEMPLATE.md's **validation gate**. It is
an internal quality check — run it, fix what fails, and **never write the checklist into
the retrospective file**.

Small sessions may have short sections or an evidence-backed `none`; they must not drop
required reflection sections, and must still pass the silent validation gate.

### 5. Timeline rules

1. Never invent timestamps. A tilde does not license a guess — `~04:12` is a fabricated
   timestamp wearing a disclaimer. Evenly spaced rows (every 1 or 5 minutes) are the
   signature of back-filling from the end time; real ones cluster unevenly.
2. All times render in **GMT+7 (Asia/Bangkok)**; label rows plainly as `HH:MM` (GMT+7).
3. Prefer verified times in this order: **git commit timestamps** → **session clock beats**
   and **session events** (`--bg` only) → `date`'s current clock for the closing entry.
   Never interpolate a row time between two beats.
4. Same-day sessions show the date once and `HH:MM` in rows; multi-day sessions group rows
   under `### YYYY-MM-DD`.
5. Fall back to ordered untimed bullets only when NO timestamped evidence exists at all —
   not merely because mining is off. If any commit landed this session, the timeline has
   real times.
6. Record the evidence source: session-clock, session-events, git-commit-times,
   context-only, or unknown (plus `relic5` when used).
7. **One row per user request.** If the session had N requests from the human and the
   timeline has far fewer rows, the timeline is wrong. Fix it before saving.

### 6. Lesson and metrics

Write a lesson only when it transfers to another project:

```yaml
---
pattern: <generalizable lesson in one line>
date: <today>
source: rrr: <repo>
concepts: [<tags>]
---
```

Create the metrics file when absent:

```markdown
# Oracle Session Metrics

| when | session | done | stuck | win | friction | error |
|---|---|---|---|---|---|---|
```

Append exactly one row for every run. Use `unknown` when the host cannot provide a
session ID. Never skip a trivial session; record `trivial` where appropriate.

Review the last seven metrics rows. If a theme appears at least three times in either
`friction` or `error`, surface a recurring-pattern section in the retrospective. Do not
open an issue automatically.

### 7. Save and announce

Do not `git add ψ/`; it may resolve to a shared vault.

Announce absolute paths only:

```text
📝 Retrospective:  <absolute path>
💡 Lesson learned: <absolute path, or "not created — no generalizable lesson">
📊 Metrics row:    <absolute path>
```

## Runtime scripts

`scripts/` holds host-agnostic helpers that take explicit arguments and print JSON:
`rrr-bind.py` (find the persisted session by *identity*, never by rebuilding a path — see
HOSTS.md), `session-clock.py` and `session-events.py` (the Claude Code adapter's `--bg`
evidence), and `rrr-manifest.py`, `rrr-redact.py`, `rrr-receipt.py`, `rrr-finish.py`,
`rrr-cleanup.py`. Details: [manifest.md](references/manifest.md),
[oracle-receipts.md](references/oracle-receipts.md),
[finish-cleanup-preview.md](references/finish-cleanup-preview.md); design notes in
`docs/rrr-cross-runtime-*.md`.

## Rules

- No flag: `date` + git + this conversation only. `--bg` is the only mode that mines.
- Never invent timestamps, session IDs, commits, files, or completed background work.
- A timeline with far fewer rows than the human's requests is a defect: fix it before saving.
- One background unit per run: the writer, running inline.
- Never hard-code Claude storage, JSONL schema, agent APIs, or model names in the shared
  flow; host details live in [HOSTS.md](HOSTS.md).
- Do not create coordinated teams or multi-agent analysis trees for `/rrr`.
- Keep vault writes outside git staging.
