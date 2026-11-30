#!/usr/bin/env python3
"""compare.py OLD.tsv NEW.tsv — API paths per module, old vs new, as markdown.
Each TSV row: METHOD<TAB>PATH<TAB>MODULE (from routes.ts). Prints a per-module table, then every
added and removed route, then the full new list grouped by module."""
import sys
from collections import defaultdict
def load(p):
    rows = {}
    for line in open(p, encoding="utf-8"):
        parts = line.rstrip("\n").split("\t")
        if len(parts) == 3: rows[(parts[0], parts[1])] = parts[2]
    return rows
old, new = load(sys.argv[1]), load(sys.argv[2])
mods = sorted(set(old.values()) | set(new.values()))
cnt = lambda rows, m: sum(1 for v in rows.values() if v == m)
print(f"**{len(old)} routes before · {len(new)} now · +{len(new.keys() - old.keys())} added · -{len(old.keys() - new.keys())} removed**\n")
print("| module | before | now | change |\n|---|---:|---:|---|")
for m in mods:
    a, b = cnt(old, m), cnt(new, m)
    tag = "NEW module" if a == 0 else ("removed" if b == 0 else (f"+{b-a}" if b > a else (f"{b-a}" if b < a else "")))
    print(f"| `{m}` | {a} | {b} | {tag} |")
for title, keys, src in (("Added routes", new.keys() - old.keys(), new), ("Removed routes", old.keys() - new.keys(), old)):
    print(f"\n### {title} ({len(keys)})\n")
    if not keys: print("none"); continue
    by = defaultdict(list)
    for k in keys: by[src[k]].append(k)
    for m in sorted(by):
        print(f"- **{m}**: " + ", ".join(f"`{meth} {path}`" for meth, path in sorted(by[m], key=lambda k: (k[1], k[0]))))
print("\n### Every route now, by module\n")
by = defaultdict(list)
for k, m in new.items(): by[m].append(k)
for m in sorted(by):
    print(f"<details><summary><code>{m}</code> — {len(by[m])}</summary>\n")
    for meth, path in sorted(by[m], key=lambda k: (k[1], k[0])):
        mark = " **new**" if (meth, path) not in old else ""
        print(f"- `{meth} {path}`{mark}")
    print("\n</details>\n")
