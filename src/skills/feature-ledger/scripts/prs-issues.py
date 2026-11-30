#!/usr/bin/env python3
"""prs-issues.py <owner/repo> <out-dir> <name> [now-iso]
Every open PR and issue of a repo, with freshness by days since the last update:
  fresh <=7 d · aging 8-30 d · stalled 31-90 d · cold >90 d
stdout = the summary for the ledger; <out>/<name>-prs-issues.md = the full lists. Read-only (gh)."""
import json, subprocess, sys
from datetime import datetime, timezone
from collections import Counter
repo, out, name = sys.argv[1:4]
now = datetime.fromisoformat(sys.argv[4]) if len(sys.argv) > 4 else datetime.now(timezone.utc)
def gh(*a):
    return json.loads(subprocess.run(["gh", "-R", repo, *a], capture_output=True, text=True, check=True).stdout or "[]")
prs = gh("pr", "list", "--state", "open", "--limit", "500", "--json",
         "number,title,author,createdAt,updatedAt,isDraft,headRefName,baseRefName,reviewDecision,mergeable,labels")
iss = gh("issue", "list", "--state", "open", "--limit", "2000", "--json",
         "number,title,author,createdAt,updatedAt,labels,comments,assignees")
merged = gh("pr", "list", "--state", "merged", "--limit", "5", "--json", "number,title,mergedAt")
closed = gh("issue", "list", "--state", "closed", "--limit", "5", "--json", "number,title,closedAt")
def days(ts): return (now - datetime.fromisoformat(ts.replace("Z", "+00:00"))).days
def bucket(d): return "fresh" if d <= 7 else "aging" if d <= 30 else "stalled" if d <= 90 else "cold"
ORDER = ["fresh", "aging", "stalled", "cold"]
def esc(s): return s.replace("|", "\\|")[:80]
def labels(x): return ", ".join(l["name"] for l in x.get("labels", []))[:40]
for x in prs + iss:
    x["_age"] = days(x["updatedAt"]); x["_bucket"] = bucket(x["_age"]); x["_born"] = days(x["createdAt"])
pc, ic = Counter(x["_bucket"] for x in prs), Counter(x["_bucket"] for x in iss)
line = lambda c: " · ".join(f"{b} {c.get(b,0)}" for b in ORDER)
with open(f"{out}/{name}-prs-issues.md", "w", encoding="utf-8") as f:
    w = lambda s="": f.write(s + "\n")
    w(f"# {name} — open PRs and issues by freshness"); w()
    w(f"Generated {now:%Y-%m-%d %H:%M} UTC by /feature-ledger `prs-issues.py`. Freshness = days since last update: fresh ≤7 · aging 8–30 · stalled 31–90 · cold >90."); w()
    w(f"## Open PRs ({len(prs)}) — {line(pc)}"); w()
    w("| # | state | updated | age (d) | opened (d) | branch → base | review | merge | title |"); w("|---:|---|---|---:|---:|---|---|---|---|")
    for x in sorted(prs, key=lambda x: x["_age"]):
        w(f"| #{x['number']} | {x['_bucket']}{' · draft' if x['isDraft'] else ''} | {x['updatedAt'][:10]} | {x['_age']} | {x['_born']} | `{x['headRefName']}` → `{x['baseRefName']}` | {x.get('reviewDecision') or '-'} | {x.get('mergeable') or '-'} | {esc(x['title'])} |")
    w(); w(f"## Open issues ({len(iss)}) — {line(ic)}"); w()
    w("| # | state | updated | age (d) | opened (d) | comments | labels | title |"); w("|---:|---|---|---:|---:|---:|---|---|")
    for x in sorted(iss, key=lambda x: x["_age"]):
        w(f"| #{x['number']} | {x['_bucket']} | {x['updatedAt'][:10]} | {x['_age']} | {x['_born']} | {len(x.get('comments') or [])} | {labels(x)} | {esc(x['title'])} |")
print(f"**{name}** — open PRs {len(prs)} ({line(pc)}) · open issues {len(iss)} ({line(ic)})")
print()
if merged: print("Last merged PR: " + ", ".join(f"#{m['number']} {m['mergedAt'][:10]}" for m in merged[:3]))
if closed: print("Last closed issues: " + ", ".join(f"#{c['number']} {c['closedAt'][:10]}" for c in closed[:3]))
if prs:
    print(); print("| open PR | state | updated | branch | title |"); print("|---:|---|---|---|---|")
    for x in sorted(prs, key=lambda x: x["_age"]):
        print(f"| #{x['number']} | {x['_bucket']}{' · draft' if x['isDraft'] else ''} | {x['updatedAt'][:10]} | `{x['headRefName']}` | {esc(x['title'])} |")
fresh_iss = [x for x in iss if x["_bucket"] == "fresh"]
if iss:
    print(); print(f"Fresh issues ({len(fresh_iss)}): " + (", ".join(f"#{x['number']} {esc(x['title'])[:50]}" for x in sorted(fresh_iss, key=lambda x: x['_age'])[:10]) or "none"))
    oldest = sorted(iss, key=lambda x: -x["_age"])[:5]
    print(); print("Longest without an update: " + ", ".join(f"#{x['number']} ({x['_age']} d)" for x in oldest))
print(); print(f"Full lists: `{out}/{name}-prs-issues.md`")
