# RRR Host Capability Guide

Use this guide only for `/rrr --bg` or `/rrr --combo`. `/rrr --fg` deliberately does
not inspect persisted session data.

## Capability detection

Detect behavior from available host tools and readable sources; do not infer it only
from which installation directory contains the skill.

Record these capabilities:

```text
HostCapabilities {
  host: claude | codex | other
  background_agents: supported | unavailable
  persisted_session: supported | unavailable
  session_source?: absolute path or host-native handle
}
```

Do not expose raw conversation contents, credentials, secrets, or unrelated sessions in
the retrospective.

## Normalized evidence

Every adapter returns the same conceptual record:

```text
SessionEvidence {
  session_id?: string
  started_at?: timestamp
  ended_at?: timestamp
  events: [{ timestamp?: timestamp, role, summary }]
  source: claude | codex | context-only | unknown
}
```

Only retain events attributable to the current repository/session. Summaries should be
short and must not reproduce secrets. Preserve timestamps exactly, converting only for
display in the configured timezone.

## Session clock — the contract every host must satisfy

`/rrr` needs times, not a transcript. Any host that can attribute *when* things happened
should return a **SessionClock**; how it does so is that adapter's business.

```text
SessionClock {
  evidence: <adapter name> | none      # 'none' is a valid, honest answer
  segments: [{ start, end, minutes, beats: [HH:MM, ...] }]
}
```

Checklist an adapter must meet — satisfy these however the host allows:

- [ ] **Times are observed, never derived.** No estimating, no interpolating between known
      points, no tilde-hedged guesses.
- [ ] **Attributable.** Only this session, in this repository. If attribution is ambiguous,
      return `none` rather than the wrong conversation.
- [ ] **Gap-aware.** Split on idle gaps (60 min is a sane default) so an overnight pause is
      not reported as a nineteen-hour session.
- [ ] **Beats, not spans.** Report the minutes that actually had activity, so the retro can
      place rows on real events instead of spreading them evenly.
- [ ] **Cheap.** Read timestamps, not content. If obtaining times means loading the whole
      conversation into context, the adapter is too expensive — return `none` instead.
- [ ] **Degrades honestly.** No source → `evidence: none`, exit success. `/rrr` then falls
      back to git commit times, then to untimed ordered bullets.

`none` is not a failure. A retro that says `Duration: unknown` is correct; one that invents
`~04:12` is not.

## Claude Code adapter

When Claude Code's project-session JSONL is present and attributable to the current
repository, parse it as an internal adapter detail. Verify each record before reading
fields; malformed lines are skipped and reported. Do not copy the Claude path or schema
into the shared `/rrr` workflow.

Use Claude's available background-agent or team facility without requiring a fixed model
tier. If the facility is unavailable, follow the shared fallback contract.

**Session clock reference implementation.** `scripts/session-clock.py` satisfies the
contract above for this host: it substring-scans the project-session JSONL for timestamp
fields only — bodies are never parsed — so a 16MB transcript costs ~50ms and a few hundred
bytes. It is *an* implementation, not the mechanism: the Claude paths and `.jsonl` schema
live inside it precisely so they stay out of the shared flow.

Other hosts may reuse it by passing `--file <transcript>` if their artifact is
newline-delimited with ISO `"timestamp":"..."` fields — otherwise write your own; the
contract is what matters.

**Session events reference implementation.** `scripts/session-events.py` answers *what*
happened at each minute, for the thin-timeline guard in `--bg`, `--combo` and `--fork`. It
prints one `MM-DD HH:MM KIND text` row per user prompt (including messages queued mid-turn),
Skill, Agent and commit/push call; system reminders and notifications are skipped, prompts
are cut to 90 characters, tool calls show only their description. Missing file →
`evidence: none`, exit 0. Half a second on a 249 MB transcript.

