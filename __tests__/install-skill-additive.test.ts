import { describe, it, expect, afterAll } from 'bun:test';
import { mkdtempSync, rmSync, readdirSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { $ } from 'bun';

/**
 * #458 — `install -s <name>` must install THAT skill, not that skill plus a profile.
 *
 * Root cause this locks down: commander gives `--profile` a default of 'minimal', so
 * `options.profile` is always truthy and `installSkills`' additive `-s` branch was
 * unreachable. Asking "is there a profile?" instead of "did the user ask for one?"
 * meant `install -s psi` wrote eight skills. profileExplicit existed and was passed
 * in; it just was not consulted at the branch.
 *
 * Runs the real CLI in a temp cwd — a unit test on the resolver would have passed
 * throughout the bug's life, because the resolver was never the broken part.
 *
 * `--agent claude-code` is explicit on purpose. The first version of this test relied on
 * agent auto-detection, which passes on a laptop with Claude Code installed and installs
 * NOTHING on a CI runner, so the suite went red for a reason that had nothing to do with
 * the bug under test. A test whose result depends on what the host happens to have
 * installed is not testing the code.
 */
const CLI = join(import.meta.dir, '..', 'src', 'cli', 'index.ts');
const dirs: string[] = [];

function freshCwd(): string {
  const d = mkdtempSync(join(tmpdir(), 'arra-458-'));
  dirs.push(d);
  return d;
}

async function installed(args: string[]): Promise<string[]> {
  const cwd = freshCwd();
  await $`bun ${CLI} install -y --agent claude-code ${args}`.cwd(cwd).quiet().nothrow();
  const skillsDir = join(cwd, '.claude', 'skills');
  if (!existsSync(skillsDir)) return [];
  return readdirSync(skillsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

describe('#458 install -s is additive, not profile + skill', () => {
  it('-s <skill> installs exactly that skill', async () => {
    const names = await installed(['--skill', 'psi']);
    expect(names).toEqual(['psi']);
  }, 120_000);

  it('-s <skill> does NOT drag in the minimal profile', async () => {
    const names = await installed(['--skill', 'psi']);
    // The seven that used to arrive uninvited.
    for (const uninvited of ['about-oracle', 'forward', 'go', 'recap', 'rrr', 'trace', 'who-are-you']) {
      expect(names).not.toContain(uninvited);
    }
  }, 120_000);

  it('an EXPLICIT --profile still wins, with -s added on top', async () => {
    const names = await installed(['-p', 'minimal', '--skill', 'psi']);
    expect(names).toContain('psi');
    expect(names).toContain('recap');
    expect(names.length).toBe(8);
  }, 120_000);

  it('bare install still resolves the default profile, which is now full', async () => {
    // The default moved minimal -> full on 2026-12-01. What this test is really about —
    // that a bare install resolves a PROFILE rather than nothing, and that `-s` is
    // additive on top — is unchanged; only which profile is the default moved.
    // Asserted against what `-p full` actually installs rather than a hardcoded count,
    // so adding a skill does not break this test for the wrong reason.
    const bare = await installed([]);
    const explicitFull = await installed(['-p', 'full']);
    expect(bare.sort()).toEqual(explicitFull.sort());
    expect(bare).toContain('recap');
    expect(bare).toContain('psi');        // excluded back when the default was minimal
    expect(bare).not.toContain('dream');  // full still excludes lab-only skills
  }, 120_000);
});
