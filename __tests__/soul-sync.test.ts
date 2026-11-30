// soul.ts sync — the roster verb from issue #520.
//
// Every test here builds real Oracles and a real git repo in a temp dir and runs the
// script as a subprocess, because what sync must get right is filesystem truth: which
// symlinks exist, which manifests say `by: sync`, and what a second run does NOT write.
// A mock would have let the "idempotent" claim pass without ever touching a disk.
import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { tmpdir } from "os";
import { execFileSync } from "child_process";

const SOUL = join(import.meta.dir, "..", "skills", "soul", "scripts", "soul.ts");

let T: string;

function oracleFixture(name: string, skills: string[]) {
  const root = join(T, `${name}-oracle`);
  mkdirSync(join(root, "ψ/memory/resonance"), { recursive: true });
  mkdirSync(join(root, "ψ/memory/learnings"), { recursive: true });
  writeFileSync(join(root, "CLAUDE.md"), `# ${name}\n`);
  writeFileSync(join(root, `ψ/memory/resonance/${name}.md`), `# ${name} soul\n`);
  for (const s of skills) {
    mkdirSync(join(root, ".claude/skills", s), { recursive: true });
    writeFileSync(join(root, ".claude/skills", s, "SKILL.md"), `---\nname: ${s}\n---\n# ${s}\n`);
  }
  return root;
}

function guestFixture() {
  const guest = join(T, "guest");
  mkdirSync(join(guest, "ψ/teams"), { recursive: true });
  writeFileSync(join(guest, "README.md"), "x\n");
  const git = (...args: string[]) => execFileSync("git", args, { cwd: guest, stdio: "ignore" });
  git("init", "-q", ".");
  git("add", "README.md");
  git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init");
  return guest;
}

function roster(guest: string, body: string, file = "crew.yaml") {
  const p = join(guest, "ψ/teams", file);
  writeFileSync(p, body);
  return p;
}

function run(guest: string, ...args: string[]) {
  const res = Bun.spawnSync(["bun", SOUL, ...args], { cwd: guest });
  return {
    code: res.exitCode,
    out: res.stdout.toString(),
    err: res.stderr.toString(),
  };
}

const manifest = (guest: string, name: string) =>
  JSON.parse(readFileSync(join(guest, ".claude/souls", `${name}.json`), "utf8"));
const links = (guest: string) => {
  const d = join(guest, ".claude/skills");
  return existsSync(d) ? readdirSync(d).sort() : [];
};

beforeEach(() => { T = mkdtempSync(join(tmpdir(), "soul-sync-")); });
afterEach(() => { rmSync(T, { recursive: true, force: true }); });

describe("sync: the roster", () => {
  it("links every soul on the roster and records by: sync + the roster path", () => {
    oracleFixture("neo", ["a-tool", "b-tool"]);
    oracleFixture("pulse", ["pulse-board"]);
    const guest = guestFixture();
    const r = roster(guest, `members:\n  - role: builder\n    soul: ${join(T, "neo-oracle")}\n  - role: heartbeat\n    soul: ${join(T, "pulse-oracle")}\n`);

    const res = run(guest, "sync");
    expect(res.code).toBe(0);
    expect(links(guest)).toEqual(["a-tool", "b-tool", "pulse-board"]);
    for (const n of ["neo", "pulse"]) {
      expect(manifest(guest, n).by).toBe("sync");
      // realpathSync: on macOS the repo root resolves through /private, so compare
      // the canonical path rather than the string the test wrote.
      expect(manifest(guest, n).roster).toBe(realpathSync(r));
    }
  });

  it("ignores members with no soul: field — existing charters need zero edits", () => {
    oracleFixture("neo", ["a-tool"]);
    const guest = guestFixture();
    roster(guest, `members:\n  - role: worker\n    engine: claude\n  - role: builder\n    soul: ${join(T, "neo-oracle")}\n  - role: another-worker\n`);

    expect(run(guest, "sync").code).toBe(0);
    expect(links(guest)).toEqual(["a-tool"]);
    expect(readdirSync(join(guest, ".claude/souls"))).toEqual(["neo.json"]);
  });

  it("refuses a charter where no member carries a soul:", () => {
    const guest = guestFixture();
    roster(guest, "members:\n  - role: worker\n  - role: another\n");
    const res = run(guest, "sync");
    expect(res.code).not.toBe(0);
    expect(res.err).toContain("no roster found");
  });

  it("honours a member's skills: allow-list", () => {
    oracleFixture("pulse", ["pulse-board", "pulse-timeline", "pulse-extra"]);
    const guest = guestFixture();
    roster(guest, `members:\n  - role: heartbeat\n    soul: ${join(T, "pulse-oracle")}\n    skills: [pulse-board, pulse-timeline]\n`);

    expect(run(guest, "sync").code).toBe(0);
    expect(links(guest)).toEqual(["pulse-board", "pulse-timeline"]);
    expect(manifest(guest, "pulse").links).toEqual(["pulse-board", "pulse-timeline"]);
  });
});

