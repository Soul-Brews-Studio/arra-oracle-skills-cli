# static skills everywhere — todo

Status as of 2026-12-01. `[x]` means verified by running it, not by assuming.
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

- [ ] **Merge PR #555** — the static site work: plain-tar digests, `api/search.json` (853 sections), the stdio shim, the ChatGPT plugin archive.
      สมมติฐาน: all 8 checks green and no conflict with `alpha` → คาดหวัง: Pages redeploys and the live acceptance passes on the new head
      ตรวจสอบ: `gh pr checks 555` then, after merge, `bun run static:live https://soul-brews-studio.github.io/arra-oracle-skills-cli/ skills`

- [ ] **#557 — sanitise `dig`'s two sample lines** so it rejoins the site.
      สมมติฐาน: the only sweep hits are `dig/SKILL.md:144,145` → คาดหวัง: `30 skills` served, sweep reports 0 excluded
      ตรวจสอบ: `bun run static:leaks` → `30 skills, 0 excluded`

- [ ] **#558 — make `dig/DEEP.md` and `oracle-family-scan`'s three files reachable** from their own SKILL.md.
      สมมติฐาน: `scan.sh` is genuinely dead while the other two are used from outside → คาดหวัง: the audit reports no orphans for either skill
      ตรวจสอบ: `node /tmp/audit-skills.mjs` → no `orphan file` lines for `dig` or `oracle-family-scan`

## Next — not started

- [ ] **#556 — `project`'s 732 unreachable script lines.** Needs a decision between wiring the entry point in and moving the skill to the vault; the two point opposite ways, and the day-one test in `CLAUDE.md` arguably fails today.
- [ ] **Cut a CalVer alpha release.** `CalVer Release` fails on every push to `alpha` because `package.json` still carries the already-tagged `v26.11.30-alpha.2058`. A bump clears it; unknown whether anything else on `alpha` is unreleased.

## Deferred — decided, not scheduled

- [ ] **npm publish path** — trusted publishing (OIDC), `Publish to npm` is `disabled_manually`, `latest` is `26.5.16`. Nat: *"npm later"*. Revisit only when a release needs to reach npm rather than GitHub.
- [ ] **A stateless hop for the `@` mention.** Not needed — the uploaded plugin archive already delivers it. Revisit only if ChatGPT withdraws archive upload the way it withdrew custom GPTs.

## Open questions

- Does the ChatGPT plugin archive need rebuilding whenever a skill changes? It embeds only
  `arra-oracle`, whose body is fetch instructions, so probably not — but "probably" is not
  measured, and a stale uploaded copy is exactly the drift this repo keeps finding.
