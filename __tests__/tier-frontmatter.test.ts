import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "fs";
import { join } from "path";
import { MINIMAL_SKILLS, STANDARD_SKILLS, LAB_SKILLS, profiles, resolveProfile } from "../src/profiles.js";
import { tierOf } from "../src/cli/skill-source.js";

const ROOT = process.cwd();
const TIERS = ["minimal", "standard", "full", "lab"];

function skillFiles(): { name: string; content: string }[] {
  const out: { name: string; content: string }[] = [];
  for (const root of [join(ROOT, "skills"), join(ROOT, "src", "skills")]) {
    if (!existsSync(root)) continue;
    for (const d of readdirSync(root, { withFileTypes: true })) {
      if (!d.isDirectory() || d.name.startsWith(".")) continue;
      const p = join(root, d.name, "SKILL.md");
      if (existsSync(p)) out.push({ name: d.name, content: readFileSync(p, "utf8") });
    }
  }
  return out;
}

const all = skillFiles();

/**
 * Profile membership EXACTLY as the three hand-maintained arrays in
 * src/profiles.ts held it immediately before the move to frontmatter
 * (alpha @ e6b54ba, 2026-11-30). Frozen on purpose: it is what proves this
 * change swapped the mechanism without moving a single skill between profiles.
 *
 * It is NOT a second source of truth. When a tier is deliberately changed, this
 * list is updated in the same commit and the commit message says which skill
 * moved and why — which is the review the arrays never forced.
 *
 * Deliberate changes since the migration:
 *   2026-12-01  find-root-cause  full -> standard.  The usage census over real
 *               transcripts recorded 311 uses (70 typed, 241 agent-invoked) — more
 *               than awaken, incubate or create-shortcut, all already standard.
 */
const PRE_MIGRATION = {
  minimal: ["about-oracle", "forward", "go", "recap", "rrr", "trace", "who-are-you"],
  standard: [
    "about-oracle", "awaken", "bampenpien", "bud", "create-shortcut", "dig",
    "feel", "find-root-cause", "forward", "go", "incubate", "learn",
    "oracle-cheatsheet", "oracle-family-scan", "oracle-prism",
    "oracle-write-complete-book", "psi", "recap", "resonance", "rrr", "trace",
    "where-we-are", "who-are-you",
  ],
  lab: ["dream", "fyi", "watch"],
};

describe("tier: frontmatter", () => {
  it("is present and valid on every skill in both roots", () => {
    const bad = all.filter((s) => !tierOf(s.content)).map((s) => s.name);
    expect(bad).toEqual([]);
    expect(all.length).toBeGreaterThan(30);
  });

  it("uses only the four known tiers", () => {
    for (const s of all) expect(TIERS).toContain(tierOf(s.content)!);
  });

  it("declares a tier exactly once per skill", () => {
    // A duplicated key is the shape that a careless regenerate leaves behind, and
    // a strict YAML parser takes the LAST one while our regex takes the first.
    for (const s of all) {
      const fm = s.content.split(/^---\s*$/m)[1] ?? "";
      expect((fm.match(/^tier:/gm) ?? []).length, `${s.name}`).toBe(1);
    }
  });
});

describe("the generated profiles reproduce the pre-migration membership", () => {
  it("minimal is unchanged", () => {
    expect([...MINIMAL_SKILLS].sort()).toEqual(PRE_MIGRATION.minimal.sort());
  });
  it("standard is unchanged", () => {
    expect([...STANDARD_SKILLS].sort()).toEqual(PRE_MIGRATION.standard.sort());
  });
  it("lab is unchanged", () => {
    expect([...LAB_SKILLS].sort()).toEqual(PRE_MIGRATION.lab.sort());
  });
});

describe("the ladder is structural, not asserted", () => {
  it("minimal is a subset of standard", () => {
    for (const s of MINIMAL_SKILLS) expect(STANDARD_SKILLS).toContain(s);
  });

  it("because standard is built from tier:minimal plus tier:standard", () => {
    // This is the whole point of a tier being a FLOOR rather than a bucket: there
    // is no way to write "in minimal but not in standard" any more. `about-oracle`
    // broke the ladder exactly that way when the two arrays were independent.
    const minimalTier = all.filter((s) => tierOf(s.content) === "minimal").map((s) => s.name);
    const standardTier = all.filter((s) => tierOf(s.content) === "standard").map((s) => s.name);
    expect([...MINIMAL_SKILLS].sort()).toEqual(minimalTier.sort());
    expect([...STANDARD_SKILLS].sort()).toEqual([...minimalTier, ...standardTier].sort());
  });

  it("full ships everything except tier:lab", () => {
    const names = all.map((s) => s.name);
    const resolved = resolveProfile("full", names) ?? names;
    for (const s of LAB_SKILLS) expect(resolved).not.toContain(s);
    const labNames = new Set<string>([...LAB_SKILLS]);
    expect(resolved.sort()).toEqual(names.filter((n) => !labNames.has(n)).sort());
  });

  it("every skill on disk belongs to at least the lab profile", () => {
    // A skill in no profile is installable only by name. That used to be possible
    // by simply not adding it to an array; now a tier is mandatory at compile time.
    const names = all.map((s) => s.name);
    const lab = resolveProfile("lab", names) ?? names;
    expect(lab.sort()).toEqual(names.sort());
  });

  it("exposes exactly the four profiles", () => {
    expect(Object.keys(profiles).sort()).toEqual(["full", "lab", "minimal", "standard"]);
  });
});