describe("sync: --dry-run writes nothing", () => {
  it("plans all four marks and leaves the disk untouched", () => {
    oracleFixture("neo", ["a-tool"]);
    const guest = guestFixture();
    roster(guest, `members:\n  - role: builder\n    soul: ${join(T, "neo-oracle")}\n`);

    const res = run(guest, "sync", "--dry-run");
    expect(res.code).toBe(0);
    expect(res.out).toContain("+ neo");
    expect(res.out).toContain("dry-run    nothing written");
    expect(existsSync(join(guest, ".claude/skills"))).toBe(false);
    expect(existsSync(join(guest, ".claude/souls"))).toBe(false);
    expect(readFileSync(join(guest, ".git/info/exclude"), "utf8")).not.toContain("soul:");
  });
});

describe("sync: idempotent", () => {
  it("a second run on an unchanged roster rewrites no manifest and appends no exclude line", async () => {
    oracleFixture("neo", ["a-tool", "b-tool"]);
    const guest = guestFixture();
    roster(guest, `members:\n  - role: builder\n    soul: ${join(T, "neo-oracle")}\n`);

    expect(run(guest, "sync").code).toBe(0);
    const before = {
      manifest: statSync(join(guest, ".claude/souls/neo.json")).mtimeMs,
      exclude: readFileSync(join(guest, ".git/info/exclude"), "utf8"),
      date: manifest(guest, "neo").date,
    };
    await Bun.sleep(15); // a rewrite would move mtime; the point is that it does not happen
    const second = run(guest, "sync");

    expect(second.out).toContain("nothing changed");
    expect(second.out).toContain("nothing to reload");
    expect(statSync(join(guest, ".claude/souls/neo.json")).mtimeMs).toBe(before.manifest);
    expect(manifest(guest, "neo").date).toBe(before.date);
    expect(readFileSync(join(guest, ".git/info/exclude"), "utf8")).toBe(before.exclude);
  });
});

describe("sync: a soul that left the roster", () => {
  it("unlinks only souls whose manifest says by: sync", () => {
    oracleFixture("neo", ["a-tool"]);
    oracleFixture("pulse", ["pulse-board"]);
    const guest = guestFixture();
    roster(guest, `members:\n  - role: builder\n    soul: ${join(T, "neo-oracle")}\n  - role: heartbeat\n    soul: ${join(T, "pulse-oracle")}\n`);
    expect(run(guest, "sync").code).toBe(0);
    expect(links(guest)).toEqual(["a-tool", "pulse-board"]);

    roster(guest, `members:\n  - role: builder\n    soul: ${join(T, "neo-oracle")}\n`);
    const res = run(guest, "sync");
    expect(res.out).toContain("- pulse");
    expect(links(guest)).toEqual(["a-tool"]);
    expect(manifest(guest, "pulse").links).toEqual([]);
    expect(manifest(guest, "pulse").off).toBeTruthy();
  });

  it("NEVER touches a soul linked by hand with `link` (no by: field)", () => {
    oracleFixture("neo", ["a-tool"]);
    oracleFixture("hand", ["hand-tool"]);
    const guest = guestFixture();
    expect(run(guest, "link", join(T, "hand-oracle")).code).toBe(0);
    expect(manifest(guest, "hand").by).toBeUndefined();

    roster(guest, `members:\n  - role: builder\n    soul: ${join(T, "neo-oracle")}\n`);
    const res = run(guest, "sync");
    expect(res.out).toContain("! hand");
    expect(res.out).toContain("NOT touched");
    expect(links(guest)).toEqual(["a-tool", "hand-tool"]);
    expect(manifest(guest, "hand").links).toEqual(["hand-tool"]);
  });

  it("leaves a dangling or foreign symlink alone when unlinking", () => {
    oracleFixture("neo", ["a-tool"]);
    oracleFixture("pulse", ["pulse-board"]);
    const guest = guestFixture();
    roster(guest, `members:\n  - role: b\n    soul: ${join(T, "neo-oracle")}\n  - role: h\n    soul: ${join(T, "pulse-oracle")}\n`);
    expect(run(guest, "sync").code).toBe(0);

    // Repoint pulse-board at something outside the pulse oracle — `off` must refuse it.
    const dest = join(guest, ".claude/skills/pulse-board");
    rmSync(dest);
    const outside = join(T, "outside-skill");
    mkdirSync(outside, { recursive: true });
    symlinkSync(outside, dest);

    roster(guest, `members:\n  - role: b\n    soul: ${join(T, "neo-oracle")}\n`);
    const res = run(guest, "sync");
    expect(res.out).toContain("points outside");
    expect(lstatSync(dest).isSymbolicLink()).toBe(true);
    expect(existsSync(outside)).toBe(true);
  });
});

