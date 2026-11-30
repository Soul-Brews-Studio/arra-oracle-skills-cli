#!/usr/bin/env python3
"""Move a block of SKILL.md into references/<file>.md and leave a pointer.

Progressive disclosure has three levels: the metadata is always in context, the
SKILL.md body loads when the skill triggers, and a bundled file loads only when
something reads it. A skill over ~500 lines spends the second level on detail
that only one branch needs.

The move is only correct if the pointer carries enough to decide WHETHER to
read the file. A heading with a bare link is not a pointer — the agent has to
open every reference to find out which one applies, which costs more than
leaving the text inline.

Invariant checked on every run: every non-blank line of the extracted block
appears in the reference file. Nothing is summarised, nothing is dropped.

  scripts/split-skill.py <skill-dir> <spec.json>

spec.json: [{"from": "## Heading", "to": "## Next Heading", "file": "x.md",
             "title": "# Title", "pointer": "…read when…"}]
`to` is exclusive; omit it to run to end of file. Blocks may be listed in any
order; they are applied bottom-up so earlier line numbers stay valid.
"""
import json
import sys
from pathlib import Path


def find(lines, heading, start=0):
    for i in range(start, len(lines)):
        if lines[i].rstrip() == heading:
            return i
    raise SystemExit(f"heading not found: {heading!r}")


def main():
    skill_dir = Path(sys.argv[1])
    spec = json.loads(Path(sys.argv[2]).read_text())
    skill_md = skill_dir / "SKILL.md"
    lines = skill_md.read_text().splitlines(keepends=True)
    before = len(lines)

    blocks = []
    for b in spec:
        s = find(lines, b["from"])
        e = find(lines, b["to"], s + 1) if b.get("to") else len(lines)
        blocks.append((s, e, b))
    blocks.sort(key=lambda t: t[0], reverse=True)

    refs = skill_dir / "references"
    refs.mkdir(exist_ok=True)
    moved = 0
    for s, e, b in blocks:
        body = "".join(lines[s:e])
        out = refs / b["file"]
        text = f"{b['title']}\n\n> Loaded on demand by `{skill_dir.name}`. {b['pointer']}\n\n{body}"
        if not text.endswith("\n"):
            text += "\n"
        out.write_text(text)
        # the invariant: every non-blank source line survives verbatim
        written = set(l.rstrip() for l in text.splitlines())
        lost = [l.rstrip() for l in body.splitlines()
                if l.strip() and l.rstrip() not in written]
        if lost:
            raise SystemExit(f"{b['file']}: {len(lost)} line(s) lost, first: {lost[0]!r}")
        lines[s:e] = [f"{b['pointer_heading']}\n", "\n",
                      f"{b['pointer']} See [references/{b['file']}](references/{b['file']}).\n", "\n"]
        moved += e - s
        print(f"  → references/{b['file']}  ({e - s} lines)")

    skill_md.write_text("".join(lines))
    after = len(lines)
    print(f"{skill_dir.name}: SKILL.md {before} → {after} lines ({moved} moved out)")


if __name__ == "__main__":
    main()
