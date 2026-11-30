# Where each agent actually reads its skills

Measured 2026-11-30 against `skills@1.6.x`, Codex CLI 0.172.0, and each agent's own
documentation. Re-measure before changing any row; `__tests__/agent-paths.test.ts`
pins the result so a silent edit fails CI.

## Why this file exists

The question behind it was whether `npx skills add` can replace our installer
outright. Answering it needed a number, not an opinion: *for how many of our 21
agents does `npx skills` write to the same directory we do?*

The answer is **12 of 21 agree, 7 differ, and 2 are agents `npx skills` has never
heard of.** So the installer is not a lane we can delete today — but the exercise
also found two destinations of our own that were wrong, which matters more.

## What the measurement was

```bash
# every directory `npx skills` creates, in a throwaway HOME
SB=$(mktemp -d); HOME=$SB npx -y skills@latest add <repo> -s recap -g --agent '*' -y
find "$SB" -maxdepth 6 -name recap
# 55 paths: 54 agent directories plus the real store at ~/.agents/skills

# its own registry, for the paths no agent on this machine would reveal
npm pack skills@latest && tar xzf skills-*.tgz
grep -A12 '	codex: {' package/dist/_chunks/remove.mjs
```

`npx skills` carries **78 agents**. We carry 21. Breadth is genuinely theirs.

## The comparison

| our agent | our global dir | `npx skills` | verdict |
|---|---|---|---|
| opencode | `~/.config/opencode/skills` | same | agree |
| claude-code | `$CLAUDE_CONFIG_DIR/skills` | same | agree |
| cursor | `~/.cursor/skills` | same | agree |
| roo | `~/.roo/skills` | same | agree |
| goose | `~/.config/goose/skills` | same | agree |
| gemini | `~/.gemini/skills` | same | agree |
| copilot | `~/.copilot/skills` | same | agree |
| droid | `~/.factory/skills` | same | agree |
| windsurf | `~/.codeium/windsurf/skills` | same | agree |
| continue | `~/.continue/skills` | same | agree |
| grok | `$GROK_HOME/skills` | same | agree |
| openclaw | `~/.openclaw/skills` | same (via a fallback chain) | agree |
| **zed** | ~~`~/.zed/skills`~~ → `~/.agents/skills` | `~/.agents/skills` | **we were wrong — fixed** |
| **kilo** | ~~`~/.kilocode/skills`~~ → `~/.kilo/skills` | `~/.kilo/skills` | **we were wrong — fixed** |
| codex | `~/.codex/skills` | `~/.agents/skills` | both work; ours is canonical |
| cline | `~/.cline/skills` | `~/.agents/skills` | ours matches Cline's docs |
| hermes | `~/.hermes/profiles/<p>/skills/oracle` | `~/.hermes/skills` | ours matches a real install |
| antigravity | `~/.gemini/antigravity/skills` | `~/.gemini/config/skills` | unresolved |
| amp | `~/.agents/skills` | `~/.config/agents/skills` | unresolved |
| aider | `~/.aider/skills` | — | absent from npx |
| thclaws | `~/.config/thclaws/skills` | — | absent from npx |

### The two bugs it found

**Zed.** [Zed's docs](https://zed.dev/docs/ai/skills) state that skills load from
exactly two places — global `~/.agents/skills/` and the worktree's
`.agents/skills/` — and that a symlink is the only workaround for anywhere else.
There is no `~/.zed/skills`. Every `install -g -a zed` we ever ran created a
directory Zed does not open.

**Kilo.** [Kilo's docs](https://kilo.ai/docs/customize/skills) give
`~/.kilo/skills/<name>/SKILL.md` as the global path and add that the user-level
`~/.agents/skills` is also discovered. `~/.kilocode` is the settings dir and the
*project* prefix. The only source for a global `~/.kilocode/skills` was a
third-party gist.

Both are the failure shape from #506: the installer reports success, the files
exist, and the agent never reads them. Nothing errors, so nothing tells you.

### Where we are right, and why it is written down

**Codex** reads **both**. Its binary carries the labels `codex-home-skills` and
`user-agent-skills` side by side, and its own guidance says to "create
discoverable skills in `$CODEX_HOME/skills`, or `~/.codex/skills` when
`CODEX_HOME` is unset":

```bash
strings "$(dirname "$(readlink -f "$(command -v codex)")")"/../node_modules/@openai/\
codex-darwin-arm64/vendor/*/bin/codex | grep -E 'codex-home-skills|\.agents/skills'
```

`npx skills` picks only `.agents/skills`, which works, but is not where Codex
tells you to put a skill. Ours is the documented one.

**Cline** documents `.cline/skills/` and `~/.cline/skills/`, global winning on a
name clash. `npx skills` maps it to `.agents/skills`; that mapping is third-party,
not Cline's.

**Hermes** groups skills under category directories on a real install
(`skills/apple/apple-notes`, 15 of them) and keys them off the active profile, so
the flat `~/.hermes/skills` misses twice over. See the comment in `agents.ts` and
`__tests__/hermes-agent.test.ts`.

### Still unresolved — say so rather than guess

- **amp** — we write `~/.agents/skills`; npx writes `~/.config/agents/skills`.
  Amp is not installed on any machine checked here, so neither path has been seen
  read. Our reasoning: npx's own amp entry uses `.agents/skills` for project
  scope, so the global analogue of that is `~/.agents/skills`. That is an
  argument, not a measurement.
- **antigravity** — npx points at `~/.gemini/config/skills` and marks its own
  entry `globalReadsCanonical: false`, i.e. it does not claim the canonical store
  is read. Ours is `~/.gemini/antigravity/skills`. Not measured either.

Both rows stay as they are until someone can run the agent and look.

## What this says about retiring the installer

Deleting our installer in favour of `npx skills` would, today, move or lose:

- **9 of 21 agents** — 7 to a different directory, 2 to nowhere at all.
- **Codex**, one of only two agents we install to by default, to a path its own
  documentation does not name.
- **thclaws and aider** entirely.

`npx skills` is the better front door — it is the path CI exercises on every push,
it reaches 78 agents, and it owns the shared store and the lockfile. That is why
the README leads with it. But "better front door" is not "only door", and the
measurement is what says so. Re-run it when `skills` releases; the gap is the
thing to watch, not the breadth.
