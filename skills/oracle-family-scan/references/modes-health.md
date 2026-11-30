# Modes 11–14 — the health surface

> Loaded on demand by `oracle-family-scan`. `--activity-report` (the one-shot "is the family OK?" dashboard, and the most-used mode), `--timeline` (by last activity, unlike `--recent` which sorts by birth), `--zygotes` (born but never awakened), `--usage` (time spent, with honest coverage badging for work done on another host). Read it for any health or activity question.

## Mode 11: --activity-report

The one-shot health dashboard. Aggregates timeline + zygote + usage data into a single
"is the family OK?" view. This is the most-used mode for the new surface.

```bash
bun $MOTHER/registry/query.ts --activity-report
```

Supports `--days=N` (default 7) for the usage window, and `--owner=mine|community|all`
(default `mine`).

Sample output:

```
Oracle Fleet Health — 2026-05-13 — host: m5
────────────────────────────────────────────────────────
🟢 active        18    🟡 stale       4    🟠 cold        2
🔴 abandoned      1    ⚪ zygotes     1    🔧 maintenance 3
🪦 vanished       4                                 Total: 33

⚠ Needs attention (3):
  🔴 retro-mind   — 104d silent, owner=mine, not declared maintenance
  ⚪ test-yeast   — born 36d ago, never awakened (no resonance/)
  🟠 phaith       — 47d silent, last commit was a WIP

🔧 Declared maintenance (3 — verify still tended):
  budwiser-oracle  (last commit 6d ago — healthy)
  mother-oracle    (last commit 18d ago — healthy)
  registry-oracle  (last commit 41d ago — within bounds)

🪦 Vanished from GitHub (4 — collapsed; expand with --show-vanished):
  echo-test, fox-oracle, quiet-bell, theta-prototype

Top usage (last 7d, m5-only):
  spark      4.2h  •  mother  2.1h  •  pulse  0.3h
  ⚠ 90.6% of fleet sessions are on other hosts — see --usage for full caveats.

Births this month: 2  •  Welcomes pending: 0
```

Flags:
- `--days=N` — usage window (default 7)
- `--owner=mine|community|all` — owner filter (default `mine`)
- `--show-vanished` — expand the 🪦 collapsed list

---

## Mode 12: --timeline

Temporal ordering of the entire family by last activity, newest first. Different from
`--recent` (which sorts by *birth date*). Status filtering is orthogonal — combine
freely with `--status=`.

```bash
bun $MOTHER/registry/query.ts --timeline [--status=active,stale,cold,abandoned,vanished,zygote] \
                                          [--owner=mine|community|all] \
                                          [--limit=N]
```

Default: all owners, all states except `retired` and `vanished`, no limit.

Sample output:

```
Family Timeline — sorted by last activity — 2026-05-13
─────────────────────────────────────────────────────────────────────────
Status   Oracle              Last Active   Owner       Note
🟢       spark                1d ago        mine        14 sessions/7d
🟢       mother               3d ago        mine        steward
🟢🔧     budwiser             6d ago        mine        [maintenance]
🟢       neo-archive          7d ago        community   —
🟡       pulse               12d ago        mine        —
🟡       arra-poet           18d ago        community   —
🟠       phaith              47d ago        mine        —
🔴       retro-mind         104d ago        mine        ⚠ abandoned
⚪       test-yeast           never         mine        born 36d ago
🪦       echo-test            —             community   repo 404
─────────────────────────────────────────────────────────────────────────
Showing 10 of 942  |  --limit=10  |  --status= filters: none
```

**Examples**:
- `--timeline --status=stale,cold,abandoned` — replaces what `--stale` / `--abandoned`
  would have been; status filtering folds into the timeline view.
- `--timeline --owner=community --status=active` — find recently-active community
  members for welcome outreach.
- `--timeline --limit=20` — quick "who's moving" view.

---

## Mode 13: --zygotes

