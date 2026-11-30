import { describe, it, expect } from 'bun:test';
import { mkdtempSync, mkdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { $ } from 'bun';

/**
 * #493 — Hermes as an install target.
 *
 * The path shape was checked against a real Hermes install rather than assumed: skills
 * live in CATEGORY directories (`skills/apple/apple-notes`, 15 categories, 13 with a
 * DESCRIPTION.md), so `skills/oracle/<name>` puts our skills in their own category — it
 * is not an extra level.
 *
 * The profile is the part that bit. Defaulting to the literal 'default' writes into
 * `profiles/default/`, which did not exist on the install checked (its profiles are named
 * `beta` and `ghosty-oracle`): the directory gets created, Hermes never reads it, and the
 * installer reports success. Same silent-wrong-place failure as #506.
 *
 * That fix was half a fix. 'default' was kept as the answer for "several profiles and no
 * env var", described as a visible miss — but nothing about it is visible, for exactly the
 * reason above. The same install has a populated SHARED store at `~/.hermes/skills`: 57
 * categories, same `<category>/<skill>/` shape, `apple/DESCRIPTION.md` and so on. The
 * fallback is that store now. Still a choice made without the user naming a profile, but
 * one that names a directory a real install has.
 *
 * Asserted through a subprocess because the path is computed at module load from env.
 */
const probe = async (env: Record<string, string>) =>
  (await $`bun -e ${'import {agents} from "./src/cli/agents.ts"; console.log(agents.hermes.globalSkillsDir)'}`
    .env({ ...process.env, ...env })
    .quiet()
    .nothrow()
    .text()).trim();

describe('#493 hermes agent', () => {
  it('honours HERMES_ACTIVE_PROFILE', async () => {
    const home = mkdtempSync(join(tmpdir(), 'hermes-'));
    mkdirSync(join(home, 'profiles', 'alpha-one'), { recursive: true });
    mkdirSync(join(home, 'profiles', 'beta-two'), { recursive: true });
    try {
      expect(await probe({ HERMES_HOME: home, HERMES_ACTIVE_PROFILE: 'beta-two' }))
        .toBe(join(home, 'profiles', 'beta-two', 'skills', 'oracle'));
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }, 30_000);

  it('uses the only profile when an install has exactly one', async () => {
    const home = mkdtempSync(join(tmpdir(), 'hermes-'));
    mkdirSync(join(home, 'profiles', 'solo'), { recursive: true });
    try {
      expect(await probe({ HERMES_HOME: home, HERMES_ACTIVE_PROFILE: '', HERMES_PROFILE: '' }))
        .toBe(join(home, 'profiles', 'solo', 'skills', 'oracle'));
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }, 30_000);

  it('falls back to the SHARED store when several profiles exist and no env says which', async () => {
    const home = mkdtempSync(join(tmpdir(), 'hermes-'));
    mkdirSync(join(home, 'profiles', 'one'), { recursive: true });
    mkdirSync(join(home, 'profiles', 'two'), { recursive: true });
    try {
      // Picking one of two profiles would install into a profile the user never named;
      // inventing `profiles/default` writes where a real install has no directory at all.
      // The shared store is the only candidate that is neither.
      expect(await probe({ HERMES_HOME: home, HERMES_ACTIVE_PROFILE: '', HERMES_PROFILE: '' }))
        .toBe(join(home, 'skills', 'oracle'));
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }, 30_000);

  it('never invents a profiles/default directory', async () => {
    // The specific wrong answer this replaces. Pinned by name so it cannot come back as
    // a "simplification".
    const home = mkdtempSync(join(tmpdir(), 'hermes-'));
    mkdirSync(join(home, 'profiles', 'one'), { recursive: true });
    mkdirSync(join(home, 'profiles', 'two'), { recursive: true });
    try {
      const out = await probe({ HERMES_HOME: home, HERMES_ACTIVE_PROFILE: '', HERMES_PROFILE: '' });
      expect(out).not.toContain('profiles/default');
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }, 30_000);

  it('does not crash when Hermes is not installed at all', async () => {
    const out = await probe({ HERMES_HOME: '/nonexistent-hermes-xyz', HERMES_ACTIVE_PROFILE: '', HERMES_PROFILE: '' });
    expect(out).toBe('/nonexistent-hermes-xyz/skills/oracle');
  }, 30_000);

  it('project scope follows the same decision as global scope', async () => {
    // One owner for the answer: the relative dir used inside a repo must not drift from
    // the absolute one. Before this, both were built separately from a profile name.
    const probeBoth = async (env: Record<string, string>) =>
      (await $`bun -e ${'import {agents} from "./src/cli/agents.ts"; console.log(agents.hermes.skillsDir)'}`
        .env({ ...process.env, ...env })
        .quiet()
        .nothrow()
        .text()).trim();
    const home = mkdtempSync(join(tmpdir(), 'hermes-'));
    mkdirSync(join(home, 'profiles', 'solo'), { recursive: true });
    try {
      expect(await probeBoth({ HERMES_HOME: home, HERMES_ACTIVE_PROFILE: '', HERMES_PROFILE: '' }))
        .toBe('.hermes/profiles/solo/skills/oracle');
      expect(await probeBoth({ HERMES_HOME: '/nonexistent-hermes-xyz', HERMES_ACTIVE_PROFILE: '', HERMES_PROFILE: '' }))
        .toBe('.hermes/skills/oracle');
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }, 30_000);
});
