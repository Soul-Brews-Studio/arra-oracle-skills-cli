/**
 * Skill profiles — 3 tiers, single source of truth.
 *
 * minimal: newcomer essentials — 7 skills (lifecycle + trace + identity)
 * standard: daily driver — 20 skills (usage-driven, re-cut 2026-07-25)
 * full: all stable skills (excludes lab-only experiments AND minimal-only lite variants)
 * lab: everything including experimental / bleeding edge (still excludes minimal-only lite variants)
 *
 * TIER INVARIANT (Nat, 2026-07-25): **minimal ⊆ standard**. The tiers are a
 * ladder — upgrading a profile must never REMOVE a skill you already had.
 * Locked by __tests__/profiles.test.ts ("minimal is a subset of standard").
 *
 * Profile audit: 120 sessions mined (2026-04-15). Skills earning standard
 * must have 10+ session appearances. Demoted: create-shortcut (6),
 * oracle-soul-sync-update (6), standup (10), skills-list (3), oracle-family-scan (8).
 * These move to full (still installable, not lab-gated).
 * about-oracle (5 appearances) was demoted the same way — but it lives in
 * MINIMAL, so demoting it broke the ladder: `arra install -p standard` silently
 * dropped a skill that `-p minimal` installs. Restored 2026-07-25; the usage
 * threshold does not apply to skills minimal already ships.
 *
 * Lites killed 2026-05-14: forward-lite/recap-lite/rrr-lite moved to zombie.
 * 900 chars of description savings wasn't worth 4 PRs of cleanup bugs (#368, #382, #384, #387).
 * Minimal now uses full forward/recap/rrr — same skills, fewer of them.
 */

// ── Profile membership is declared per skill, not listed here ─────────
//
// MINIMAL_SKILLS / STANDARD_SKILLS / LAB_SKILLS are DERIVED from each skill's
// own `tier:` frontmatter key by scripts/generate-profiles.ts. Same shape as
// `.claude-plugin/marketplace.json`: generated from the skills, drift-gated in CI.
//
// Why the arrays left this file: "which profile is this skill in?" was answerable
// only from a file the skill does not live in, and it drifted. A skill could be
// added to the shelf and belong to no profile with nothing failing. Worse,
// `about-oracle` was once demoted out of standard while staying in minimal, so
// `install -p standard` silently dropped a skill that `-p minimal` installs —
// the ladder broke because two independent arrays had to agree and nothing made
// them. A tier is now a FLOOR: standard ships tier:minimal AND tier:standard, so
// minimal ⊆ standard cannot be expressed as false.
//
// The history that produced the current membership is kept above and in
// __tests__/profiles.test.ts, which carries the pre-migration lists verbatim and
// asserts the frontmatter still reproduces them — so this move is provably a
// change of mechanism and not of membership.
import { MINIMAL_SKILLS, STANDARD_SKILLS, LAB_SKILLS } from './profiles.generated.js';
export { MINIMAL_SKILLS, STANDARD_SKILLS, LAB_SKILLS };

/** Minimal-only — DEPRECATED, kept as empty for backward compat with imports.
 *  Lites moved to zombie 2026-05-14. See ZOMBIE_SKILLS for forward-lite etc. */
export const MINIMAL_ONLY_SKILLS = [] as const;

/** Zombie skills — MOVED OUT 2026-08-22.
 *
 *  All 39 archived skills now live in their own repository:
 *      https://github.com/Soul-Brews-Studio/arra-oracle-skills-archive
 *
 *  `src/skills/.archive/MOVED.md` is the breadcrumb left behind, and their full
 *  history remains in this repo's git log. Nothing was deleted.
 *
 *  This constant is now EMPTY on purpose. `arra install -s <zombie-name>` no
 *  longer resolves — those skills are not bundled in the VFS any more. That path
 *  was removed deliberately; see the breadcrumb for how to install one now.
 *
 *  Keep the constant (rather than deleting it) so the zombie tier stays a real
 *  concept the code can express if a skill is ever retired again. */
export const ZOMBIE_SKILLS = [] as const;

/** Return the source directory for a skill by name under a given root —
 *  `.archive/<name>` for zombies, plain `<root>/<name>` for everything else.
 *  Callers pass the VAULT root (src/skills) for zombies/secrets; curated
 *  skills live on the public shelf (skills/) — see skill-source.ts
 *  resolveSkillDir for the shelf→vault→archive runtime resolution.
 *  Pure-function helper used by installer + VFS generator + tooling.
 *  Falls back to the active path so callers can still test existence via
 *  fs.existsSync. */
export function skillDirFor(name: string, skillsRoot: string): string {
  const isZombie = (ZOMBIE_SKILLS as readonly string[]).includes(name);
  // Use string concatenation here to avoid a node:path import in this pure module.
  const sep = skillsRoot.endsWith('/') ? '' : '/';
  return isZombie
    ? `${skillsRoot}${sep}.archive/${name}`
    : `${skillsRoot}${sep}${name}`;
}

// Backwards-compatible aliases
export const labOnly = [...LAB_SKILLS] as string[];
export const minimalOnly = [...MINIMAL_ONLY_SKILLS] as string[];

export const profiles: Record<string, { include?: string[]; exclude?: string[] }> = {
  minimal: {
    include: [...MINIMAL_SKILLS],
  },
  standard: {
    include: [...STANDARD_SKILLS],
  },
  full: {
    exclude: [...labOnly, ...minimalOnly],  // all skills except lab-only + minimal-only lite variants
  },
  lab: {
    exclude: minimalOnly,                    // everything except minimal-only lite variants (full versions present)
  },
};

/**
 * Resolve a profile to a filtered list of skill names.
 * Returns null for profiles that mean "all skills" (lab) — unless secrets/zombies/deprecated exist.
 * Secret, zombie, and deprecated skills are excluded from ALL profiles; install by name only (-s flag).
 */
export function resolveProfile(
  profileName: string,
  allSkillNames: string[],
  secretSkillNames?: string[],
  zombieSkillNames?: string[],
  deprecatedSkillNames?: string[]
): string[] | null {
  const excluded = new Set([
    ...(secretSkillNames || []),
    ...(zombieSkillNames || []),
    ...(deprecatedSkillNames || []),
  ]);
  const profile = profiles[profileName];
  if (!profile) return null;

  if (profile.include && profile.include.length > 0) {
    return profile.include.filter((s) => !excluded.has(s));
  }

  if (profile.exclude && profile.exclude.length > 0) {
    return allSkillNames.filter((s) => !profile.exclude!.includes(s) && !excluded.has(s));
  }

  // Empty = all skills (lab) — but still exclude secrets + zombies
  return excluded.size > 0
    ? allSkillNames.filter((s) => !excluded.has(s))
    : null;
}
