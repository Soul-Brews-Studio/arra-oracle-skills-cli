import { test, expect } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { execFileSync } from 'child_process';
import { encodeProjectDir } from '../src/cli/claude-project-dir';

// Claude Code stores a session at `<config dir>/projects/<key>/<uuid>.jsonl`, where the key
// is the cwd with separators folded to `-`. Getting the rule wrong never raises: the lookup
// finds nothing and the caller reports "no sessions" for a directory full of them.
//
// The rule is a WHITELIST of separators, verified against 2,740 real keys on a live machine:
// `/ . : \ space tab` fold to `-`; `_` and upper case are kept. A catch-all such as
// `[^A-Za-z0-9]` also folds `_` (15 real keys) and `[^a-z0-9-]` folds case (2,566 real keys),
// so "generalising" the class silently breaks the majority of lookups. See #490, #516, #522.
//
// The encoder is written out by hand in shell and TypeScript across the skill bodies and
// hooks, because those run standalone with no import of this package. This test is the only
// thing keeping those copies in agreement.

const ROOT = join(import.meta.dir, '..');

// Spellings that are known-wrong: the old incomplete blacklist, and the over-broad catch-alls.
const FORBIDDEN = [
  "s|[/.]|-|g",            // shell blacklist, anchored form
  "s|/|-|g; s|\\.|-|g",    // shell blacklist, two-step form
  "replace(/[/.]/g",       // TypeScript blacklist
  "replace(/[\\/.]/g",     // TypeScript blacklist, escaped slash
  "[^A-Za-z0-9]|-|g",      // catch-all, folds `_`
  "[^A-Za-z0-9]/g",        // catch-all, folds `_`
  "[^a-z0-9-]",            // catch-all, folds case
];

// Only files git tracks. That skips the vault symlink and `agents/` (a local scratch clone
// of this repo, gitignored) — neither is ours to fix, and both would otherwise fail this.
function sources(): string[] {
  return execFileSync('git', ['-C', ROOT, 'ls-files', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter((f) => /\.(md|sh|ts|py)$/.test(f));
}

test('no wrong spelling of the project-dir encoder survives anywhere in the tree', () => {
  const hits: string[] = [];
  for (const file of sources()) {
    if (file.endsWith('project-dir-encoder-sites.test.ts')) continue; // this file lists them on purpose
    const body = readFileSync(join(ROOT, file), 'utf8');
    for (const bad of FORBIDDEN) {
      if (body.includes(bad)) hits.push(`${file}: ${bad}`);
    }
  }
  expect(hits).toEqual([]);
});

test('every site that builds a projects/ path honours CLAUDE_CONFIG_DIR', () => {
  const hits: string[] = [];
  for (const file of sources()) {
    if (file.startsWith('__tests__/')) continue;
    // `docs/` holds design notes and post-mortems that QUOTE the old, wrong code on
    // purpose — e.g. docs/rrr-cross-runtime-plan.md citing `$HOME/.claude/projects/...`
    // as the behaviour it replaces. A document describing a defect is evidence, not a
    // site that builds the path. The guard is about code that RUNS; keeping docs in
    // scope would force us to censor the record of our own bugs.
    if (file.startsWith('docs/')) continue;
    for (const [n, line] of readFileSync(join(ROOT, file), 'utf8').split('\n').entries()) {
      // Both spellings: a literal `.claude/projects` path, and the segment form
      // `".claude", "projects"` that os.path.join / path.join take. The second is how
      // scripts/skill-usage-census.py hid a hardcoded dir from the first version of this test.
      const literal = /\.claude\/projects/.test(line);
      const segments = /['"]\.claude['"]\s*,\s*['"]projects['"]/.test(line);
      if (!literal && !segments) continue;
      if (/CLAUDE_CONFIG_DIR/.test(line)) continue;
      hits.push(`${file}:${n + 1}: ${line.trim()}`);
    }
  }
  expect(hits).toEqual([]);
});

test('the TypeScript encoder agrees with the shell copies on the cases that mattered', () => {
  // These are the exact inputs the three regressions were reported against.
  expect(encodeProjectDir('/home/floodboy/00_mz_forwarder')).toBe('-home-floodboy-00_mz_forwarder');
  expect(encodeProjectDir('/home/alpha/Code/github.com/Arkkra-Co/volt-oracle'))
    .toBe('-home-alpha-Code-github-com-Arkkra-Co-volt-oracle');
  expect(encodeProjectDir('/Users/beta/.herdr/x')).toBe('-Users-beta--herdr-x');
  expect(encodeProjectDir('/Users/x/My Code/web')).toBe('-Users-x-My-Code-web');
});
