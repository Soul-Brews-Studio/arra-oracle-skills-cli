#!/usr/bin/env bun
// /soul — bring an Oracle's soul, skills and expertise into the current repo by LINK.
//   bun soul.ts show <oracle-root>              what the soul carries, nothing written
//   bun soul.ts link <oracle-root> [guest-root] link every skill, record it, gitignore it
//   bun soul.ts off  <name> [guest-root]        remove only the links this script made
//   bun soul.ts sync [--roster f] [--dry-run]   link every soul on a team roster, unlink those that left
// Nothing is copied and nothing real is ever removed: off deletes a path only when it is
// still a symlink pointing into the oracle it was linked from.
//
// `sync` exists because a repo tended by several Oracles was assembled by hand — one
// `link` per Oracle — and nothing recorded *who tends this repo* as one fact, so a fresh
// clone or a second machine could not rebuild it. The roster is an existing team charter
// (ψ/teams/<name>.yaml) with one new optional `soul:` field per member; members without
// it are generic workers and are ignored, so every charter already on disk keeps working
// with zero edits. See issue #520.
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, symlinkSync, unlinkSync, writeFileSync, appendFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { homedir } from "node:os";
import { execSync } from "node:child_process";

const argv = process.argv.slice(2);
const rosterFlag = argv.indexOf("--roster");
const rosterArg = rosterFlag >= 0 ? argv[rosterFlag + 1] : undefined;
const dryRun = argv.includes("--dry-run");
// Positional arguments, with the flags and --roster's value removed, so `show`/`link`/`off`
// keep taking exactly the arguments they always did.
const pos = argv.filter((x, i) => !x.startsWith("--") && !(rosterFlag >= 0 && i === rosterFlag + 1));
const [mode, a, b] = pos;

