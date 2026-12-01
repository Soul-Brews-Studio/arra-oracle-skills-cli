# static skills everywhere — todo

Status as of 2026-12-01 (second pass, after the release). `[x]` means verified by running it, not by assuming.
Tracking: TODO.md only (no task tool in this session).

## Done — verified

- [x] Static site published on Pages, 29 of 30 skills.
      Verified: `bun run static:live <url> skills` → `ACCEPTANCE OK — 12 checks, 29 skills, 92 files, 350 GETs`, including `SKILL.md is served as text/markdown` and `POST -> 405`.
- [x] claude.ai reads it with no connector.
      Verified: `/arra-oracle awaken` → archive and SKILL.md digests both MATCH the index.
- [x] chatgpt.com reads it, and `@arra-oracle` exists as a plugin.
      Verified: uploaded `arra-oracle-plugin.zip` → installed, `Skills 1 · arra-oracle`; `@arra` lists it under Plugins; asked for `rrr` → `# /rrr`, `e3b79b21136d6e75a0c…`, 17300 bytes, "Both matched the downloaded SKILL.md".
      Surprise: its web reader failed with `ERR_BLOCKED_BY_CLIENT` and the shell worked on the identical URLs.
- [x] Archive digests made reproducible.
      Verified: archives are `.tar` with ustar magic at offset 257; mutation (re-gzip + matching index entry) → red.
- [x] npx install verifier judges the installed commit.
      Verified: `note on this branch but not in commit 8aabe2b…` then `ok all 29 skills in commit 8aabe2b installed`, exit 0; mutant exits 1.

## Now — in flight

_(empty — everything planned in the first pass is verified below)_

### moved to Done this pass

- [x] ~~Merge PR #555~~ — the static site work: plain-tar digests, `api/search.json` (853 sections), the stdio shim, the ChatGPT plugin archive.
      Verified: `gh pr checks 555` → 8 pass; merged `857eb17`; Pages deploy success; `search.json`, `chatgpt/arra-oracle-plugin.zip` and `awaken.tar` all 200 on the live site.
      Surprise: the reproducibility claim is now provable across machines — a local rebuild on m5, the bytes CI published, and the index digest are all `4074b6e1070e6202…`. Before the plain-tar change those three disagreed.

- [x] ~~#557 — sanitise `dig`'s two sample lines~~ (closed by #559).
      Verified: `bun run static:leaks` → `leak sweep: 30 skills, 0 excluded`; the site now builds 30 skills, 95 files.

- [x] ~~#558 — make the hidden files reachable~~ (closed by #559).
      Verified: `bash scripts/check_registry_snapshot.sh` → `population figures in SKILL.md match the snapshot (total=942 humans=318)`; audit no longer reports orphans for `dig` or `oracle-family-scan`.
      Surprise: `scan.sh` really is called by nothing — it is documented as such rather than deleted.

- [x] ~~Cut a CalVer alpha release~~.
      Verified: `v26.12.1-alpha.1126`, **CalVer Release success** (run 46575837927) — the collision failure that fired on every alpha push today is gone.

- [x] The family count, found mid-sprint and not in the original plan.
      Verified: live `bun registry/query.ts --stats` → 942 total, 16 retired, 318 humans. `about-oracle` and `philosophy` had said "135+ as of March 2026".
      Surprise: March is the month **270** Oracles were born, so the figure was stale within weeks of being written — and nothing had checked it in nine months.

## Next — not started

_(empty)_

## Done — second pass

- [x] **Skill usage census** over real transcripts.
      Verified: `python3 scripts/skill-usage-census.py` → 14 of 30 shelf skills have recorded use; 16 have none. Method checked before trusting it: with no `--skills` filter the script builds rows from `stats.keys()`, so a zero-use skill never appears — "never recorded" is a real zero, not a truncated table.
      Surprise: three of the seven `minimal` skills — `about-oracle`, `go`, `who-are-you` — have zero recorded use, and they ship to every newcomer. Left alone deliberately: `src/profiles.ts` records that the usage threshold does not apply to skills minimal already ships, after `about-oracle` was once demoted out of `standard` while staying in `minimal` and broke the ladder.

- [x] **#556 — `project` moved to the vault.**
      Verified: `bun run compile` → `29 curated in marketplace.json`; its ten scripts still run from `src/skills/`, which `__tests__/smoke.test.ts` proves (23 pass) — installable by name, just not advertised.
      Decision: the day-one test in `CLAUDE.md` asks whether a stranger on a fresh machine gets value. `project` needs a fleet *and* a ghq tree, and the census recorded **0** uses. Both point the same way for once.

- [x] **`find-root-cause` promoted `full` → `standard`.**
      Verified: `STANDARD_SKILLS: 23`, `find-root-cause now in standard`. 311 recorded uses — more than `awaken`, `incubate` or `create-shortcut`, all already standard.

## Deferred — decided, not scheduled

- [ ] **npm publish path** — trusted publishing (OIDC), `Publish to npm` is `disabled_manually`, `latest` is `26.5.16`. Nat: *"npm later"*. Revisit only when a release needs to reach npm rather than GitHub.
- [ ] **A stateless hop for the `@` mention.** Not needed — the uploaded plugin archive already delivers it. Revisit only if ChatGPT withdraws archive upload the way it withdrew custom GPTs.

## Open questions

- Does the ChatGPT plugin archive need rebuilding whenever a skill changes? It embeds only
  `arra-oracle`, whose body is fetch instructions, so probably not — but "probably" is not
  measured, and a stale uploaded copy is exactly the drift this repo keeps finding.
