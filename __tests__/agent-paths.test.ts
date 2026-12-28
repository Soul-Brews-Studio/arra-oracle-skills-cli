import { describe, expect, it } from "bun:test";
import { readFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { agents } from "../src/cli/agents.js";
import { AGENTS_SKILLS_DIR } from "../src/cli/skill-lock.js";
import { claudeConfigDir } from "../src/cli/claude-config-dir.js";

const home = homedir();

/**
 * Every global skills directory we write to, pinned to a literal.
 *
 * This is not a restatement of agents.ts — it is the record of a measurement
 * (2026-11-30, docs/AGENT-PATHS.md). Each path was checked against the agent's
 * own documentation or its own binary, not against another installer's guess.
 * A diff here means someone changed a destination without re-measuring it, which
 * is how `install -g` ends up writing a directory nothing ever opens (#506).
 */
const EXPECTED: Record<string, string> = {
  opencode: join(home, ".config/opencode/skills"),
  "claude-code": join(claudeConfigDir(), "skills"),
  codex: join(home, ".codex/skills"),
  cursor: join(home, ".cursor/skills"),
  amp: AGENTS_SKILLS_DIR,
  kilo: join(home, ".kilo/skills"),
  roo: join(home, ".roo/skills"),
  goose: join(home, ".config/goose/skills"),
  gemini: join(home, ".gemini/skills"),
  antigravity: join(home, ".gemini/config/skills"),
  copilot: join(home, ".copilot/skills"),
  openclaw: join(home, ".openclaw/skills"),
  droid: join(home, ".factory/skills"),
  windsurf: join(home, ".codeium/windsurf/skills"),
  cline: join(home, ".cline/skills"),
  aider: join(home, ".aider/skills"),
  continue: join(home, ".continue/skills"),
  zed: AGENTS_SKILLS_DIR,
  grok: join(home, ".grok/skills"),
  rovo: join(home, ".rovo/skills"),
  thclaws: join(home, ".config/thclaws/skills"),
};

describe("agent global skills destinations", () => {
  it("covers every agent in the registry, with nothing extra", () => {
    // hermes is excluded: its path depends on which profiles exist on the machine,
    // so a literal would assert the test runner's install, not our choice.
    // __tests__/hermes-agent.test.ts owns that one.
    const registry = Object.keys(agents).filter((n) => n !== "hermes").sort();
    expect(registry).toEqual(Object.keys(EXPECTED).sort());
  });

  it("writes each agent where that agent actually reads", () => {
    for (const [name, expected] of Object.entries(EXPECTED)) {
      expect(agents[name as keyof typeof agents].globalSkillsDir).toBe(expected);
    }
  });

  it("routes the AGENTS.md-convention agents to the shared store, not a private dir", () => {
    // Zed loads skills from ~/.agents/skills and the worktree's .agents/skills and
    // NOWHERE else (zed.dev/docs/ai/skills). Amp reads the same convention. A private
    // ~/.zed/skills or ~/.amp/skills would be written and never read.
    for (const name of ["amp", "zed"] as const) {
      expect(agents[name].globalSkillsDir).toBe(AGENTS_SKILLS_DIR);
      expect(agents[name].skillsDir).toBe(".agents/skills");
    }
  });

  it("uses the .agents/ project convention for every agent that documents it", () => {
    // Antigravity 2.3.1 ships its own docs as builtin skills; migrate-workflows/SKILL.md
    // names `<workspace>/.agents/skills/<name>/SKILL.md` for workspace scope and
    // `~/.gemini/config/skills/<name>/SKILL.md` for global. We had `.agent/skills`
    // (singular) and `~/.gemini/antigravity/skills`, a directory that does not exist on
    // a machine with Antigravity installed.
    expect(agents.antigravity.skillsDir).toBe(".agents/skills");
    expect(agents.antigravity.globalSkillsDir).toBe(join(home, ".gemini/config/skills"));
    // Detection must test a path the app really creates. `~/.gemini/antigravity` is not
    // one: the app's own directories are antigravity-acp and antigravity-cli.
    expect(readFileSync(join(import.meta.dir, "../src/cli/agents.ts"), "utf8"))
      .not.toContain("join(home, '.gemini/antigravity')");
  });

  it("keeps Rovo opt-in and uses the shared project directory", () => {
    expect(agents.rovo.federated).toBe(true);
    expect(agents.rovo.skillsDir).toBe(".agents/skills");
  });

  it("keeps project scope out of the shared global store", () => {
    // A relative skillsDir is resolved against the repo being installed into; an
    // absolute one would escape the project and write to the user's home.
    for (const [name, config] of Object.entries(agents)) {
      expect(config.skillsDir.startsWith("/"), `${name} skillsDir is absolute`).toBe(false);
    }
  });
});
