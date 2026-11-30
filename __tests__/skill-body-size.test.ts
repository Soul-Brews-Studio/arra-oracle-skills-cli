import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "fs";
import { join } from "path";

const ROOT = process.cwd();
const SHELF = join(ROOT, "skills");
const VAULT = join(ROOT, "src", "skills");
const MAX = 500;

function skillDirs(root: string): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("."))
    .map((d) => join(root, d.name))
    .filter((d) => existsSync(join(d, "SKILL.md")));
}

const all = [...skillDirs(SHELF), ...skillDirs(VAULT)];

describe("SKILL.md body size", () => {
  it("finds skills to check", () => {
    expect(all.length).toBeGreaterThan(20);
  });

  it(`keeps every SKILL.md under ${MAX} lines, in both roots`, () => {
    // The body is progressive-disclosure level 2: it loads in full the moment the
    // skill triggers, so detail that only one branch needs is paid for by every
    // branch. scripts/compile.ts is the enforcement point; this is the regression
    // test for it, and it covers the vault too.
    const over = all
      .map((d) => [d, readFileSync(join(d, "SKILL.md"), "utf8").split("\n").length] as const)
      .filter(([, n]) => n > MAX)
      .map(([d, n]) => `${d.replace(ROOT + "/", "")} = ${n}`);
    expect(over).toEqual([]);
  });
});

describe("a split skill keeps its behaviour visible", () => {
  // Moving a block to references/ must not change what the skill is described as
  // doing. The README type column is derived by scanning for subagent markers; a
  // SKILL.md-only scan retyped `learn` from `skill + subagent` to `skill` the moment
  // its agent prompts moved out, i.e. the README said the skill whose whole purpose
  // is fanning out to subagents spawns none.
  const SUBAGENT = /subagent_type\s*[=:]|Task\s+tool.*subagent|launch\s+\d+\s+.*agent/i;

  it("learn's subagent markers live only in references/, so the scan must read them", () => {
    const body = readFileSync(join(SHELF, "learn", "SKILL.md"), "utf8");
    expect(SUBAGENT.test(body)).toBe(false);
    const refs = readdirSync(join(SHELF, "learn", "references"))
      .filter((f) => f.endsWith(".md"))
      .map((f) => readFileSync(join(SHELF, "learn", "references", f), "utf8"));
    expect(refs.some((r) => SUBAGENT.test(r))).toBe(true);
  });

  it("and the generated README still types it as skill + subagent", () => {
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    const row = readme.split("\n").find((l) => l.includes("**learn**"));
    expect(row).toBeDefined();
    expect(row).toContain("skill + subagent");
  });

  it("every reference file is reachable from its SKILL.md", () => {
    // An unreferenced bundled file never loads — the content is on disk and dead.
    for (const dir of all) {
      const refs = join(dir, "references");
      if (!existsSync(refs)) continue;
      const body = readFileSync(join(dir, "SKILL.md"), "utf8");
      for (const f of readdirSync(refs).filter((n) => n.endsWith(".md"))) {
        expect(body.includes(f), `${dir.replace(ROOT + "/", "")} never links references/${f}`).toBe(true);
      }
    }
  });
});
