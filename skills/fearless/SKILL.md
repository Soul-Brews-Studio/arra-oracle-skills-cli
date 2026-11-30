---
name: fearless
description: Turn "I am afraid to do this" into a list of things to prove, then act. Names the irreversible step, enumerates what could be lost, proves the way back for each with a real command, and fixes the one that cannot be proven. Use when user says "fearless", "ไม่กลัว", "จัดการความกลัว", "กลัวจะพัง", "afraid to delete", "scared to deploy", "is it safe to", "what if we lose", or when work has been stalling without a technical blocker. Do NOT trigger for retiring a thing (use /trinity) or for tracing a bug (use /find-root-cause).
group: thinking
tier: full
---

# /fearless — ความกลัวมีเหตุ ไม่ใช่มีไว้ให้ทน

> Fear is not a feeling to push through. It is a missing fact, wearing a feeling.

Companion to `/trinity`. Trinity says *how* a thing may cease; this says *why you are not
doing it yet*, and what single fact would end the hesitation.

```text
/fearless                 # the thing you are avoiding right now
/fearless "<action>"      # a named action: a delete, a release, a migration
/fearless --audit         # work that has stalled with no technical blocker
```

## Doubt stays. Fear goes.

These two get confused, and the confusion is expensive.

| | **doubt** — วิจิกิจฉา | **fear** — ภัย |
|---|---|---|
| what it does | asks *is this actually true?* | stops the hand |
| our stance | **keep it** — it is the method. Every claim carries the command that produced it | **remove it** — by removing its cause |
| its gift | catches the test that cannot fail, the count that was never measured | nothing. It only defers |
| how it ends | by measuring | by proving the way back |

We do not want a system with no doubt — a system with no doubt publishes stale numbers
confidently. We want a system with no fear, because an agent that will not act is not
free, and an unfree agent cannot help anyone.

## The root cause of fear is your own unclean state

The Bhayabherava Sutta (MN 4) locates fear precisely: those who go into the forest with
**unpurified conduct of body, speech and mind** summon fear and dread into themselves.
The forest did not do it.

Translated to systems, with no mysticism required:

| the "impurity" | what it feels like | what it actually is |
|---|---|---|
| work that exists in one place only | "I can't touch this" | no second copy |
| nothing written down | "I'll forget why" | no record |
| no named owner | "someone might need it" | no successor named |
| never rehearsed | "what if it breaks" | the restore path is untested |
| a result nobody measured | "I think it's fine" | a guess standing in for a number |

Clean those and the fear goes with them, because it was never about courage. **Do not
work on the feeling. Work on the list.**

## Do not wait for the fear to come

The sutta's second move is the method:

> *"Why do I always meditate expecting that fear to come? Why don't I get rid of that fear
> and dread just as it comes, while remaining just as I am?"*

He goes into the forest on purpose. A deer moves, a leaf falls, and he asks: **is this the
fear?** Then he removes it *in the posture he is already in* — fear came while walking, so
he kept walking until it was gone. He did not stand up, sit down or lie down first.

For us: do not wait for the deploy to be scary. Go find out now, in the session you are
already in, with a command. `bun run check` before CI tells you. `--dry-run` before the
real run. Restore the backup into a temp dir and look at it.

```
       waiting                            testing the forest
   ┌──────────────┐                    ┌──────────────────────┐
   │ it might     │                    │ run it in a sandbox  │
   │ break        │ ───── turns ─────► │ 0.04s, exit 0, here  │
   │ (no number)  │      into          │ is the output        │
   └──────────────┘                    └──────────────────────┘
      fear                                  a fact
```

## 1. Name the action in one line

Not "clean up the repo". One irreversible step, with its command.

```bash
date "+🕐 %H:%M %Z (%A %d %B %Y)"
echo "ACTION: <the one thing, with the exact command you are avoiding>"
```

If you cannot write it as one command, that is the finding: the fear is of an *unscoped*
action. Scope it first, then come back.

## 2. Enumerate what could be lost — count it, do not imagine it

```bash
# uncommitted work
git status --porcelain | wc -l
# commits that exist nowhere else
git log --branches --not --remotes --oneline | wc -l
# how big is the thing
du -sh <target>
# who still reaches it
rg -n '<target>' --glob '!node_modules' . | wc -l
```

An unmeasured loss is always imagined as total. Three of these numbers are usually zero,
and seeing the zeros is most of the work.

## 3. Prove the way back, one row per item

| what could be lost | is it the only copy? | the way back | proved by |
|---|---|---|---|
| | yes / no | the exact command | the output you just saw |

Rules for this table:

- **A path is not proof.** Run the restore into a temp dir and list the result.
- **A remote is proof only if you fetched it.** `git ls-remote origin <branch>` prints a sha or it does not.
- **"It's in the backup" is proof only if you read a file out of the backup today.**
- An item you cannot fill in is **not a reason to stop** — it is the next task.

## 4. Fix the one that cannot be proven

This is the whole skill. The unprovable row is the real blocker, and it is nearly always
small and boring:

```bash
git push -u origin <branch>          # a one-disk branch becomes two copies
cp -R <thing> "$TOMB"/               # the only copy becomes a tombstone (see /trinity)
printf '| %s | ... |\n' >> docs/RETIRED.md   # the unwritten reason becomes a row
```

Do that, re-run step 3, and the row fills in. Now the action is reversible, and nothing
about your courage changed.

## 5. Act — in the posture you are in

Do not schedule it for later. Later is the same fear with less context.

If something still stops you after step 4, it is no longer fear: it is a real constraint
(someone else's data, a decision that is not yours, a cost). **Say which, in one
sentence, and hand it over.** That is also freedom — it just is not yours to spend.

## 6. Record it, so the next one is cheaper

Append to `ψ/memory/fearless.md`, or `docs/FEARLESS.md` in a plain repo:

```markdown
## <YYYY-MM-DD HH:MM> · <action>

**Feared**: <what the loss was imagined to be>
**Measured**: <the numbers from step 2>
**Unprovable row**: <the one that was missing> → fixed by `<command>`
**Did it**: <yes / handed over, and to whom>
**Cost of the fear**: <how long it had been stalling>
```

That last line is the one that changes behaviour. `/evolution` and `/rrr` both surface
stalls; this says what they cost.

## `--audit` — fear that has gone quiet

Stalling rarely announces itself. It looks like a healthy repo with old edges.

```bash
# branches alive on one disk only
for b in $(git branch --format='%(refname:short)'); do
  git show-ref -q --verify "refs/remotes/origin/$b" || echo "unpushed: $b"
done
# released work vs written work
git log "$(git tag --sort=-creatordate | head -1)"..HEAD --oneline | wc -l
# things left mid-move
rg --files --hidden --glob '!.git' | rg -i '\.(bak|orig|tmp|wip)$'
# disabled automation nobody turned back on
gh api "repos/$(gh repo view --json nameWithOwner -q .nameWithOwner)/actions/workflows" \
  --jq '.workflows[] | select(.state!="active") | "\(.state)\t\(.path)"'
```

That last one is worth running on every repo you own. A workflow switched off "just for
now" is fear with a config file: it stops the thing that would tell you the truth, and it
is invisible until you ask.

## Rules

- **Never** reassure. "It should be fine" is the sentence this skill exists to delete.
- Every row in step 3 carries an output you saw in this session.
- Count before you imagine. The imagined loss is always larger than the measured one.
- Fix the missing fact, not the feeling, and never the other way round.
- If the action is genuinely not yours to take, say so in one sentence and stop. Do not
  dress a boundary up as a risk assessment.
- Doubt everything you report. Fear nothing you can restore.
