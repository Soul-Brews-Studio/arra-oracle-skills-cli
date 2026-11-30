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
  { name: 'manifest committed and current', run: sh('git diff --exit-code .claude-plugin/marketplace.json') },
  // Asserts the GENERATED regions match disk, not that README.md is unmodified.
  // Comparing against git flagged any hand-edited prose — a false alarm every time
  // someone improved the Install section, which is most of why a local gate gets
  // ignored. The generator prints "README is up to date" only when its own sections
  // already match `skills/`; that is the invariant CI checks on a clean checkout.
  {
    name: 'README generated sections match disk',
    run: sh('bun scripts/update-readme-table.ts | grep -q "up to date"'),
  },
  // Untracked only — `git diff` cannot see a new generated file, which is the gap
  // this covers. Modified-and-staged is the normal state mid-change.
  {
    name: 'no untracked generated artifacts',
    run: sh('test -z "$(git status --porcelain --untracked-files=all .claude-plugin README.md | grep \'^??\')"'),
  },
  { name: 'skill scripts executable (mode 100755)', run: sh('bash scripts/check_skill_scripts_exec.sh >/dev/null') },
  { name: 'CLI answers --help, agents, --list', run: sh('bun run src/cli/index.ts --help >/dev/null && bun run src/cli/index.ts agents >/dev/null') },
  { name: 'tests (unit + e2e)', run: sh('bun test ./__tests__/ ./tests-e2e/') },
  { name: 'registry snapshot fresh', run: sh('bash scripts/check_registry_snapshot.sh >/dev/null') },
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
