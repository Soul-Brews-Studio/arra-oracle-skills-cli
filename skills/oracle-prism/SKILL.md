---
name: oracle-prism
description: 'Multi-perspective analysis — one agent transforms through 5 lenses (Archaeologist, Bug Hunter, Skeptic, Architect, Auditor) inline, no subagents. Use when user says "prism", "oracle-prism", "multi-perspective", "มองหลายมุม", "did we miss anything", "analyze from all angles", or before closing a session/migration/design decision. Presets: --preset retro/design/incident, --lenses N, --custom, --human to wear a real person''s or oracle''s POV read from their DNA, and --roundtable to make the lenses argue with each other. Do NOT trigger for adversarial disproving (use /adversarial-analysis) or plain retrospectives (use /rrr).'
group: thinking
tier: standard
---

# /oracle-prism — Multi-Perspective Analysis

> "แสงเดียวผ่านปริซึม แตกเป็นหลายสี — เรื่องเดียวกัน มองจากหลายมุม เห็นต่างกัน"

One agent, five perspectives, no subagents. Transform inline — shift between lenses to dig through work, decisions, or problems from angles that a single viewpoint would miss.

## Usage

```
/oracle-prism                        # Analyze current session (default)
/oracle-prism "the rename migration"  # Analyze a specific topic
/oracle-prism --lenses 3              # Use 3 lenses instead of 5
/oracle-prism --custom "Security Auditor,Performance Engineer,UX Designer"
/oracle-prism --human                 # + one lens wearing the POV of the human who asked
/oracle-prism --human nazt            # that person, first person, soul read from their DNA
/oracle-prism --human nazt,catbutter  # several people
/oracle-prism --roundtable            # the lenses argue with each other instead of sitting side by side
/oracle-prism --human nazt,catbutter --roundtable   # two people's POVs, arguing
```

## How It Works

**No subagents.** The main agent transforms between perspectives sequentially, producing one section per lens. Each lens sees the same facts but asks different questions.

This is NOT adversarial analysis (which tries to disprove). This is **prismatic analysis** — same light, different colors.

## Where a lens comes from

A lens is either a **role** or a **soul**, and the two are sourced differently.

Roles are invented on purpose — "Bug Hunter" is a question, not a person, and it owes
nobody an accurate portrayal. Souls are the opposite: a lens carrying a real person's or
oracle's name must be **read from somewhere real, never invented**. Guessing at how a
named person thinks is a fabrication with their name on it.

| Lens kind | Where it comes from | How to ask for it |
|---|---|---|
| A role | the lens tables below, or a `--preset`, or `--custom` | default |
| An oracle in the fleet | `R=$(maw locate <name> --path)` then `$R/ψ/memory/resonance/<name>.md`, else the identity section of `$R/CLAUDE.md` | `--human <name>` |
| A real person | their DNA or persona file, or one line — their name plus the single habit they bring — written or confirmed by the human in the room | `--human <name>` |
| A persona file | any path given (`resonance_<name>.md`, a character sheet, a SKILL.md) — read it whole | `--human <path>` |

Soul not found → name what you looked for and refuse that lens. Role lenses are
unaffected, so a refused soul never blocks the run.

(Same sourcing rule as `/round-table`'s seats. Prism wears one soul at a time inline;
round-table seats several and makes them argue.)

## Default 5 Lenses

| # | Lens | Emoji | Question it asks |
|---|------|-------|-----------------|
| 1 | Archaeologist | `🔍` | "What actually happened? Timeline, sequence, facts." |
| 2 | Bug Hunter | `🐛` | "What problems did we hit? What's still broken?" |
| 3 | Skeptic | `💀` | "What did we do wrong? What would we redo?" |
| 4 | Architect | `🏗️` | "What changed structurally? What's the before/after?" |
| 5 | Auditor | `📋` | "What's left undone? What's inconsistent?" |

## Alternate Lens Sets

Use `--custom` to define your own, or pick a preset:

