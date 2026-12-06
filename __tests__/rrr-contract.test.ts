import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "fs";
import { join } from "path";

const skillDir = join(process.cwd(), "skills", "rrr");
const skill = readFileSync(join(skillDir, "SKILL.md"), "utf8");
const hosts = readFileSync(join(skillDir, "HOSTS.md"), "utf8");
const template = readFileSync(join(skillDir, "TEMPLATE.md"), "utf8");

/**
 * These assertions parse STRUCTURE (the router table, the argument-hint, the retired-flag
 * table) instead of pinning prose. The previous version asserted exact sentences and an
 * exact filename list, so adding one mode and one script on 2026-12-06 turned it red
 * without any behaviour regressing. Wording is free to change here; the contract is not.
 */

/** Flags named in `argument-hint`, e.g. `[--bg] [--relic]` → ["--bg", "--relic"]. */
function hintFlags(): string[] {
  const hint = skill.match(/^argument-hint:.*$/m)?.[0] ?? "";
  return [...hint.matchAll(/--[a-z][a-z-]*/g)].map((m) => m[0]).sort();
}

/** Rows of a markdown table whose first column is a `--flag` (or several). */
function flagRows(section: string): { flags: string[]; rest: string }[] {
  return section
    .split("\n")
    .filter((l) => l.trimStart().startsWith("|") && l.includes("--"))
    .map((l) => l.split("|").filter((c) => c.trim() !== ""))
    .filter((cells) => cells.length >= 2 && /`--[a-z]/.test(cells[0]))
    .map((cells) => ({
      flags: [...cells[0].matchAll(/--[a-z][a-z-]*/g)].map((m) => m[0]),
      rest: cells.slice(1).join(" | "),
    }));
}

function section(heading: string): string {
  const start = skill.indexOf(heading);
  if (start < 0) return "";
  const next = skill.indexOf("\n## ", start + heading.length);
  return skill.slice(start, next < 0 ? undefined : next);
}

const router = section("## Mode router");
const retired = section("### Retired flags");

describe("rrr mode router", () => {
  it("offers exactly one background mode plus the relic modifier, and defaults to no flag", () => {
    expect(hintFlags()).toEqual(["--bg", "--relic"]);
    expect(router).toContain("/rrr ");
    expect(router).toContain("--bg");
    // the default is the no-flag path, stated as such
    expect(router).toMatch(/\*\(none\)\*|no flag/i);
  });

  it("keeps the argument-hint and the router table in agreement", () => {
    const declared = new Set(flagRows(router).flatMap((r) => r.flags));
    for (const flag of hintFlags()) expect([...declared]).toContain(flag);
  });

  it("names no mechanism in a flag — the host chooses the writer", () => {
    // '--fork' must not be a live mode: forking is a WriterPlan step, not a human choice.
    expect(hintFlags()).not.toContain("--fork");
    expect(hosts).toContain("WriterPlan");
    for (const kind of ["fork", "fresh", "inline"]) expect(hosts).toContain(kind);
    expect(hosts).toMatch(/step down/i);
  });

  it("routes every retired flag, so none can fall through to the default silently", () => {
    const rows = flagRows(retired);
    expect(rows.length).toBeGreaterThanOrEqual(4);
    const routed = new Set(rows.flatMap((r) => r.flags));
    // every flag ever documented as a mode is accounted for
    for (const flag of ["--fg", "--fork", "--light", "--combo", "--quick", "--detail", "--deep", "--teammate"]) {
      expect([...routed]).toContain(flag);
    }
    // each row either names a replacement or says it stops; none is silent except --fg,
    // which only ever meant the default
    for (const row of rows) {
      if (row.flags.length === 1 && row.flags[0] === "--fg") continue;
      expect(row.rest).toMatch(/\/rrr|stop/i);
    }
    expect(retired).toMatch(/never (quietly )?fall through|never reaches the default/i);
  });

  it("keeps retired flags out of the live surface", () => {
    for (const flag of ["--combo", "--light"]) {
      expect(hintFlags()).not.toContain(flag);
      // they may be named in the retired table, but nowhere else in the skill pack
      expect(hosts.includes(flag)).toBe(false);
      expect(template.includes(flag)).toBe(false);
    }
  });
});

describe("rrr evidence rules", () => {
  it("mines in exactly one mode", () => {
    // read it off the router table's own "mines" column rather than a sentence
    const rows = router.split("\n").filter((l) => l.startsWith("|") && !l.includes("---"));
    const header = rows[0].toLowerCase();
    const minesCol = header.split("|").findIndex((c) => c.includes("mines"));
    expect(minesCol).toBeGreaterThan(0);
    const yes = rows.slice(1).filter((r) => /^\s*yes/i.test(r.split("|")[minesCol] ?? ""));
    expect(yes.length).toBeGreaterThanOrEqual(1);
    expect(yes.every((r) => r.includes("--bg") || r.includes("--relic"))).toBe(true);
    expect(rows.slice(1).some((r) => r.includes("*(none)*") && /^\s*no/i.test(r.split("|")[minesCol] ?? ""))).toBe(true);
    expect(hosts).toMatch(/only for `\/rrr --bg`/);
  });

  it("bans estimated timestamps, tilde or not", () => {
    expect(skill).toContain("A tilde does not license a guess");
    expect(skill).toContain("Never interpolate a row time between two beats");
  });

  it("guards a thin timeline with thresholds, not vibes", () => {
    expect(skill).toMatch(/Thin-timeline guard/);
    expect(skill).toMatch(/3 rows|three rows|Fewer than 3/i);
    expect(skill).toMatch(/15 minutes/);
    expect(skill).toMatch(/one row per user request/i);
  });

  it("requires the parent to sign off on a background writer's draft", () => {
    expect(skill).toMatch(/counts? timeline rows against user requests/i);
    expect(skill).toMatch(/parent signs off|parent opens the retro/i);
    // a file that is not at the destination is a failed run, not a saved retro
    expect(skill + hosts).toMatch(/not (at|reached) the destination|staged elsewhere|could not write/i);
  });

  it("keeps one background unit per run", () => {
    const flat = skill.replace(/\s+/g, " ");   // prose wraps; the rule does not
    expect(flat).toMatch(/writer is the background unit|background unit is the writer/i);
    expect(flat).toMatch(/never spawns a detached job/);
  });

  it("requires the writer to be granted the resolved vault, because psi may be a symlink", () => {
    // Measured 2026-12-06: without this the first forked retro could not write its output.
    // Assert it inside the fenced command, not anywhere in the file — a prose bullet
    // mentioning the flag satisfied a looser check while the recipe itself lacked it.
    const fences = [...hosts.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]);
    const forkRecipes = fences.filter((f) => f.includes("--fork-session"));
    expect(forkRecipes.length).toBeGreaterThan(0);
    for (const recipe of forkRecipes) {
      expect(recipe).toContain("--add-dir");
      expect(recipe).toContain("PSI_RESOLVED");
    }
  });
});

describe("rrr host neutrality", () => {
  it("keeps host-specific sources behind adapters", () => {
    expect(skill).toContain("HOSTS.md");
    for (const h of ["## Claude Code adapter", "## Codex adapter", "## Unknown hosts", "SessionEvidence", "SessionClock"]) {
      expect(hosts).toContain(h);
    }
    expect(hosts).toContain("evidence: none");
  });

  it("carries no host paths, schema, vendor models or team workflows in the shared flow", () => {
    expect(skill).not.toContain(".claude/projects");
    expect(skill).not.toContain(".jsonl");
    expect(skill).not.toMatch(/model:\s*["']?(sonnet|opus|haiku)/i);
    expect(skill).toContain("Do not create coordinated teams or multi-agent analysis trees");
  });

  it("documents an explicit fallback when background execution is unavailable", () => {
    expect(skill).toMatch(/background writer cannot be started|background execution is unavailable/i);
    expect(hosts).toContain("All fallbacks are explicit");
  });

  it("ships every script it names, and names every script it ships", () => {
    const onDisk = readdirSync(join(skillDir, "scripts")).filter((f) => f.endsWith(".py")).sort();
    const named = [...(skill + hosts).matchAll(/[a-z0-9_-]+\.py/g)].map((m) => m[0]);
    for (const f of onDisk) expect(named).toContain(f);
    for (const f of new Set(named)) expect(existsSync(join(skillDir, "scripts", f))).toBe(true);
  });
});

describe("rrr retrospective shape", () => {
  it("uses the complete gist-inspired structure", () => {
    expect(skill).toContain("[TEMPLATE.md](TEMPLATE.md)");
    for (const heading of [
      "## Technical Details",
      "### Architecture Decisions",
      "## 📝 AI Diary",
      "## What Went Well",
      "## What Could Improve",
      "## Blockers & Resolutions",
      "## 💭 Honest Feedback",
      "## Lessons Learned",
      "## Next Steps",
      "## Related Resources",
      "## 🔍 Self-Audit",
    ]) expect(template).toContain(heading);
  });

  it("keeps the validation checklist a silent gate, not a written section", () => {
    const fence = template.split("```markdown")[1]?.split("```")[0] ?? "";
    expect(fence).toContain("## 🔍 Self-Audit");
    expect(fence).not.toContain("Validation Checklist");
    expect(template).toContain("## Validation gate");
    expect(template).toMatch(/do not (copy|write)/i);
    expect(skill).toContain("validation gate");
    expect(skill).toContain("never write the checklist");
  });

  it("stays under the 500-line soft limit the compiler warns at", () => {
    expect(skill.split("\n").length).toBeLessThan(500);
  });
});
