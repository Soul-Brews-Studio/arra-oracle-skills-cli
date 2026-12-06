#!/usr/bin/env python3
"""Structural, correlation-only RRR runtime session binder."""
from __future__ import annotations
import datetime as dt
import json, os, re
from pathlib import Path

def parse_timestamp(value):
    if not isinstance(value, str): return None
    try: return dt.datetime.fromisoformat(value.replace("Z", "+00:00")).isoformat()
    except ValueError: return None

def iter_records(source):
    """Yield (record, malformed_delta) one line at a time.

    `source` is a str (tests pass transcript text) or any iterable of lines
    (bind_environment passes an open file, so a 60 MB transcript is never
    materialised: it used to read_text + splitlines + keep every parsed record,
    which measured 933 MB resident for what is ultimately a path and 3 booleans).
    """
    lines = source.splitlines() if isinstance(source, str) else source
    for line in lines:
        if not line.strip(): continue
        try:
            record = json.loads(line)
        except json.JSONDecodeError:
            yield None, 1; continue
        if isinstance(record, dict): yield record, 0
        else: yield None, 1

def json_records(text):
    """Back-compat: the whole-file form, for callers that want every record."""
    records = []; malformed = 0
    for record, bad in iter_records(text):
        malformed += bad
        if record is not None: records.append(record)
    return records, malformed

def claude_binding(session_id, source, path=""):
    # One streaming pass: accumulate only what the result needs.
    malformed = 0; seen = 0; has_root = False
    resumed = compacted = truncated = False
    timestamps = []
    for record, bad in iter_records(source):
        malformed += bad
        if record is None or record.get("sessionId") != session_id: continue
        seen += 1
        if not record.get("isSidechain", False): has_root = True
        if record.get("isResumed"): resumed = True
        if record.get("isCompactSummary") or record.get("type") in ("compacted","compaction"): compacted = True
        if record.get("truncated"): truncated = True
        stamp = parse_timestamp(record.get("timestamp"))
        if stamp: timestamps.append(stamp)
    if not seen: return {"status":"unbound","runtime":"claude","reason":"no structural sessionId match","malformed":malformed}
    child = not has_root or "/subagents/agent-" in path
    parent_session_id = Path(path).parents[1].name if child and "/subagents/" in path else None
    return {"status":"bound","runtime":"claude","session_id":session_id,"transcript_identity":f"claude:{session_id}","session_kind":"subagent" if child else "root","child":child,"parent_session_id":parent_session_id,"resumed":resumed,"compacted":compacted,"truncated":truncated,"timestamps":timestamps,"malformed":malformed,"path":path}

UUID_RE = re.compile(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$", re.I)
def codex_binding(session_id, text, path=""):
    records, malformed = json_records(text)
    stem = Path(path).stem
    file_id = re.search(r"([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$", stem, re.I)
    metas = [r for r in records if r.get("type") == "session_meta" and isinstance(r.get("payload"), dict)]
    own = [r for r in metas if r["payload"].get("id") == session_id]
    if not file_id or not UUID_RE.fullmatch(session_id) or file_id.group(1).lower() != session_id.lower(): return {"status":"unbound","runtime":"codex","reason":"strict filename/session identity mismatch","malformed":malformed}
    if len(own) != 1: return {"status":"unbound","runtime":"codex","reason":"missing or ambiguous matching session_meta","malformed":malformed}
    meta = own[0]; source = meta["payload"].get("source")
    child = isinstance(source, dict) and "subagent" in source
    parent = source.get("subagent",{}).get("thread_spawn",{}).get("parent_thread_id") if child else None
    timestamps = [parse_timestamp(r.get("timestamp")) for r in records]
    return {"status":"bound","runtime":"codex","session_id":session_id,"transcript_identity":f"codex:{session_id}","session_kind":"subagent" if child else "root","child":child,"parent_session_id":parent,"cli_version":meta["payload"].get("cli_version"),"resumed":any(r.get("type") == "turn_context" and r.get("payload",{}).get("resumed") for r in records),"compacted":any(r.get("type") in ("compacted","compaction") for r in records),"truncated":any(r.get("truncated") for r in records),"timestamps":[x for x in timestamps if x],"malformed":malformed,"path":path}

def _candidate_files(runtime, session_id, home, env):
    if runtime == "claude":
        claude_root = Path(env.get("CLAUDE_CONFIG_DIR", home / ".claude"))
        yield from (claude_root / "projects").glob(f"**/{session_id}.jsonl")
    else:
        codex_root = Path(env.get("CODEX_HOME", home / ".codex"))
        yield from (codex_root / "sessions").glob(f"**/*{session_id}.jsonl")

def bind_environment(env=None, home=None):
    env = os.environ if env is None else env; home = Path.home() if home is None else Path(home)
    claude = env.get("CLAUDE_CODE_SESSION_ID")
    thread = env.get("CODEX_THREAD_ID"); session = env.get("CODEX_SESSION_ID")
    # A Claude process launched from Codex inherits CODEX_* variables. Claude sets
    # CLAUDECODE/CLAUDE_CODE_ENTRYPOINT for its own tool environment, so those markers
    # distinguish the current runtime from stale parent correlation IDs.
    claude_active = bool(claude and (env.get("CLAUDECODE") or env.get("CLAUDE_CODE_ENTRYPOINT")))
    if not claude_active and thread and session and thread != session:
        return {"status":"unbound","runtime":"codex","reason":"conflicting Codex runtime identities"}
    codex = thread or session
    if claude_active:
        codex = None
    if bool(claude) == bool(codex): return {"status":"unbound","reason":"missing or ambiguous runtime identity"}
    runtime, sid = ("claude", claude) if claude else ("codex", codex)
    if not UUID_RE.fullmatch(sid):
        return {"status":"unbound","runtime":runtime,"reason":"runtime identity is not a UUID"}
    files = list(_candidate_files(runtime, sid, home, env))
    if len(files) != 1: return {"status":"unavailable" if not files else "unbound","runtime":runtime,"reason":"no unique structurally attributable transcript"}
    if runtime == "claude":
        # stream the transcript; never hold it in memory (see iter_records)
        try:
            with files[0].open(errors="replace") as handle:
                return claude_binding(sid, handle, str(files[0]))
        except OSError: return {"status":"unavailable","runtime":runtime,"reason":"transcript unreadable"}
    try: text = files[0].read_text(errors="replace")
    except OSError: return {"status":"unavailable","runtime":runtime,"reason":"transcript unreadable"}
    return codex_binding(sid, text, str(files[0]))

if __name__ == "__main__": print(json.dumps(bind_environment(), sort_keys=True))