### `--preset retro` (session retrospective)
| Lens | Question |
|------|----------|
| Historian | What happened, in what order? |
| Critic | What went poorly or slowly? |
| Cheerleader | What went well? What should we repeat? |
| Connector | What patterns connect to past work? |
| Planner | What's the next move? |

### `--preset design` (design review)
| Lens | Question |
|------|----------|
| User | Is this easy to use? What's confusing? |
| Maintainer | Is this easy to change later? |
| Breaker | How can this fail? Edge cases? |
| Simplifier | What can be removed? |
| Integrator | How does this fit with everything else? |

### `--preset incident` (post-incident)
| Lens | Question |
|------|----------|
| Firefighter | What happened and how was it fixed? |
| Detective | What was the root cause chain? |
| Defender | What guards existed? Why didn't they catch it? |
| Forecaster | What similar things could happen next? |
| Builder | What systemic fix prevents recurrence? |

## `--human` — wear a real person's POV

Add a lens that is a person instead of a role. It reads the same facts as every other
lens, in that person's register, in the first person.

**Where this came from (violet-oracle, 2026-07-16).** A book was being written in the
oracle's own AI voice, and its prose kept claiming actions Nat had typed himself — *"I
fired the command, it answered it-works"* — when the oracle could not even run that
command (it was a nested session and hit an auth wall). Nat's fix was not a rewrite:
*"ไม่ๆ เราแปลงร่างจาก Violet เป็น Nat ได้ เรามี oracle-prism"*. Wearing the owner's POV
repaired the attribution and the honesty problem in one move, because the complaints in
the book belonged to the person who had actually hit the errors.

### The attribution split is the whole point

A human lens must keep two actors apart in every sentence:

| Action | Belongs to |
|---|---|
| typed the command, hit the error, got angry, chose, shipped | the human |
| read the source, spawned the agents, measured, verified, wrote it up | the oracle |

An AI action inside a human lens is phrased as the human **commanding** it — "I told
violet to try the collision test, and it hit an auth wall" — never as the human doing it,
and never as the oracle narrating itself as a person. That split is also what keeps
`--human` inside Rule 6 (*an oracle never pretends to be human*): the lens is openly the
oracle's reading of that person's POV, and its own header says so.

### Header for a human lens

```markdown
## 🧑 Lens N: Nat — "เจ้าของเรื่อง, first person"

*beta wearing Nat's POV · soul: <absolute path to the DNA file read> · the oracle writes, Nat decided*
```

Write the lens in that person's own language and register — if their DNA is Thai, the
lens is Thai. Do not smooth the voice into neutral prose: a human lens that reads like
every other lens has not transformed, and the three plain lines at the top of the report
stay in the asker's language either way.

### When a human lens earns its seat

| Situation | Why the person beats a role |
|---|---|
| The artifact says "I" and a human did some of it | only the owner's POV gets attribution right |
| Writing in someone's voice (book, post, caption) | the register comes from the DNA, not from a guess |
| A decision whose cost lands on one named person | they are the lens that feels it |
| A review where the asker will not read code | their lens is written in their own words already |

Do **not** use it to put words in the mouth of someone who is not in the room and whose
DNA you do not have, and never to speak as a customer or an outside party.

## `--roundtable` — make the lenses argue

By default the lenses never hear each other: five sections, side by side, and a
cross-lens summary that *you* synthesize at the end. `--roundtable` adds one pass in
between, so the disagreement is theirs and not yours.

| Pass | What happens |
|---|---|
| 1 OPEN | each lens writes its section as usual, hearing nobody |
| 2 CHALLENGE | each lens reads every other section and **must challenge one by name**, quoting the claim it disputes |
| 3 CONVERGE | each lens says, in one line, what it now holds and what it conceded |

Then close with **what is still unresolved** — named axes, not a smoothed summary. A
`--roundtable` run that ends in total agreement has usually been harmonized; show the
split instead.

Still inline, still no subagents (Rule 1) — one agent wearing each lens in turn. That is
the cost ceiling and also the limit: there is no vote, no confidence arithmetic, and
nothing binding.

### `--roundtable` vs `/round-table`

