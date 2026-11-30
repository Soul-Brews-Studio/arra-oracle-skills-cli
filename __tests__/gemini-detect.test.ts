// `~/.gemini` is Google's shared home, not the Gemini CLI's marker (#506's shape).
//
// Antigravity creates ~/.gemini/antigravity-acp, ~/.gemini/antigravity-cli and
// ~/.gemini/config. Detecting Gemini CLI by the bare directory therefore reports it
// installed on any machine that has Antigravity — and a plain `install -g` then writes
// a skills dir and TOML command stubs for an agent that is not on the box, with no error.
//
// geminiCliInstalled takes its probes as arguments precisely so this is testable without
// installing or uninstalling anything: the real failure was environmental, and a test
// that could only observe the test runner's own machine would not have caught it.
import { describe, expect, it } from "bun:test";
import { homedir } from "os";
import { join } from "path";
import { readFileSync } from "fs";
import { agents, geminiCliInstalled } from "../src/cli/agents.js";

const home = homedir();
const g = (p: string) => join(home, ".gemini", p);

/** A fake filesystem: only the listed paths exist. */
const fs = (...present: string[]) => (p: string) => present.includes(p);
const noBinaries = () => false;

describe("geminiCliInstalled", () => {
  it("is false when only Antigravity's directories are there", () => {
    expect(
      geminiCliInstalled({
        hasBinary: noBinaries,
        exists: fs(join(home, ".gemini"), g("antigravity-acp"), g("antigravity-cli"), g("config")),
      }),
    ).toBe(false);
  });

  it("is false for the bare ~/.gemini directory", () => {
    expect(geminiCliInstalled({ hasBinary: noBinaries, exists: fs(join(home, ".gemini")) })).toBe(false);
  });

  it("is false for settings.json alone — that file is shared, and third parties write it", () => {
    // The real one on this machine is 278 bytes containing nothing but `mcpServers`.
    expect(geminiCliInstalled({ hasBinary: noBinaries, exists: fs(g("settings.json")) })).toBe(false);
  });

  it("is true when the gemini binary is on PATH", () => {
    expect(geminiCliInstalled({ hasBinary: (b) => b === "gemini", exists: fs() })).toBe(true);
  });

  it("is true for each file only the CLI itself writes", () => {
    for (const marker of ["oauth_creds.json", "google_accounts.json", "tmp"]) {
      expect(geminiCliInstalled({ hasBinary: noBinaries, exists: fs(g(marker)) }), marker).toBe(true);
    }
  });

  it("does not ask for a binary other than gemini", () => {
    const asked: string[] = [];
    geminiCliInstalled({ hasBinary: (b) => (asked.push(b), false), exists: fs() });
    expect(asked).toEqual(["gemini"]);
  });
});

describe("the gemini agent entry", () => {
  it("detects through geminiCliInstalled, not the bare directory", () => {
    const src = readFileSync(join(import.meta.dir, "../src/cli/agents.ts"), "utf8");
    // The exact expression that caused the false positive must not come back.
    expect(src).not.toContain("detectInstalled: () => existsSync(join(home, '.gemini')),");
    expect(src).toContain("detectInstalled: () => geminiCliInstalled(),");
  });

  it("still writes to Gemini CLI's own paths when it IS installed", () => {
    // Detection was the bug; the destinations were right and must not drift.
    expect(agents.gemini.globalSkillsDir).toBe(join(home, ".gemini/skills"));
    expect(agents.gemini.globalCommandsDir).toBe(join(home, ".gemini/commands"));
    expect(agents.gemini.skillsDir).toBe(".gemini/skills");
    expect(agents.gemini.commandFormat).toBe("toml");
    // And they must stay distinct from Antigravity's, which share the same dot-dir.
    expect(agents.antigravity.globalSkillsDir).toBe(join(home, ".gemini/config/skills"));
    expect(agents.gemini.globalSkillsDir).not.toBe(agents.antigravity.globalSkillsDir);
  });
});