describe("sync: adopting a hand-made link", () => {
  it("says so in the plan, because ownership changes and a later sync may unlink it", () => {
    oracleFixture("neo", ["a-tool", "b-tool"]);
    const guest = guestFixture();
    expect(run(guest, "link", join(T, "neo-oracle")).code).toBe(0);
    expect(manifest(guest, "neo").by).toBeUndefined();

    roster(guest, `members:\n  - role: builder\n    soul: ${join(T, "neo-oracle")}\n`);
    const planned = run(guest, "sync", "--dry-run");
    expect(planned.out).toContain("adopts 2 hand-made link(s)");
    expect(planned.out).toContain("a sync may unlink them");
    // --dry-run still owns nothing: the manifest must still read as hand-made.
    expect(manifest(guest, "neo").by).toBeUndefined();

    // Apply, and ownership really does move — so the consequence the plan warns about
    // is the behaviour, not a scare.
    expect(run(guest, "sync").code).toBe(0);
    expect(manifest(guest, "neo").by).toBe("sync");

    // Prove the consequence: a second soul takes the roster's place, and neo — which
    // arrived as a hand-made link — is now sync's to unlink.
    oracleFixture("pulse", ["pulse-board"]);
    roster(guest, `members:\n  - role: heartbeat\n    soul: ${join(T, "pulse-oracle")}\n`);
    const after = run(guest, "sync");
    expect(after.out).toContain("- neo");
    expect(links(guest)).toEqual(["pulse-board"]);
  });

  it("does not claim an adoption when the manifest is already sync's", () => {
    oracleFixture("neo", ["a-tool"]);
    const guest = guestFixture();
    roster(guest, `members:\n  - role: builder\n    soul: ${join(T, "neo-oracle")}\n`);
    expect(run(guest, "sync").code).toBe(0);
    const again = run(guest, "sync", "--dry-run");
    expect(again.out).not.toContain("adopts");
  });
});

describe("sync: a skill-name clash", () => {
  it("roster order wins — the later soul gets read-and-follow, the earlier link stands", () => {
    oracleFixture("neo", ["shared"]);
    oracleFixture("pulse", ["shared", "pulse-board"]);
    const guest = guestFixture();
    roster(guest, `members:\n  - role: builder\n    soul: ${join(T, "neo-oracle")}\n  - role: heartbeat\n    soul: ${join(T, "pulse-oracle")}\n`);

    // The clash must be visible in the PLAN, before anything is written — otherwise
    // --dry-run would report a link it is not going to make.
    const planned = run(guest, "sync", "--dry-run");
    expect(planned.out).toContain("roster order: neo brings a skill with this name");

    expect(run(guest, "sync").code).toBe(0);
    expect(links(guest)).toEqual(["pulse-board", "shared"]);
    const target = readFileSync(join(guest, ".claude/skills/shared/SKILL.md"), "utf8");
    expect(target).toContain("name: shared");
    expect(realpathSync(join(guest, ".claude/skills/shared")))
      .toContain("neo-oracle");
    expect(manifest(guest, "pulse").read).toEqual(["shared"]);
    expect(manifest(guest, "pulse").links).toEqual(["pulse-board"]);
  });
});

