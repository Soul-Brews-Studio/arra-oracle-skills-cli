---
name: rrr
description: Create a session retrospective with an AI diary and reusable lessons. Supports foreground, background, and combined execution across compatible agent hosts.
argument-hint: "[--fg | --bg | --combo | --fork] [--light] [--relic]"
group: session
tier: minimal
---
# /rrr

> "Reflect to grow, document to remember."

Create a truthful session retrospective, record reusable learning, and append the
session-metrics row. Never invent timestamps or claim evidence that the active host
cannot provide.

## Mode router

Choose one execution mode:

```text
/rrr                              # default: date + git evidence only — no mining
/rrr --light                      # fastest: timeline + summary + lesson only
/rrr --combo                      # foreground draft, then background evidence enrichment
/rrr --bg                         # full retrospective in the background (only mode that mines)
/rrr --bg --relic                 # ...and ask the relic5 hub for history off this disk
/rrr --fg                         # explicit synonym for the default — same behavior
/rrr --fork                       # a forked copy of THIS session writes it in the background
```

`--fg`, `--bg`, and `--combo` are mutually exclusive. If more than one is supplied,
stop and report the valid syntax. **When none is supplied, use the default path** —
synchronous, no background agent, real timestamps from `date` (step 1) and git commit
history only. `--light` composes with the default path.

| Mode | Required behavior |
|---|---|
| *(none)* | **Default.** Synchronous. Real times from `date` plus git commit times only. Never reads the session clock, JSONL, rollout files, or session databases. No background agent, no hidden mining. A thin git timeline is filled from the live conversation, one row per request (see "Thin-timeline guard"). Identical to `--fg`. |
| `--light` | The default path with only Timeline, Summary, Lesson, and Metrics. For quick checkpoints; skips Diary, Feedback, Blockers, Self-Audit. |
| `--combo` | Foreground artifact now, then background mining that enriches the same file with fuller evidence. Mark enrichment pending until it completes. |
| `--bg` | The only mode that mines. Reads the persisted host session (session clock / JSONL / rollout, per [HOSTS.md](HOSTS.md)) and writes asynchronously. Announce the destination and return without waiting. |
| `--fork` | Fork the live session into a background, non-interactive copy that resumes this conversation, writes the full retro and reports its paths. It has the conversation, so it writes like the foreground path, and it mines: its Timeline MUST come from the session clock and session events (see "Thin-timeline guard"). Host recipe in [HOSTS.md](HOSTS.md); see step 3. |
| `--fg` | Explicit spelling of the default, kept for clarity/back-compat: current conversation context, `date`, and git evidence only. Do not run the session clock. Do not inspect persisted session transcripts, JSONL, rollout files, or session databases. Do not launch a hidden mining agent. |

### Why the default never mines

Mining even "just timestamps" still means opening a persisted transcript — cost on
every run, and a trust question on hosts where reading session storage is not free
to assume. `date` plus git commit history needs no host adapter and is always
available, so it is the default rather than the session clock.

The historical failure mode this guards against is worse than `Duration: unknown`:
pre-2026-08-20 retros filled timeline gaps with **estimated** times marked `~`,
back-filled from the known end time. They are recognisable by their impossible
regularity — `~04:11 ~04:12 ~04:13 …`, or neat five-minute steps — because real
timestamps cluster unevenly (four events inside one minute, then nothing for twenty).

The ban stands regardless of mode: never emit an estimated timestamp, with or without
a tilde. If no commit landed this session, say `unknown` — do not decorate the gap,
and do not reach for the session clock just to fill it. That reach is `--bg`'s job,
on request, not the default's.

### Thin-timeline guard (Nat, 2026-12-06: "you missed the timeline?")

Git-only evidence fails quietly when a session commits once at the end. On 2026-12-06 the
retro for a 37-minute session with ~20 user requests and one commit shipped a **two-row
timeline**, and nobody noticed until Nat did. A thin timeline is a missed timeline, not an
honest `unknown`.

After step 1, count the timeline rows git gives you. **Fewer than 3 rows, or any gap over
15 minutes**, while the conversation clearly had more work than that, means the guard fires:

