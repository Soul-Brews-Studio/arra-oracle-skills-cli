#!/usr/bin/env bun
/**
 * bun run check — every gate CI would run, in CI's order, locally.
 *
 * It existed as six commands a contributor had to know and remember; the one that
 * was always forgotten was the marketplace.json drift check, which is also the one
 * that fails the build. Now: one command, one summary, non-zero on the first real
 * failure.
 */
import { $ } from 'bun';

type Gate = { name: string; run: () => Promise<number> };

const sh = (cmd: string) => async () => (await $`sh -c ${cmd}`.quiet().nothrow()).exitCode;

const gates: Gate[] = [
  { name: 'compile (validate skills + regenerate manifest)', run: sh('bun scripts/compile.ts') },
  // Same correction as the README gate below: asserts the manifest MATCHES DISK, not
  // that it is committed. CI runs on a clean checkout, where `git diff --exit-code` is a
  // valid drift check; locally it fires on a manifest you legitimately just regenerated
  // and have not committed yet — which is every run where you added a skill, i.e. exactly
  // when you need the other seven gates.
  {
    name: 'manifest matches disk',
    run: sh(
      'cp .claude-plugin/marketplace.json /tmp/mp-before.json && ' +
      'bun scripts/compile.ts >/dev/null && ' +
      'diff -q /tmp/mp-before.json .claude-plugin/marketplace.json',
    ),
  },
  // Asserts the GENERATED regions match disk, not that README.md is unmodified.
  // Comparing against git flagged any hand-edited prose — a false alarm every time
  // someone improved the Install section, which is most of why a local gate gets
  // ignored. The generator prints "README is up to date" only when its own sections
  // already match `skills/`; that is the invariant CI checks on a clean checkout.
  // Same shape as the manifest and README gates: profile membership is declared in
  // each skill's `tier:` frontmatter and src/profiles.generated.ts is derived from
  // it. The generator prints "up to date" only when the file already matches disk.
  {
    name: 'profiles match skill tiers',
    run: sh('bun scripts/generate-profiles.ts | grep -q "up to date"'),
  },
  {
    name: 'README generated sections match disk',
    run: sh('bun scripts/update-readme-table.ts | grep -q "up to date"'),
  },
  // Untracked only — `git diff` cannot see a new generated file, which is the gap
  // this covers. Modified-and-staged is the normal state mid-change.
  {
    name: 'no untracked generated artifacts',
    run: sh('test -z "$(git status --porcelain --untracked-files=all .claude-plugin README.md src/profiles.generated.ts | grep \'^??\')"'),
  },
  { name: 'skill scripts executable (mode 100755)', run: sh('bash scripts/check_skill_scripts_exec.sh >/dev/null') },
  { name: 'no build junk tracked under skills/', run: sh('bash scripts/check_shelf_clean.sh >/dev/null') },
  { name: 'CLI answers --help, agents, --list', run: sh('bun run src/cli/index.ts --help >/dev/null && bun run src/cli/index.ts agents >/dev/null') },
  { name: 'tests (unit + e2e)', run: sh('bun test ./__tests__/ ./tests-e2e/') },
  { name: 'registry snapshot fresh', run: sh('bash scripts/check_registry_snapshot.sh >/dev/null') },
  // The static Agent Skills site (issue #550). Builds site/ and checks the FILES: every
  // published sha256 and size, the discovery index, each precomputed api/*.json against
  // the SDK's own skillEntry(), no file published that is not committed, and a byte-identical
  // rebuild. This is the local PRE-CHECK; the acceptance run is `bun run static:live <url>`
  // against the deployed Pages site, which is the only thing that can see Pages' content
  // types and its refusal of POST.
  { name: 'static skills site (build + digests + determinism)', run: sh('node scripts/static-build.mjs skills site >/dev/null && node scripts/static-test.mjs site skills >/dev/null') },
];

const results: { name: string; code: number }[] = [];
for (const gate of gates) {
  process.stdout.write(`  … ${gate.name}`);
  const code = await gate.run();
  results.push({ name: gate.name, code });
  process.stdout.write(`\r  ${code === 0 ? 'ok  ' : 'FAIL'} ${gate.name}\n`);
}

const failed = results.filter((r) => r.code !== 0);
console.log('');
if (failed.length === 0) {
  console.log(`✨ ${results.length}/${results.length} gates pass — safe to open a PR against alpha`);
  process.exit(0);
}
console.log(`✗ ${failed.length} of ${results.length} gates failed:`);
for (const f of failed) console.log(`    ${f.name}`);
console.log('');
console.log('Re-run the failing one on its own to see its output.');
process.exit(1);