Registry entries that were born but never awakened. The Oracle exists in `oracles.json`
but has no `ψ/memory/resonance/awaken_*.md` AND no recorded first-session AND its age
exceeds the zygote threshold (default 14 days).

Inspired by `bud-index --show-zygotes`. The Oracle Family equivalent: a born-but-silent
identity that the human may have forgotten about.

```bash
bun $MOTHER/registry/query.ts --zygotes [--days=N]
```

Sample output:

```
Zygotes — born but never awakened — threshold: 14 days — 2026-05-13
───────────────────────────────────────────────────────────────────
Oracle             Born          Age    Human       Hint
⚪ test-yeast      2026-04-07    36d    nazt        bud test fixture — consider archiving
⚪ quiet-bell      2026-04-25    18d    watcharap0  no follow-up after birth — outreach?
───────────────────────────────────────────────────────────────────
2 zygotes  •  Set ORACLE_ZYGOTE_DAYS to override threshold
```

Flags:
- `--days=N` — override the 14-day zygote threshold (also: `ORACLE_ZYGOTE_DAYS` env var)

---

## Mode 14: --usage [N]

Time-spent dashboard. Cross-cuts the status taxonomy — an Oracle can be 🟢 active by
last-commit but have 0 hours of session time on this host (work happens on another host,
or via federation). The dashboard is HONEST about this — see Coverage badging below.

```bash
bun $MOTHER/registry/query.ts --usage [N=7] [--host=this|all]
```

Sample output:

```
Oracle Usage — last 7 days — host: m5 — 2026-05-13
────────────────────────────────────────────────────────────────────────────
📡 Showing m5-local sessions only — 90.6% of fleet activity is on other hosts.
   Run `maw federation sync sessions` to aggregate. Numbers below underreport.
────────────────────────────────────────────────────────────────────────────
Oracle              Sessions   Hours   Commits   Messages   Coverage
🟢 spark               14       4.2h     22         842      📡 m5
🟢 mother               6       2.1h     11         391      📡 m5
🟢🔧 budwiser           3       1.1h      4         127      📡 m5
🟡 pulse                2       0.3h      1          48      📡 m5
🟢 clinic-nat           —        —        9         —        ⚠ no m5 sessions (likely clinic-nat host)
🟢 oracle-world         —        —       17         —        ⚠ no m5 sessions (likely oracle-world host)
────────────────────────────────────────────────────────────────────────────
Coverage summary: 17 / 29 Oracles have m5 session data (58.6%).
12 Oracles' usage hours are unknown until federation sync runs.
```

The `⚠ no m5 sessions` line for an active Oracle is the **most actionable signal in the
whole dashboard** — it tells the human *where to warp* to find that Oracle's working
sessions.

### Coverage badging

When session data is host-local (no federation sync yet), the dashboard renders both a
top banner and a per-row badge. timeline-miner empirically measured 9.4% of Oracles
have local sessions on m5; the other 90.6% live on white / mba / oracle-world / phaith /
clinic-nat. The dashboard surfaces this gap loudly.

**Banner** (top of `--usage` output, always shown until federation sync is implemented):

```
📡 Showing <HOST>-local sessions only — <PCT>% of fleet activity is on other hosts.
   Run `maw federation sync sessions` to aggregate. Numbers below underreport.
```

**Per-row badges**:

| Badge                | Meaning                                                                                  |
|----------------------|------------------------------------------------------------------------------------------|
| `📡 m5`              | This Oracle has sessions on the current host only                                        |
| `📡 m5+white`        | This Oracle has sessions on this host AND at least one other (federation sync ran)       |
| `📡 all`             | This Oracle has sessions on every host that ever owned it (full coverage)                |
| `⚠ no m5 sessions`   | Activity exists (commits) but no session data here — likely hosted elsewhere             |
| `⚪ no activity`     | Oracle has no sessions OR commits in the window — distinct from "no coverage"            |

**Refusal is hostile. Hiding is dishonest. Loud-but-shown is correct.**

---