- **Default, `--fg`, `--light`** — still no transcript reads. Walk the current conversation
  and write **one row per user request**, in order (merge requests in the same minute). Rows
  that a commit time covers keep their `HH:MM`; the rest stay untimed — never guessed. Close
  the section with one line: `Timeline thin: N requests, M timed by git — /rrr --bg or
  --fork gives observed times.`
- **`--bg`, `--combo`, `--fork`** — ask the host adapter for the **session clock** (when)
  and **session events** (what: each user prompt, skill, agent and push, with its minute).
  Resolve both through [HOSTS.md](HOSTS.md); Claude Code has reference scripts. Build one row
  per user request plus every commit/push row, and tag
  `Evidence Source: session-clock + session-events + git-commit-times`.
- Adapter returns `evidence: none` — fall back to the default's per-request rows above.

## Host capability contract

Before mining or delegation, read [HOSTS.md](HOSTS.md). Detect capabilities rather
than assuming Claude Code paths, Claude JSONL, a particular agent API, or a model name.

Public output should say **session mining**, not **JSONL mining**. A host adapter may
internally read JSONL, rollout files, or another supported source, but it must normalize
the result and preserve source attribution.

If background execution is unavailable:

- `--fg` is unaffected.
- `--bg` falls back to `--fg` and clearly reports that persisted mining was unavailable.
- `--combo` keeps the foreground artifact, marks session enrichment unavailable, and
  does not fabricate a completion notification.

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

Use the smallest commands that accurately describe this session:

```bash
date "+%H:%M %Z (%A %d %B %Y)"
git -C "$ORACLE_ROOT" status --short
git -C "$ORACLE_ROOT" log --oneline -10
git -C "$ORACLE_ROOT" diff --stat HEAD~5 2>/dev/null || true

# Verified commit timestamps in GMT+7. --date=format-local honors the TZ above.
git -C "$ORACLE_ROOT" log --since='18 hours ago' \
  --date=format-local:'%H:%M' --format='%ad — %s (%h)' --reverse
```

**Default and `--fg` — `date` plus git commit history first.** Build the
timeline from the verified GMT+7 commit timestamps gathered above (real `HH:MM`
rows), with the current `date` output as the closing timestamp. Never touch a session
clock, JSONL, rollout file, or session database in these two modes — that is exactly what
keeps them cheap and host-neutral. A thin result is filled from the live conversation, per
the thin-timeline guard above.

**Session clock — the mining source of `--bg`, `--combo` and `--fork` only.** Ask the host for observed
times. *How* is the adapter's business; **what** is fixed by the SessionClock contract in
[HOSTS.md](HOSTS.md):

- [ ] times **observed**, never estimated or interpolated
- [ ] attributable to this session and repository, or `evidence: none`
- [ ] gap-aware, so an idle overnight is not counted as session time
- [ ] **beats** — the minutes that actually had activity — not a start/end span
- [ ] cheap: read timestamps, not content; if it would load the conversation into
      context, return `none` instead
- [ ] degrades honestly: no source → `evidence: none`, and that is a correct answer