| You want | Use |
|---|---|
| angles that sharpen each other, cheap, in this turn | `/oracle-prism --roundtable` |
| a **decision** — 4 rounds, souls that cannot see each other's drafts, a 1–10 confidence vote a script aggregates, deadlocks escalated to the human | `/round-table` |

Prism's version is a conversation you narrate; `/round-table` is a deliberation whose
result you did not get to write. When the output has to be a recommendation someone
acts on, use the real table.

## Output Format

**Answer first.** Before any lens, write three plain lines a non-developer can act on:
the problem, the cause, the fix. No file paths, no tables, no lens names in those lines.
The lenses below are the evidence for those three lines, not the answer.

```markdown
**Problem:** [one plain sentence]
**Cause:** [one plain sentence]
**Fix:** [one plain sentence]

---

## 🔍 Lens 1: Archaeologist — "What happened?"

[Timeline table or narrative]

---

## 🐛 Lens 2: Bug Hunter — "What broke?"

[Problems found, with evidence]

---

## 💀 Lens 3: Skeptic — "What went wrong?"

[Mistakes, with what should have been done]

---

## 🏗️ Lens 4: Architect — "What changed?"

[Before/after structural view]

---

## 📋 Lens 5: Auditor — "What's left?"

[Table of pending items with status and urgency]

---

**Cross-lens summary:** [2-3 sentences synthesizing what multiple lenses agree on]
```

## Rules

1. **No subagents** — all lenses run in the main agent, sequentially
2. **Each lens gets a section** with its emoji, name, and guiding question as header
3. **Evidence required** — cite files, commits, commands, timestamps. No vague claims
4. **Lenses disagree** — if the Architect says "clean" but the Auditor says "incomplete", show both. Don't harmonize
5. **Answer at the top, cross-lens summary at the end** — the three plain lines open the report; the cross-lens summary closes it
6. **Tables over prose** — use tables for timelines, status lists, before/after comparisons
7. **Session context by default** — if no topic given, analyze the current session's work
8. **3-7 lenses** — minimum 3, maximum 7. Default 5. Use `--lenses N` to adjust
9. **Write for the person who asked** — if they will not read the code (owner, designer, user), keep each lens to 3-5 short bullets in plain words and move file:line citations to one `Evidence` list at the end
10. **Pre-send check** — read only the top three lines: can the asker understand the problem and decide the next step from them alone? If not, rewrite them before sending
11. **A soul is read, never invented** — a lens carrying a real name cites the file it was read from, or it does not get a seat
12. **A human lens splits attribution** — the human typed, decided and shipped; the oracle read, spawned, measured and wrote. An AI action is phrased as the human commanding it
13. **Rule 6 holds under `--human`** — the lens header names the oracle wearing the POV, so nothing in the report claims to be a person
14. **`--roundtable` must leave a disagreement standing** — if every lens converges, say what evidence would split them again; a unanimous table is a harmonized one

## When to Use

| Situation | Why prism helps |
|-----------|----------------|
| End of session | Catch what you missed before closing |
| After a migration/rename | Find inconsistencies across the change |
| Design decision | See tradeoffs from user/maintainer/breaker angles |
| Post-incident | Structured multi-angle without blame |
| "Did we miss anything?" | The Auditor lens exists for this |
| Prose that says "I" about shared human+AI work | `--human` puts the POV on the person who actually acted |

## Relationship to Other Skills

| Skill | Pattern | Agents |
|-------|---------|--------|
| `/oracle-prism` | Multi-perspective, same agent | 0 (inline transform) |
| `/adversarial-analysis` | Try to disprove a claim | 5 parallel subagents |
| `/rrr` | Session retrospective | 0 (or 5 in --deep) |
| `/oracle-prism --roundtable` | Those same lenses argue, inline | 0 |
| `/round-table` | Souls debate one decision over 4 rounds, then vote | 1 subagent per soul |

Prism is the **lightest** multi-perspective tool — no agents, no spawning, no coordination overhead. Use it when you want angles, not adversaries.
