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

const home = mkdtempSync(join(tmpdir(), 'arra-npx-verify-'));
let failed = false;

function fail(msg: string) {
  console.error(`  FAIL ${msg}`);
  failed = true;
}

try {
  console.log(`  installing ${REPO} into a throwaway HOME (${shelf.length} shelf skills expected)`);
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
    const missing = shelf.filter((s) => !installed.includes(s));
    if (missing.length) fail(`${missing.length} shelf skill(s) not installed: ${missing.join(', ')}`);
    else console.log(`  ok   all ${shelf.length} shelf skills installed`);

    // Every skill we put in the shared store must be in the lock, or it is an orphan
    // that `npx skills ls`, `update` and `remove` will all walk straight past.
    const lockPath = join(home, '.agents', '.skill-lock.json');
    if (!existsSync(lockPath)) fail('no .skill-lock.json was written');
    else {
      const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
      const tracked = Object.keys(lock.skills ?? {});
      const orphans = installed.filter((s) => !tracked.includes(s));
      if (orphans.length) fail(`${orphans.length} installed but untracked in the lock: ${orphans.join(', ')}`);
      else console.log(`  ok   all ${tracked.length} entries present in .skill-lock.json`);

      const sample = lock.skills?.[shelf[0]];
      if (!sample) fail(`lock has no entry for ${shelf[0]}`);
      else if (sample.source !== REPO) fail(`lock entry source is "${sample.source}", expected "${REPO}"`);
      else console.log(`  ok   lock attributes them to ${REPO} (commit ${String(sample.commit).slice(0, 7)})`);
    }

    // Claude Code is the one agent npx symlinks rather than leaving to the shared store.
    const link = join(home, '.claude', 'skills', shelf[0]);
    if (!existsSync(link)) fail(`no Claude Code link for ${shelf[0]}`);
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