**`--relic` — an EXTRA evidence source, never a faster default (#519).** When a relic
hub is reachable, it holds every machine's history, so it can answer what this session did
on a box whose transcript is not on this disk. It composes with `--bg`; it does not
replace the session clock.

```text
/rrr --bg --relic          # mine the local transcript AND ask the hub
```

- The hub is **relic5**. relic3 was frozen on 2026-10-15 — do not reach for it, and do not
  write `relic3` in a retrospective's `Evidence Source` line.
- Ask by the rarest literal you have (a session id, a filename, an error), not by topic
  words; the index ranks topics and that is the wrong shape for "what did I do".
- Every number taken from the hub is still a measurement and still cites where it came
  from: `evidence: session-clock + relic5`. A hub answer never upgrades a guess.
- Hub unreachable is not a failure — it is `evidence: session-clock` alone, or `none`.
  **The default path still does not mine** (#519 asked for a fast path; the answer is that
  the default's speed comes from not mining at all, so `--relic` belongs beside `--bg`).

Resolve it the way your harness allows — Claude Code has a reference implementation
(`scripts/session-clock.py`, ~50ms on a 16MB transcript); Codex should use its own rollout
or session metadata; an unknown host returns `none`. Do not run one host's implementation
against another host's layout on the assumption that it matches.

Place rows on beats. Never interpolate a time between two beats. On `evidence: none`, fall
back to commit times, then to untimed ordered bullets.

Repository evidence (`date`, git log) is allowed and required in every mode. Persisted
**agent-session** evidence is for `--bg`, `--combo` and `--fork` only — the default and
`--fg` never request it.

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

#### The background unit is the writer itself

Every background mode delegates to **one agent that does the work and reports**. That
agent *is* the background unit. It must not hand its own long step to a detached shell
job.

- A subagent already is the background: the host runs it off the parent's turn, keeps its
  tool output out of the parent's context, and notifies the parent when it finishes. A
  second mechanism inside it buys nothing.
- A detached job started *inside* a writer outlives it. When the writer exits, that job's
  exit code and output have no reader left, so a retro that never got written reads as a
  finished one — the exact fabrication the rest of this skill exists to prevent.
- Fan-out multiplies: one `/rrr` becomes N writers times M shell jobs, with nothing
  holding the total. That is how m5 froze three times in July 2026.

So `--bg`, `--combo` and `--fork` each start **one** writer, and that writer runs its
steps inline. It may launch a detached job only when a human is meant to watch the output
live — that case belongs to the host's pane runner (`/herdr-pane-run` on this fleet),
which owns the wait and sends the real exit code back to a **named** agent that is still
alive to read it.

| want | use |
|---|---|
| parent keeps working, nobody watching | the writer, running inline |
| a human watching progress live | the host's pane runner |
| both | the pane runner, briefed by the writer |


#### Background (`--bg`)

Resolve every path and capability before delegation. Give one background writer the
current context summary, repository evidence, normalized session evidence when
available, destination paths, template requirements, and the anti-rationalization
rules. Use the active host's model routing; never require a named vendor model.

Return immediately with the resolved absolute destination. If the host cannot keep work
alive after returning, use the documented foreground fallback instead of pretending the
task remains active.

#### Fork (`--fork`)

A forked copy of the live session writes the retro while the parent keeps working. It
inherits the whole conversation, so the Diary and Feedback read like the foreground path;
it is a mining mode, so its Timeline comes from the session clock and session events.
Proven 2026-12-06 on a 249 MB transcript: 49 s, full template, parent kept working.

1. Resolve the session by identity (`rrr-bind.py`, or the host's own handle), the vault
   paths (step 2) and the segment start (session clock).
2. Write the brief to a file. It must name the three output paths, say "**build the Timeline
   from the session clock and session events, one row per user request**", and forbid git
   writes.
3. Start the fork in the background with the host's recipe — [HOSTS.md](HOSTS.md). The fork
   must be a **new** session that reads this one, never a second writer on the same session,
   and it needs the parent's login passed in explicitly. Use the active host's model routing;
   never require a named vendor model.
4. When it reports, **open the retro and count timeline rows against user requests** before
   announcing it. The parent signs off; the fork only drafts.
5. If the host cannot fork a session, say so and fall back to `--bg`.

#### Light (`--light`)

The default path with the reflective sections dropped — for a quick checkpoint mid-work
where a full retro is not worth the tokens. Write **only**:

- header metadata (with real `Start / End` and `Duration` from git commit history / `date`)
- `## Timeline`
- `## Session Summary` (2–3 sentences)
- `## Lessons Learned` (or an evidence-backed `none`)
- the metrics row

Skip Diary, What Went Well / Could Improve, Blockers, Honest Feedback, Next Steps, Related
Resources, and Self-Audit. Note `mode: light` in the evidence line so a reader knows the
reflection was intentionally omitted rather than forgotten. The silent validation gate still
applies to what *is* written.

#### Default / Foreground (no flag, or explicit `--fg`)

Write the artifact synchronously using current conversation context and repository
evidence only. Build the Timeline from the **verified GMT+7 commit timestamps** gathered
in step 1 — real `HH:MM` rows, not `unknown`. Set the header `Start / End` to the first
and last commit time (or the current `date` clock when there are no commits this
session), and `Duration` to their span. Only events with no timestamped evidence at all
fall back to ordered untimed bullets, one per user request when the guard fires. State
`Persisted session mining: disabled` in the evidence note.

#### Combined (`--combo`)

First write a complete, useful context-based retrospective synchronously. Its Timeline
may contain ordered untimed entries and must include `Session enrichment: pending`.
Then launch one background miner/writer using the host adapter. It updates the same file
atomically: merge verified timestamps/evidence, replace the pending marker with the
source and completion status, and preserve user edits made after the initial write.

Use `--combo` when you want more than times — full transcript evidence, quoted decisions,
tool-level detail. For times alone the default path is faster and cheaper. If the host
cannot mine, replace the pending marker with `session enrichment unavailable` and leave the
timeline as the session clock produced it — never fill it with estimates.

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
2. All times render in **GMT+7 (Asia/Bangkok)** — the `TZ` exported in step 1 covers
   `date` and `git --date=format-local` alike. Label rows plainly as `HH:MM` (GMT+7).
3. Prefer verified times from these sources, in order: **git commit timestamps** →
   **session clock beats** and **session events** (`--bg`/`--combo`/`--fork` only) →
   `date`'s current clock for the closing entry. Never interpolate a row time between two beats.
4. Same-day sessions show the date once and `HH:MM` in rows.
5. Multi-day sessions group rows under `### YYYY-MM-DD`.
6. Only fall back to ordered untimed bullets when NO timestamped evidence exists at all —
   not merely because session mining is off. If any commit landed this session, the
   timeline has real times.
7. Record the evidence source: session-clock, session-events, Claude adapter, Codex
   adapter, git-commit-times, context-only, or unknown.
8. **One row per user request.** If the session had N requests from the human and the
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

## Runtime scripts (#512, @mangsriso)

Six scripts under `scripts/` back the evidence-bound parts of the flow. They are
host-agnostic by construction — each takes explicit arguments and prints JSON, so the
shared flow above never has to know where a transcript lives.

| script | what it answers |
|---|---|
| `rrr-bind.py` | which persisted session am I, and is it a root or a subagent |
| `rrr-manifest.py` | the private capture manifest: add, mutate, review candidates |
| `rrr-redact.py` | strip secrets before anything leaves the machine |
| `rrr-receipt.py` | validate a receipt against what actually happened |
| `rrr-finish.py` | `--preview` the closeout; refuses rather than guesses |
| `rrr-cleanup.py` | the same, for cleanup |
| `session-clock.py` | timestamps from the transcript: when the session was active (Claude Code adapter) |
| `session-events.py` | timeline rows: each user prompt (incl. mid-turn), Skill, Agent, commit/push, with its `HH:MM` (Claude Code adapter) |

**`rrr-bind.py` is the one that changed the design.** It asks the host for the session by
*identity* rather than by reconstructing a storage path. Every other site in this repo
derived the location by hand, and most derived it wrong — #490, #516, #522 and #529, each
one silent, because a path that is wrong simply does not exist and the lookup returns
nothing rather than raising. Binding by identity cannot have that bug.

Where that identity actually lives is the host's business, not this flow's:
see [HOSTS.md](HOSTS.md).

Details: [references/manifest.md](references/manifest.md),
[references/oracle-receipts.md](references/oracle-receipts.md),
[references/finish-cleanup-preview.md](references/finish-cleanup-preview.md).
Design notes and the cross-runtime delta: `docs/rrr-cross-runtime-*.md`.

## Rules

- Default execution mode is the no-flag path — behaviorally identical to `--fg`: `date` + git evidence only, never a session clock.
- `--fg` never mines persisted session data and never launches a hidden miner.
- A timeline with far fewer rows than the human's requests is a defect: fix it before saving (2026-12-06).
- `--bg`, `--combo` and `--fork` are the only modes allowed to mine persisted session data.
- One background unit per run: the writer. A `--bg`/`--combo`/`--fork` writer runs its steps inline and never spawns a detached job of its own; output a human must watch live goes through the host's pane runner instead.
- `--combo` is the only foreground-plus-background-enrichment mode.
- Never hard-code Claude storage, JSONL schema, agent APIs, team APIs, or model names in
  the shared flow; isolate host details in [HOSTS.md](HOSTS.md).
- Never invent timestamps, session IDs, commits, files, or completed background work.
- Do not create coordinated teams or multi-agent analysis trees for `/rrr`.
- Keep vault writes outside git staging.
