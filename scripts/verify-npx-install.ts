#!/usr/bin/env bun
/**
 * Install this repo the way the README tells a stranger to, in a throwaway HOME.
 *
 *     npx skills add Soul-Brews-Studio/arra-oracle-skills-cli --all -g -y
 *
 * That line is the first thing in the README and, until 2026-11-30, nobody here had ever
 * run it — the lock on this machine held 53 skills from 7 sources and not one of them was
 * ours. A command we recommend and never execute is a claim, not a feature.
 *
 * What this proves, and what it does not:
 *   - PROVES: the repo's layout is one Vercel's CLI can read, every shelf skill is picked
 *     up, and each lands in the lock so `npx skills ls/update/remove` can see it.
 *   - DOES NOT prove the code in your working tree works. `npx skills` clones from GitHub,
 *     so this tests the pushed branch. A layout change is only covered once it is pushed.
 *
 * Which is why the expected list is read from THE COMMIT THAT WAS INSTALLED, not from
 * `skills/` on disk. Those are different sets on any branch that adds or removes a skill,
 * and taking one from the clone while taking the other from the working tree made this
 * gate fail on every such PR until it merged — PR #551 added one skill and went red with
 * "1 shelf skill(s) not installed: arra-skills-site" (that skill's name at the time; it is
 * now arra-oracle), which was true of the published
 * commit and irrelevant to the change. A gate with two sources for one fact reports the
 * disagreement between them, not the health of what it tests.
 *
 * A skill that exists here but not at the installed commit is REPORTED, never failed: it
 * is simply not published yet, and the gate cannot speak for it. It gets covered the run
 * after the merge.
 *
 * Needs network. Skips with exit 0 when SKIP_NPX_VERIFY=1 so an offline `bun run check`
 * is not blocked by it.
 */
import { mkdtempSync, existsSync, readFileSync, readdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { readdir } from 'fs/promises';

const REPO = process.env.NPX_VERIFY_REPO || 'Soul-Brews-Studio/arra-oracle-skills-cli';

if (process.env.SKIP_NPX_VERIFY === '1') {
  console.log('  skip npx install (SKIP_NPX_VERIFY=1)');
  process.exit(0);
}

const shelf = (await readdir('skills', { withFileTypes: true }))
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

/** The shelf as it exists at `ref` in git — the set `npx skills add` would actually find. */
function shelfAt(ref: string): string[] | null {
  for (const args of [['ls-tree', '-d', '--name-only', `${ref}:skills`], null]) {
    if (!args) return null;
    const r = Bun.spawnSync(['git', ...args], { stdout: 'pipe', stderr: 'pipe' });
    if (r.exitCode === 0) {
      return r.stdout.toString().split('\n').map((l) => l.trim()).filter(Boolean).sort();
    }
    // A shallow or partial clone may not have the published commit. Fetch just that object.
    Bun.spawnSync(['git', 'fetch', '--depth=1', 'origin', ref], { stdout: 'ignore', stderr: 'ignore' });
    const again = Bun.spawnSync(['git', 'ls-tree', '-d', '--name-only', `${ref}:skills`], { stdout: 'pipe', stderr: 'pipe' });
    if (again.exitCode === 0) return again.stdout.toString().split('\n').map((l) => l.trim()).filter(Boolean).sort();
  }
  return null;
}

const home = mkdtempSync(join(tmpdir(), 'arra-npx-verify-'));
let failed = false;

function fail(msg: string) {
  console.error(`  FAIL ${msg}`);
  failed = true;
}

try {
  console.log(`  installing ${REPO} into a throwaway HOME (${shelf.length} skills on this branch's shelf)`);
  const proc = Bun.spawnSync(['npx', '-y', 'skills', 'add', REPO, '--all', '-g', '-y'], {
    env: { ...process.env, HOME: home },
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const out = proc.stdout.toString() + proc.stderr.toString();

  const skillsDir = join(home, '.agents', 'skills');
  if (!existsSync(skillsDir)) {
    fail(`nothing installed — ${skillsDir} does not exist`);
    console.error(out.split('\n').slice(-20).join('\n'));
  } else {
    const installed = readdirSync(skillsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    // Every skill we put in the shared store must be in the lock, or it is an orphan
    // that `npx skills ls`, `update` and `remove` will all walk straight past.
    const lockPath = join(home, '.agents', '.skill-lock.json');
    let expected = shelf;
    let atCommit = 'the working tree';
    if (!existsSync(lockPath)) fail('no .skill-lock.json was written');
    else {
      const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
      const tracked = Object.keys(lock.skills ?? {});

      // Which commit did npx actually clone? That is the only shelf this run can judge.
      const commit = Object.values(lock.skills ?? {}).map((e: any) => e?.commit).find(Boolean);
      const published = commit ? shelfAt(String(commit)) : null;
      if (published?.length) {
        expected = published;
        atCommit = `commit ${String(commit).slice(0, 7)}`;
        const notYet = shelf.filter((s) => !published.includes(s));
        const gone = published.filter((s) => !shelf.includes(s));
        if (notYet.length) console.log(`  note on this branch but not in ${atCommit}, so not covered yet: ${notYet.join(', ')}`);
        if (gone.length) console.log(`  note in ${atCommit} but removed on this branch: ${gone.join(', ')}`);
      } else if (commit) {
        // Without the published tree there is nothing honest to compare against: the
        // working tree is the wrong set, and guessing would resurrect the original bug.
        fail(`cannot read the shelf at commit ${String(commit).slice(0, 7)} — refusing to check the clone against the working tree`);
      }

      const missing = expected.filter((s) => !installed.includes(s));
      if (missing.length) fail(`${missing.length} skill(s) in ${atCommit} not installed: ${missing.join(', ')}`);
      else console.log(`  ok   all ${expected.length} skills in ${atCommit} installed`);
      const orphans = installed.filter((s) => !tracked.includes(s));
      if (orphans.length) fail(`${orphans.length} installed but untracked in the lock: ${orphans.join(', ')}`);
      else console.log(`  ok   all ${tracked.length} entries present in .skill-lock.json`);

      const sample = lock.skills?.[expected[0]];
      if (!sample) fail(`lock has no entry for ${expected[0]}`);
      else if (sample.source !== REPO) fail(`lock entry source is "${sample.source}", expected "${REPO}"`);
      else console.log(`  ok   lock attributes them to ${REPO} (commit ${String(sample.commit).slice(0, 7)})`);
    }

    // Claude Code is the one agent npx symlinks rather than leaving to the shared store.
    const link = join(home, '.claude', 'skills', expected[0]);
    if (!existsSync(link)) fail(`no Claude Code link for ${expected[0]}`);
    else console.log('  ok   Claude Code symlink resolves');
  }
} finally {
  rmSync(home, { recursive: true, force: true });
}

if (failed) {
  console.error('\n  The install path advertised in README.md is broken.');
  process.exit(1);
}
console.log('  npx install path verified');
