# The registry file, the status taxonomy, and declaring maintenance

> Loaded on demand by `oracle-family-scan`. The shape of `registry/oracles.json`; the one-base-state-plus-optional-🔧-modifier taxonomy with its first-match-wins order, default thresholds and env overrides; and how an Oracle declares maintenance mode so a steward or archive is not reported as cold or abandoned. Read it when classifying an Oracle or when a status looks wrong.

## Registry Data

The registry is at `$MOTHER/registry/oracles.json`:

```json
{
  "lastSync": "ISO timestamp",
  "totalOracles": 942,
  "uniqueHumans": 111,
  "oracles": [
    {
      "id": 296,
      "name": "Mother",
      "human": null,
      "github": "nazt",
      "born": "2026-03-04",
      "focus": "Born Last, After 185 Children",
      "owner": "mine",
      "welcomed": false,
      "repo": "https://github.com/Soul-Brews-Studio/opensource-nat-brain-oracle",
      "status": "active"
    }
  ]
}
```

Each Oracle has: `id`, `name`, `human`, `github`, `born`, `focus`, `owner` (mine/community), `welcomed`, `repo`, `status` (active/retired).

### Wizard v2 Fields (optional, from /awaken v2)

| Field | Type | Description |
|-------|------|-------------|
| `humanPronouns` | string | he/she/they/unspecified |
| `oraclePronouns` | string | he/she/they/unspecified |
| `language` | string | Thai/English/Mixed |
| `team` | string | solo/2-3/4+/undecided |
| `memoryConsent` | boolean | Auto rrr/forward enabled |

These fields are populated when an Oracle is born via `/awaken` wizard v2. Legacy Oracles may not have them.

### Activity block (v3.1, added by `sync.ts`)

| Field | Type | Description |
|-------|------|-------------|
| `activity.last_commit_at` | ISO timestamp | Most recent commit to default branch |
| `activity.commit_count_30d` | number | Commits in trailing 30 days |
| `activity.repo_alive` | boolean | `false` ⇒ 🪦 vanished (GraphQL 404 on last sync) |
| `activity.last_synced_at` | ISO timestamp | When this block was last refreshed |
| `maintenance` | boolean | Explicit opt-in only — see "Declaring Maintenance Mode" |
| `maintenance_note` | string | Free-text rationale, surfaced in dashboards |

Local session data lives in a per-host file `$MOTHER/registry/oracles.local.<host>.json`,
keyed by Oracle id, with fields `sessions_7d`, `hours_7d`, `messages_7d`, `last_session_at`.

No API calls for queries — reads local JSON. Instant.

Sync uses `gh api graphql` to fetch from `Soul-Brews-Studio/arra-oracle-v3`, plus a
per-repo GraphQL probe to populate the activity block and detect 404s.

---

## Status Taxonomy

Every Oracle gets exactly one **base state** plus an optional **🔧 maintenance modifier**.
Base states are mutually exclusive; first-match-wins in the order below.

| Dot | State                  | Trigger rule                                                                                            | Default threshold | Env override             | Sort priority           |
|-----|------------------------|---------------------------------------------------------------------------------------------------------|-------------------|--------------------------|-------------------------|
| 🪦  | vanished               | `repo_alive: false` (GraphQL 404 on last sync)                                                          | n/a — binary      | —                        | 6 (bottom)              |
| ⚪  | zygote                 | registry entry exists AND no `ψ/memory/resonance/awaken_*.md` AND no first-session record AND age > N days | N=14              | `ORACLE_ZYGOTE_DAYS`     | 5                       |
| 🔴  | abandoned              | `owner: mine` AND `status: active` AND days-since-last-activity ≥ N                                     | N=90              | `ORACLE_ABANDONED_DAYS`  | 4                       |
| 🟠  | cold                   | days-since-last-activity in [N_stale+1, N_abandoned−1]                                                  | 31–89             | `ORACLE_COLD_DAYS`       | 3                       |
| 🟡  | stale                  | days-since-last-activity in [N_active+1, N_stale]                                                       | 8–30              | `ORACLE_STALE_DAYS`      | 2                       |
| 🟢  | active                 | days-since-last-activity ≤ N                                                                            | N=7               | `ORACLE_ACTIVE_DAYS`     | 1 (top)                 |
| 🔧  | maintenance (modifier) | Explicit `maintenance: true` in Oracle's own `CLAUDE.md` frontmatter OR `ψ/registry/self.json`          | —                 | —                        | rendered alongside base |

**Order of evaluation** (first match wins):
1. `status: retired` → not shown unless `--retired`
2. `repo_alive: false` → 🪦
3. `awakened: false` AND age > 14d → ⚪
4. `maintenance: true` declared → 🔧 (rendered with whatever base state applies)
5. base state from days-since-last-activity bucket

**Rule**: 🔧 is a modifier, never a base state. A maintenance Oracle that has been silent
180 days is rendered `🔴🔧 abandoned (declared maintenance — verify still tended)`. Silence
beyond `2 × abandoned threshold` overrides the maintenance flag with a hard warning.

---

## Declaring Maintenance Mode

Some Oracles work in maintenance mode — stewards, registries, archives — and don't get
daily activity. Without an explicit declaration, the dashboard will classify them as
🟠 cold or 🔴 abandoned. To prevent false alarms, the Oracle itself declares maintenance:

**Option A — CLAUDE.md frontmatter** (preferred):

```yaml
---
name: budwiser-oracle
budded_from: pulse
budded_at: 2026-04-07T...
maintenance: true
maintenance_note: "Steward of budding — quiet by design"
---
```

**Option B — `ψ/registry/self.json`**:

```json
{
  "name": "budwiser-oracle",
  "maintenance": true,
  "maintenance_note": "Steward of budding — quiet by design"
}
```

The `oracle-family-scan` sync picks up both during its scan. The 🔧 modifier renders
alongside whatever base state applies — a maintenance Oracle that has been silent
180 days (twice the abandoned threshold) is shown as `🔴🔧 — declared maintenance but
silence exceeds 2× threshold; please verify`.

**Why opt-in only**: inference-based maintenance detection silently misclassifies. If
the dashboard auto-decides a steward is in maintenance, abandoned stewards become
invisible. Better to be loudly wrong than quietly wrong.

---