const die = (m: string, code = 1): never => { console.error(`soul: ${m}`); process.exit(code); };
const gitRoot = (dir: string) => { try { return execSync("git rev-parse --show-toplevel", { cwd: dir, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return dir; } };
const isLink = (p: string) => { try { return lstatSync(p).isSymbolicLink(); } catch { return false; } };

function oracle(rootArg: string) {
  if (!rootArg) die("usage: soul.ts show|link <oracle-root> [guest-root] · off <name> [guest-root] · sync [--roster f] [--dry-run] [guest-root]");
  const root = realpathSync(resolve(rootArg));
  if (!existsSync(join(root, "CLAUDE.md"))) die(`${root} has no CLAUDE.md — not an Oracle repo`);
  const name = basename(root).replace(/-oracle$/, "");
  const res = join(root, "ψ/memory/resonance");
  const souls = [`${name}.md`, "oracle.md"].map(f => join(res, f)).filter(existsSync);
  for (const f of ["SOUL.md", "IDENTITY.md"]) if (existsSync(join(root, f))) souls.push(join(root, f));
  const skillsDir = join(root, ".claude/skills");
  const skills = existsSync(skillsDir)
    ? readdirSync(skillsDir).filter(s => existsSync(join(skillsDir, s, "SKILL.md"))).sort()
    : [];
  const learn = join(root, "ψ/memory/learnings");
  const learnings = existsSync(learn)
    ? readdirSync(learn).filter(f => f.endsWith(".md") && f !== "session-metrics.md").sort().reverse()
    : [];
  return { root, name, souls, skillsDir, skills, learn, learnings };
}

type Oracle = ReturnType<typeof oracle>;
type Row = { skill: string; how: "link" | "already" | "read"; why: string };

function title(file: string) {
  const line = readFileSync(file, "utf8").split("\n").find(l => l.startsWith("# "));
  return line ? line.slice(2).trim() : basename(file, ".md");
}

/** What would happen to each of the Oracle's skills in this guest repo.
 *  `allow` is a roster member's optional skills: allow-list; `claimed` lets an earlier
 *  soul in the same sync run win a name clash without anything being written first. */
function rowsFor(o: Oracle, guest: string, allow?: string[], claimed?: Map<string, string>): Row[] {
  const global = join(homedir(), ".claude/skills");
  const skills = allow ? o.skills.filter(s => allow.includes(s)) : o.skills;
  const rows: Row[] = [];
  for (const s of skills) {
    const dest = join(guest, ".claude/skills", s);
    const src = join(o.skillsDir, s);
    const by = claimed?.get(s);
    if (isLink(dest) && realpathSync(dest) === realpathSync(src)) rows.push({ skill: s, how: "already", why: "linked" });
    else if (by && by !== o.name) rows.push({ skill: s, how: "read", why: `roster order: ${by} brings a skill with this name` });
    else if (existsSync(dest) || isLink(dest)) rows.push({ skill: s, how: "read", why: "this repo already has its own .claude/skills/" + s });
    else if (existsSync(join(global, s))) rows.push({ skill: s, how: "read", why: "a global ~/.claude/skills/" + s + " has the same name" });
    else rows.push({ skill: s, how: "link", why: "" });
  }
  return rows;
}

function printShow(o: Oracle, guest: string, rows: Row[]) {
  console.log(`soul       ${o.name}  ←  ${o.root}`);
  console.log(`guest      ${guest}${guest === o.root ? "  (home — nothing to link)" : ""}`);
  console.log(`\nsoul files (read these, in order)`);
  for (const f of o.souls) console.log(`  ${f}`);
  console.log(`  ${join(o.root, "CLAUDE.md")}  (identity section)`);
  console.log(`\nskills     ${rows.length}`);
  for (const r of rows) console.log(`  ${r.how === "link" ? "+" : r.how === "already" ? "=" : "~"} ${r.skill.padEnd(22)} ${r.how === "read" ? "read-and-follow: " + join(o.skillsDir, r.skill, "SKILL.md") + "  (" + r.why + ")" : r.how === "already" ? "already linked" : "link"}`);
  console.log(`\nexpertise  ${o.learnings.length} learnings in ${o.learn}`);
  for (const f of o.learnings.slice(0, 12)) console.log(`  ${f.slice(0, 10)}  ${title(join(o.learn, f))}`);
  if (o.learnings.length > 12) console.log(`  … ${o.learnings.length - 12} more — rg the folder when a topic comes up`);
}

/** Create the symlinks, the manifest and the .git/info/exclude lines.
 *  `onlyIfChanged`: skip the manifest write when nothing linked and the manifest already
 *  says exactly this — that is what makes a second `sync` on an unchanged roster a no-op. */
function applyLink(o: Oracle, guest: string, rows: Row[], extra: Record<string, unknown> = {}, onlyIfChanged = false) {
  const made: string[] = [];
  mkdirSync(join(guest, ".claude/skills"), { recursive: true });
  for (const r of rows.filter(r => r.how === "link")) {
    const dest = join(guest, ".claude/skills", r.skill);
    symlinkSync(relative(dirname(dest), join(o.skillsDir, r.skill)), dest);
    made.push(r.skill);
  }
  const manifestDir = join(guest, ".claude/souls");
  mkdirSync(manifestDir, { recursive: true });
  const manifest = join(manifestDir, `${o.name}.json`);
  const existing = existsSync(manifest) ? JSON.parse(readFileSync(manifest, "utf8")) : null;
  const prior: string[] = existing?.links ?? [];
  const links = [...new Set([...prior, ...made])].sort();
  const next: Record<string, unknown> = { name: o.name, root: o.root, links, read: rows.filter(r => r.how === "read").map(r => r.skill), ...extra };
  let wrote = true;
  const same = (x: Record<string, unknown> | null) => {
    if (!x) return false;
    const { date, off, ...rest } = x;
    return JSON.stringify(rest) === JSON.stringify(next);
  };
  if (onlyIfChanged && made.length === 0 && same(existing)) wrote = false;
  else writeFileSync(manifest, JSON.stringify({ ...next, date: new Date().toISOString() }, null, 2) + "\n");

  // Links are machine-local: exclude them in .git/info/exclude, never in the tracked .gitignore.
  let gi = "";
  try { gi = resolve(guest, execSync("git rev-parse --git-path info/exclude", { cwd: guest }).toString().trim()); } catch { /* not a git repo */ }
  let want: string[] = [];
  if (gi) {
    mkdirSync(dirname(gi), { recursive: true });
    const have = existsSync(gi) ? readFileSync(gi, "utf8").split("\n") : [];
    want = ["/.claude/souls/", ...links.map(s => `/.claude/skills/${s}`)].filter(l => !have.includes(l));
    if (want.length) appendFileSync(gi, (have.length && have[have.length - 1] !== "" ? "\n" : "") + `# soul: ${o.name} (links, machine-local)\n` + want.join("\n") + "\n");
  }
  let leak = "";
  try { leak = execSync(`git ls-files -- .claude/skills .claude/souls`, { cwd: guest }).toString().trim(); } catch { /* not a git repo */ }
  return { made, links, manifest, gi, want, leak, wrote };
}

function applyOff(name: string, guest: string) {
  const manifest = join(guest, ".claude/souls", `${name}.json`);
  if (!existsSync(manifest)) die(`no ${manifest} — nothing was linked for ${name}`);
  const m = JSON.parse(readFileSync(manifest, "utf8"));
  let removed = 0;
  const skipped: string[] = [];
  for (const s of m.links as string[]) {
    const dest = join(guest, ".claude/skills", s);
    if (!isLink(dest)) { skipped.push(`  skip ${s} — not a symlink any more`); continue; }
    const target = resolve(dirname(dest), readlinkSync(dest));
    if (!target.startsWith(m.root + "/")) { skipped.push(`  skip ${s} — points outside ${m.root}`); continue; }
    unlinkSync(dest); removed++;
  }
  writeFileSync(manifest, JSON.stringify({ ...m, links: [], off: new Date().toISOString() }, null, 2) + "\n");
  return { removed, skipped, manifest };
}

// ── roster ────────────────────────────────────────────────────────────────────
type Member = { role: string; soul: string; skills?: string[] };

/** A charter's members that name a `soul:`. Everything else on the charter is left alone. */
function readRoster(file: string): Member[] {
  let y: unknown;
  try { y = Bun.YAML.parse(readFileSync(file, "utf8")); } catch (e) { die(`${file} is not readable YAML: ${(e as Error).message}`); }
  const members = (y as { members?: unknown })?.members;
  if (!Array.isArray(members)) return [];
  return members
    .filter((m): m is Record<string, unknown> => !!m && typeof m === "object" && typeof (m as Record<string, unknown>).soul === "string" && !!String((m as Record<string, unknown>).soul).trim())
    .map(m => ({
      role: String(m.role ?? ""),
      soul: String(m.soul).trim(),
      skills: Array.isArray(m.skills) ? (m.skills as unknown[]).map(String) : undefined,
    }));
}

/** Charters with at least one `soul:` member, in lookup order: the guest repo's own
 *  ψ/teams, then the caretaker's vault subtree and repo (from .claude/PSI_CARETAKER).
 *  The first place that has any wins — more than one there is ambiguous, not a merge. */
function findRosters(guest: string): string[] {
  const dirs = [join(guest, "ψ/teams")];
  const caretaker = join(guest, ".claude/PSI_CARETAKER");
  if (existsSync(caretaker)) {
    const txt = readFileSync(caretaker, "utf8");
    const vault = txt.match(/^vault:\s*(.+)$/m)?.[1]?.trim();
    const repo = txt.match(/^repo:\s*(.+)$/m)?.[1]?.trim();
    if (vault) dirs.push(join(vault, "teams"));
    if (repo) dirs.push(join(repo, "ψ/teams"));
  }
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    const hits = readdirSync(dir)
      .filter(f => f.endsWith(".yaml") || f.endsWith(".yml"))
      .map(f => join(dir, f))
      .filter(f => readRoster(f).length > 0)
      .sort();
    if (hits.length) return hits;
  }
  return [];
}

/** A roster's `soul:` is a path or a name for `maw locate` — resolved exactly like
 *  /soul step 1. Ambiguous means list the candidates and stop; never pick one. */
function resolveSoul(ref: string): string {
  if (existsSync(ref)) return realpathSync(resolve(ref));
  let out = "";
  try {
    out = execSync(`maw locate ${JSON.stringify(ref)} --path`, { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
  } catch (e) {
    const err = [(e as { stdout?: Buffer }).stdout?.toString() ?? "", (e as { stderr?: Buffer }).stderr?.toString() ?? ""].join("").trim();
    die(`soul "${ref}" did not resolve${err ? ":\n" + err : " — no such path, and maw locate found nothing"}`);
  }
  const lines = out.split("\n").map(l => l.trim()).filter(Boolean);
  if (lines.length !== 1) die(`soul "${ref}" is ambiguous — maw locate returned:\n${out}\npick one and put its path in the roster`);
  if (!existsSync(lines[0])) die(`soul "${ref}" resolved to ${lines[0]}, which does not exist`);
  return realpathSync(lines[0]);
}

// ── modes ─────────────────────────────────────────────────────────────────────
if (mode === "show" || mode === "link") {
  const o = oracle(a);
  const guest = gitRoot(resolve(b ?? process.cwd()));
  const rows = rowsFor(o, guest);
  printShow(o, guest, rows);
  if (mode === "show" || guest === o.root) process.exit(0);
  const r = applyLink(o, guest, rows);
  console.log(`\nlinked     ${r.made.length} new · ${r.links.length} total · manifest ${r.manifest}`);
  console.log(`exclude    ${r.gi ? (r.want.length ? r.want.length + " line(s) added to " + r.gi : "already covered in " + r.gi) : "not a git repo — nothing excluded"}${r.leak ? "  ⚠ TRACKED already: " + r.leak.replace(/\n/g, " ") : ""}`);
  console.log(`next       run /reload-plugins so the linked skills appear`);
  process.exit(0);
}

if (mode === "off") {
  if (!a) die("usage: soul.ts off <name> [guest-root]");
  const guest = gitRoot(resolve(b ?? process.cwd()));
  const r = applyOff(a, guest);
  for (const l of r.skipped) console.log(l);
  console.log(`off        ${r.removed} link(s) removed for ${a} · exclude lines kept · run /reload-plugins`);
  process.exit(0);
}

if (mode === "sync") {
  const guest = gitRoot(resolve(a ?? process.cwd()));
  let roster = rosterArg;
  if (!roster) {
    const found = findRosters(guest);
    if (found.length === 0) die(`no roster found — looked in ${join(guest, "ψ/teams")}${existsSync(join(guest, ".claude/PSI_CARETAKER")) ? " and the caretaker's teams/" : ""}. A roster is a team charter with at least one member carrying a soul: field; pass one with --roster.`);
    if (found.length > 1) die(`more than one roster found — pass one with --roster:\n${found.map(f => "  " + f).join("\n")}`);
    roster = found[0];
  }
  if (!existsSync(resolve(roster))) die(`no such roster: ${resolve(roster)}`);
  // realpath, not resolve: the manifest's `roster` field is compared byte-for-byte on the
  // next run, so reaching the same charter through a symlinked path must not look like a
  // different roster and rewrite every manifest.
  roster = realpathSync(resolve(roster));
  const members = readRoster(roster);
  if (!members.length) die(`${roster} has no member with a soul: field — nothing to sync`);

  // Desired, in roster order: that order is what settles a skill-name clash.
  const claimed = new Map<string, string>();
  const plan = members.map(m => {
    const o = oracle(resolveSoul(m.soul));
    const rows = rowsFor(o, guest, m.skills, claimed);
    for (const r of rows) if (r.how !== "read") claimed.set(r.skill, o.name);
    // A soul already linked BY HAND that now appears on a roster is adopted: sync writes
    // by:"sync" over its manifest, and from then on a later sync may unlink it. That is a
    // change of ownership, so it has to be visible in the plan and not only in the file.
    const prior = join(guest, ".claude/souls", `${o.name}.json`);
    let adopts = 0;
    if (existsSync(prior)) {
      const pm = JSON.parse(readFileSync(prior, "utf8"));
      if (pm.by !== "sync") adopts = (pm.links ?? []).length;
    }
    return { member: m, o, rows, adopts };
  });
  const desired = new Set(plan.map(p => p.o.name));

  // Current: every manifest this guest has. Only the ones sync made may be unlinked.
  const soulsDir = join(guest, ".claude/souls");
  const current = existsSync(soulsDir)
    ? readdirSync(soulsDir).filter(f => f.endsWith(".json")).sort().map(f => {
        const m = JSON.parse(readFileSync(join(soulsDir, f), "utf8"));
        return { name: String(m.name ?? basename(f, ".json")), by: m.by as string | undefined, links: (m.links ?? []) as string[] };
      })
    : [];
  const gone = current.filter(c => !desired.has(c.name) && c.links.length > 0);

  console.log(`roster     ${roster}  (${members.length} soul${members.length === 1 ? "" : "s"})`);
  console.log(`guest      ${guest}`);
  console.log(`\nplan`);
  for (const p of plan) {
    const link = p.rows.filter(r => r.how === "link").length;
    const already = p.rows.filter(r => r.how === "already").length;
    const read = p.rows.filter(r => r.how === "read");
    const mark = link ? "+" : "=";
    console.log(`  ${mark} ${p.o.name.padEnd(16)} ${String(link).padStart(3)} link · ${String(already).padStart(3)} keep · ${String(read.length).padStart(3)} read-and-follow${p.member.role ? "   (" + p.member.role + ")" : ""}${p.member.skills ? "   allow-list: " + p.member.skills.join(",") : ""}`);
    if (p.adopts) console.log(`    @ adopts ${p.adopts} hand-made link(s) — after this, a sync may unlink them`);
    for (const r of read) console.log(`    ~ ${r.skill.padEnd(22)} ${r.why}`);
  }
  for (const c of gone) {
    if (c.by === "sync") console.log(`  - ${c.name.padEnd(16)} ${String(c.links.length).padStart(3)} unlink — left the roster, linked by sync`);
    else console.log(`  ! ${c.name.padEnd(16)} ${String(c.links.length).padStart(3)} kept — linked by hand (no by: sync), NOT touched`);
  }
  if (!plan.some(p => p.rows.some(r => r.how === "link")) && !gone.some(c => c.by === "sync")) console.log(`  (nothing to do — already in sync)`);

  if (dryRun) { console.log(`\ndry-run    nothing written`); process.exit(0); }

  console.log(``);
  let wrote = 0;
  for (const p of plan) {
    const r = applyLink(p.o, guest, p.rows, { by: "sync", roster }, true);
    if (r.wrote || r.made.length) wrote++;
    console.log(`linked     ${p.o.name.padEnd(16)} ${r.made.length} new · ${r.links.length} total${r.wrote ? "" : " · manifest unchanged"}${r.want.length ? " · " + r.want.length + " exclude line(s)" : ""}${r.leak ? "  ⚠ TRACKED already: " + r.leak.replace(/\n/g, " ") : ""}`);
  }
  for (const c of gone.filter(c => c.by === "sync")) {
    const r = applyOff(c.name, guest);
    wrote++;
    for (const l of r.skipped) console.log(l);
    console.log(`off        ${c.name.padEnd(16)} ${r.removed} link(s) removed`);
  }
  console.log(`\nsync       ${plan.length} soul(s) on the roster · ${wrote === 0 ? "nothing changed" : wrote + " manifest(s) written"}`);
  console.log(`next       ${wrote === 0 ? "nothing to reload" : "run /reload-plugins so the linked skills appear"}`);
  process.exit(0);
}

die("usage: soul.ts show|link <oracle-root> [guest-root] · off <name> [guest-root] · sync [--roster f] [--dry-run] [guest-root]");
