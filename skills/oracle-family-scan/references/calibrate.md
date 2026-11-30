# `--calibrate` — propose thresholds from the data

> Loaded on demand by `oracle-family-scan`. Computes the distribution, prints suggested threshold values, and asks the human to set the env vars. It never auto-applies. Read it only when the thresholds themselves are in question.

## --calibrate

Two-step data-driven threshold proposal. Never auto-applies — computes statistics,
prints suggested values, prompts the human to set env vars manually.

```bash
bun $MOTHER/registry/query.ts --calibrate [--owner=mine|all]
```

**What it computes**: for every Oracle matching `--owner` (default `mine`), gather all
commit timestamps from the activity block, compute inter-commit gaps, then take the
percentile distribution across the union.

Sample output:

```
Threshold calibration — owner=mine — sampled 29 Oracles, 1,847 commits
─────────────────────────────────────────────────────────────────────
Inter-commit gap (days):
  p50:  1.2d
  p75:  4.8d
  p90:  13.1d   ← suggested ORACLE_STALE_DAYS
  p95:  41.4d   ← suggested ORACLE_COLD_DAYS
  p99: 112.6d   ← suggested ORACLE_ABANDONED_DAYS (or keep 90d floor)

Current values:
  ORACLE_STALE_DAYS=30    (suggested 14)   → tighten
  ORACLE_COLD_DAYS=90     (suggested 41)   → tighten
  ORACLE_ABANDONED_DAYS=90 (suggested 113) → keep 90 floor

To apply the suggested values, append to your shell profile:

  export ORACLE_STALE_DAYS=14
  export ORACLE_COLD_DAYS=41
  export ORACLE_ABANDONED_DAYS=90

Or write to ~/.config/oracle-family-scan/thresholds.env (auto-loaded by the script).

(Not applied automatically — review and set yourself.)
```

**Design rationale**: hardcoded defaults (7/30/90) ship for legibility. Calibration is
opt-in. Auto-applying data-driven thresholds is spooky — the human must consent.
`~/.config/oracle-family-scan/thresholds.env` is auto-sourced on every query.ts invocation
if it exists, but it is **never written** by `--calibrate` itself.

---

