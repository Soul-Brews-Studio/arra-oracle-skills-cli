#!/usr/bin/env python3
"""Session events: the timeline rows for /rrr (Claude Code adapter).

session-clock.py says WHEN the session was active. It does not say what happened in each
minute. That is why a retro written from git alone had a two-row timeline for a 37-minute
session with one commit (Nat, 2026-12-06: "you missed the timeline?").

This script prints observed `HH:MM` rows from the transcript:
- every user prompt, including messages queued mid-turn (they show up as attachments);
- the first call of each Skill / Agent / commit-ish Bash per minute, with its description.

System reminders, task notifications and skill bodies are skipped, as are duplicates of
the same text. Each user prompt is cut to 90 characters; tool calls show only their
description field. Nothing is estimated: a row exists only where the transcript has a
timestamp.

    session-events.py --file <transcript.jsonl> [--since HH:MM | --since-iso ISO] [--tz +7]

Exit 0 with `evidence: none` when the file is missing.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys

SKIP = re.compile(r"^\s*(<system-reminder>|<task-notification>|<command-message>|Base directory for this skill|# Global rules|# ghq-tree|# CLAUDE\.md|CAVEMAN MODE|This session is being continued|\[Request interrupted|- about-oracle)")


def text_of(content):
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return " ".join(x.get("text", "") for x in content if isinstance(x, dict) and x.get("type") == "text")
    return ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--file", required=True)
    ap.add_argument("--since", help="HH:MM today (in --tz) to start from")
    ap.add_argument("--since-iso", help="ISO datetime to start from")
    ap.add_argument("--tz", default="+7")
    a = ap.parse_args()
    if not os.path.exists(a.file):
        print("evidence: none")
        return 0
    tz = dt.timezone(dt.timedelta(hours=float(a.tz)))
    now = dt.datetime.now(tz)
    since = None
    if a.since_iso:
        since = dt.datetime.fromisoformat(a.since_iso).astimezone(tz)
    elif a.since:
        h, m = map(int, a.since.split(":"))
        since = now.replace(hour=h, minute=m, second=0, microsecond=0)
    seen, rows = set(), []
    with open(a.file, encoding="utf-8", errors="replace") as f:
        for line in f:
            try:
                o = json.loads(line)
            except ValueError:
                continue
            ts = o.get("timestamp")
            if not ts:
                continue
            t = dt.datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(tz)
            if since and t < since:
                continue
            kind = o.get("type")
            row = None
            if kind == "user" and not o.get("isMeta"):
                txt = text_of(o.get("message", {}).get("content"))
                if txt.strip() and not SKIP.match(txt):
                    row = ("USER", txt)
            elif kind == "attachment":
                att = o.get("attachment") or {}
                txt = att.get("prompt") or text_of(att.get("content")) if isinstance(att, dict) else ""
                if isinstance(txt, str) and txt.strip() and not SKIP.match(txt):
                    row = ("USER", txt)
            elif kind == "assistant":
                for x in o.get("message", {}).get("content", []) or []:
                    if not (isinstance(x, dict) and x.get("type") == "tool_use"):
                        continue
                    n, i = x.get("name", ""), x.get("input", {}) or {}
                    if n == "Skill":
                        row = ("SKILL", "/" + str(i.get("skill", "")))
                    elif n == "Agent":
                        row = ("AGENT", str(i.get("description", "")))
                    elif n == "Bash" and re.search(r"git (commit|push)|gh pr", str(i.get("command", ""))):
                        row = ("GIT", str(i.get("description", "")))
                    if row:
                        break
            if not row:
                continue
            label, txt = row
            txt = re.sub(r"\s+", " ", txt).strip()[:90]
            key = (label, txt)
            if key in seen:
                continue
            seen.add(key)
            rows.append(f"{t:%m-%d %H:%M}  {label:5} {txt}")
    print(f"evidence: session-events ({os.path.basename(a.file)[:8]})  rows: {len(rows)}")
    print("\n".join(rows))
    return 0


if __name__ == "__main__":
    sys.exit(main())
