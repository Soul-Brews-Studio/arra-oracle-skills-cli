// `~/.codeium` is Codeium's directory, shared by the Windsurf editor, the Codeium editor
// plugins, and anything that writes an MCP config. Detecting Windsurf by the bare
// `~/.codeium/windsurf` is therefore the same false positive #546 fixed for Gemini CLI.
//
// Measured on this machine: `~/.codeium/windsurf/` contains exactly one file,
// `mcp_config.json`, 278 bytes, written 2026-10-17 11:58 — the same minute as
// `~/.gemini/settings.json` and `~/.copilot/mcp-config.json.rea.backup`, so one MCP
// installer made all three. Windsurf itself is not installed: no app bundle, no binary.
import { describe, expect, it } from "bun:test";
import { homedir } from "os";
import { join } from "path";
import { readFileSync } from "fs";
import { agents, windsurfInstalled } from "../src/cli/agents.js";

const home = homedir();
const noBinaries = () => false;
const nothingExists = () => false;

describe("windsurfInstalled", () => {
  it("is false when the only thing in ~/.codeium/windsurf is an MCP config", () => {
    expect(
      windsurfInstalled({
        hasBinary: noBinaries,
        exists: nothingExists,
        read: () => ["mcp_config.json", "mcp_config.json.rea.backup"],
      }),
    ).toBe(false);
  });

  it("is false when the directory does not exist at all", () => {
    expect(
      windsurfInstalled({
        hasBinary: noBinaries,
        exists: nothingExists,
        read: () => {
          throw new Error("ENOENT");
        },
      }),
    ).toBe(false);
  });

  it("is true as soon as the directory holds anything else", () => {
    // A shape test, not a list of names Windsurf is supposed to create — naming those
    // would be the same guessing that produced the zed, kilo and antigravity bugs.
    for (const entry of ["cascade", "database", "logs", "settings.json"]) {
      expect(
        windsurfInstalled({ hasBinary: noBinaries, exists: nothingExists, read: () => ["mcp_config.json", entry] }),
        entry,
      ).toBe(true);
    }
  });

  it("is true for the app bundle in either Applications folder, and for the binary", () => {
    for (const app of ["/Applications/Windsurf.app", join(home, "Applications/Windsurf.app")]) {
      expect(windsurfInstalled({ hasBinary: noBinaries, exists: (p) => p === app, read: () => [] }), app).toBe(true);
    }
    expect(windsurfInstalled({ hasBinary: (b) => b === "windsurf", exists: nothingExists, read: () => [] })).toBe(true);
  });

  it("asks for no binary other than windsurf", () => {
    const asked: string[] = [];
    windsurfInstalled({ hasBinary: (b) => (asked.push(b), false), exists: nothingExists, read: () => [] });
    expect(asked).toEqual(["windsurf"]);
  });
});

describe("the windsurf agent entry", () => {
  it("detects through windsurfInstalled, not the bare directory", () => {
    const src = readFileSync(join(import.meta.dir, "../src/cli/agents.ts"), "utf8");
    expect(src).not.toContain("detectInstalled: () => existsSync(join(home, '.codeium/windsurf')),");
    expect(src).toContain("detectInstalled: () => windsurfInstalled(),");
  });

  it("keeps writing to Windsurf's own paths — the destination was never the bug", () => {
    expect(agents.windsurf.globalSkillsDir).toBe(join(home, ".codeium/windsurf/skills"));
    expect(agents.windsurf.skillsDir).toBe(".windsurf/skills");
  });
});