describe("sync: finding the roster", () => {
  it("stops and lists when the guest has more than one roster", () => {
    oracleFixture("neo", ["a-tool"]);
    const guest = guestFixture();
    roster(guest, `members:\n  - soul: ${join(T, "neo-oracle")}\n`, "one.yaml");
    roster(guest, `members:\n  - soul: ${join(T, "neo-oracle")}\n`, "two.yaml");

    const res = run(guest, "sync");
    expect(res.code).not.toBe(0);
    expect(res.err).toContain("more than one roster");
    expect(res.err).toContain("one.yaml");
    expect(res.err).toContain("two.yaml");
    expect(existsSync(join(guest, ".claude/skills"))).toBe(false);
  });

  it("--roster wins over discovery", () => {
    oracleFixture("neo", ["a-tool"]);
    oracleFixture("pulse", ["pulse-board"]);
    const guest = guestFixture();
    roster(guest, `members:\n  - soul: ${join(T, "neo-oracle")}\n`, "one.yaml");
    roster(guest, `members:\n  - soul: ${join(T, "neo-oracle")}\n`, "two.yaml");
    const pick = join(T, "picked.yaml");
    writeFileSync(pick, `members:\n  - soul: ${join(T, "pulse-oracle")}\n`);

    expect(run(guest, "sync", "--roster", pick).code).toBe(0);
    expect(links(guest)).toEqual(["pulse-board"]);
  });

  it("falls back to the caretaker's vault subtree named in .claude/PSI_CARETAKER", () => {
    oracleFixture("neo", ["a-tool"]);
    const guest = guestFixture();
    rmSync(join(guest, "ψ/teams"), { recursive: true });
    const vault = join(T, "caretaker-oracle", "ψ/family/github.com/org/guest");
    mkdirSync(join(vault, "teams"), { recursive: true });
    writeFileSync(join(vault, "teams/crew.yaml"), `members:\n  - soul: ${join(T, "neo-oracle")}\n`);
    mkdirSync(join(guest, ".claude"), { recursive: true });
    writeFileSync(join(guest, ".claude/PSI_CARETAKER"), `oracle: caretaker\nrepo: ${join(T, "caretaker-oracle")}\nvault: ${vault}\ndate: 2026-11-30\n`);

    const res = run(guest, "sync");
    expect(res.code).toBe(0);
    expect(res.out).toContain(realpathSync(join(vault, "teams/crew.yaml")));
    expect(links(guest)).toEqual(["a-tool"]);
  });

  it("refuses a soul: that resolves to nothing, before writing anything", () => {
    const guest = guestFixture();
    roster(guest, "members:\n  - soul: definitely-not-a-real-oracle-xyz\n");
    const res = run(guest, "sync");
    expect(res.code).not.toBe(0);
    expect(res.err).toContain("definitely-not-a-real-oracle-xyz");
    expect(existsSync(join(guest, ".claude/skills"))).toBe(false);
  });
});

describe("show / link / off still behave as they did", () => {
  it("link then off leaves the repo as it started", () => {
    oracleFixture("neo", ["a-tool", "b-tool"]);
    const guest = guestFixture();

    expect(run(guest, "show", join(T, "neo-oracle")).out).toContain("+ a-tool");
    expect(existsSync(join(guest, ".claude/skills"))).toBe(false);

    expect(run(guest, "link", join(T, "neo-oracle")).code).toBe(0);
    expect(links(guest)).toEqual(["a-tool", "b-tool"]);
    expect(manifest(guest, "neo").by).toBeUndefined();

    expect(run(guest, "off", "neo").code).toBe(0);
    expect(links(guest)).toEqual([]);
  });

  it("off on an unknown name fails instead of guessing", () => {
    const guest = guestFixture();
    const res = run(guest, "off", "nobody");
    expect(res.code).not.toBe(0);
    expect(res.err).toContain("nothing was linked for nobody");
  });
});