```bash
T="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/<cwd-key>/<session-id>.jsonl"
python3 -I scripts/session-clock.py  --file "$T" --beats 80
python3 -I scripts/session-events.py --file "$T" --since <segment start HH:MM>
```

**Fork recipe (`--fork`).** Resolve the session id from the process
(`~/.claude/sessions/<pid>.json`), not from the newest transcript in the folder — that file
may belong to another session in the same checkout. Then:

```bash
CLAUDE_CODE_OAUTH_TOKEN="<the parent's login token>" \
claude -p --resume <session-id> --fork-session --model <tier the host routes to> \
  --strict-mcp-config --permission-mode acceptEdits \
  --allowedTools "Read,Write,Edit,Bash(git:*),Bash(date:*),Bash(python3:*)" < brief.txt
```

- `--fork-session` is mandatory: without it two writers append to one session.
- Pass the login explicitly. A nested `claude -p` started outside the interactive session
  exits in about one second with "Not logged in" otherwise. Read the token from a secret
  store; never print it or write it into the brief.
- `--strict-mcp-config` skips MCP servers that would stall startup.

## Codex adapter

Prefer a host-provided session handle or native session context. If Codex exposes a
persisted rollout/session artifact, use it only after confirming that it belongs to the
current session and repository.

For the session clock: derive times from whatever Codex actually exposes — rollout file
mtimes, a session API, native turn metadata. Do not invoke the Claude reference script
against a Codex layout on the assumption that it matches. If no attributable time source
exists, return `evidence: none`; that is the correct answer, not a shortfall. Treat its location and schema as version-dependent; do
not assume Claude's directory layout or message schema.

Use Codex native role routing for delegated work when available. Do not imitate Claude
tool syntax in Codex instructions. If asynchronous work cannot survive the parent turn,
report background execution as unavailable and use the documented fallback.

## Unknown hosts

Use current context and repository evidence. Set the evidence source to `context-only`
or `unknown`, session ID to `unknown`, and disclose that persisted-session enrichment was
unavailable. Never search arbitrary home-directory logs hoping to find a transcript.

Session clock: `evidence: none`. Git commit times remain available in every mode and are
often enough on their own.

## Failure behavior

- Missing or unreadable session source: continue without it and disclose the limitation.
- Ambiguous repository/session attribution: reject the source rather than mining the
  wrong conversation.
- Malformed event: skip it, count it, and do not invent replacement data.
- Background launch failure: do the documented foreground fallback.
- Partial `--combo` enrichment: preserve the foreground artifact and change its marker
  from `pending` to `unavailable` or `partial`, including the reason.

All fallbacks are explicit. A missing capability must never look like successful mining
or a still-running background job.

## Binding — `scripts/rrr-bind.py` (#512, @mangsriso)

The reference implementation of "find my persisted session", for the Claude Code and
Codex adapters. It resolves by **session id**, never by rebuilding an encoded directory
name:

```python
claude_root = Path(env.get("CLAUDE_CONFIG_DIR", home / ".claude"))
yield from (claude_root / "projects").glob(f"**/{session_id}.jsonl")

codex_root = Path(env.get("CODEX_HOME", home / ".codex"))
yield from (codex_root / "sessions").glob(f"**/*{session_id}.jsonl")
```

Two properties worth keeping in any other adapter:

- **It honours the config-dir override.** `~/.claude` is only the default; Claude Code
  reads `CLAUDE_CONFIG_DIR`, and Codex reads `CODEX_HOME`. A hardcoded home is #506.
- **It never spells the directory name.** The encoded project-dir name has been written
  by hand in this repo at least eleven times and was wrong in most of them (#490, #516,
  #522, #529). Globbing for the id removes the chance to be wrong. If your harness has
  no id to glob for, say `evidence: none` — do not guess a path.

It reports `session_kind` (root vs subagent), `resumed`, `compacted` and `truncated`
alongside the timestamps, so a retrospective can say which parts of the record it is
missing instead of quietly summarising a truncated transcript.
