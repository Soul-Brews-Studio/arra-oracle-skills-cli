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

  it('falls back to default when several profiles exist and no env says which', async () => {
    const home = mkdtempSync(join(tmpdir(), 'hermes-'));
    mkdirSync(join(home, 'profiles', 'one'), { recursive: true });
    mkdirSync(join(home, 'profiles', 'two'), { recursive: true });
    try {
      // A visible miss beats a silent guess: picking one of two would install into a
      // profile the user never named.
      expect(await probe({ HERMES_HOME: home, HERMES_ACTIVE_PROFILE: '', HERMES_PROFILE: '' }))
        .toBe(join(home, 'profiles', 'default', 'skills', 'oracle'));
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }, 30_000);

  it('does not crash when Hermes is not installed at all', async () => {
    const out = await probe({ HERMES_HOME: '/nonexistent-hermes-xyz', HERMES_ACTIVE_PROFILE: '', HERMES_PROFILE: '' });
    expect(out).toBe('/nonexistent-hermes-xyz/profiles/default/skills/oracle');
  }, 30_000);
});
