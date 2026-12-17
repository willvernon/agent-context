"""Agent Context for Hermes: quiet topic import through /agentcontext.

The command reads overview.md plus the newest five devlog entries and queues
them for the calling session. The pre_llm_call hook returns the queued block
once, so it rides the next user message and the command starts no turn.
"""

from __future__ import annotations

import json
import os
import re
import threading
from pathlib import Path

# Names starting with _ (like _template) are not topics.
NAME = re.compile(r"^[A-Za-z0-9-][A-Za-z0-9_-]*$")
ENTRY = re.compile(r"^## \d{4}-\d{2}-\d{2}")
SECRET_RES = (
    re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----"),
    re.compile(r"\b(?:sk-|ghp_|github_pat_|AKIA|xox[a-z]-)[A-Za-z0-9_-]{8,}"),
    re.compile(r"\b(?:password|token|secret|api_key)\b\s*[:=]\s*\S+", re.IGNORECASE),
)

COMMAND = "agentcontext"
MAX_PENDING = 32

_PENDING: dict[str, str] = {}
_LOCK = threading.Lock()


def _config_value(key: str) -> str | None:
    path = Path.home() / ".config" / "agent-context" / "config.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict):
        return None
    value = data.get(key)
    return value if isinstance(value, str) and value.strip() else None


def _expand(raw: str) -> Path:
    return Path(os.path.expanduser(raw)).resolve()


def _topics_dir() -> Path:
    raw = (
        os.environ.get("AGENT_TOPICS_DIR")
        or _config_value("topics_dir")
        or os.environ.get("HERMES_TOPICS_DIR")
        or os.environ.get("PI_TOPICS_DIR")
        or "~/topics"
    )
    return _expand(raw)


def _agent_log_path() -> Path:
    raw = (
        os.environ.get("AGENT_LOG")
        or _config_value("agent_log")
        or os.environ.get("HERMES_AGENTLOG_PATH")
        or os.environ.get("PI_AGENTLOG_PATH")
    )
    return _expand(raw) if raw else _topics_dir() / "Agent Log.md"


def _topic_names() -> list[str]:
    try:
        entries = list(_topics_dir().iterdir())
    except OSError:
        return []
    return sorted(p.name for p in entries if p.is_dir() and NAME.fullmatch(p.name))


def _last_devlog(text: str) -> tuple[str, int]:
    parts = re.split(r"\n(?=## \d{4}-\d{2}-\d{2})", text)
    entries = [part for part in parts if ENTRY.match(part.strip())]
    # Devlogs are newest first, so the latest 5 are at the top.
    kept = entries[:5]
    return "\n".join(kept).strip(), len(kept)


def _mask_line(line: str) -> str:
    line = re.sub(
        r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----",
        "***REDACTED KEY HEADER***",
        line,
    )
    line = re.sub(
        r"\b(sk-|ghp_|github_pat_|AKIA|xox[a-z]-)[A-Za-z0-9_-]{8,}", r"\1***", line
    )
    return re.sub(
        r"\b(password|token|secret|api_key)(\s*[:=]\s*)(\S+)",
        r"\1\2***",
        line,
        flags=re.IGNORECASE,
    )


def _secret_line(text: str) -> str | None:
    for line in text.split("\n"):
        if any(pattern.search(line) for pattern in SECRET_RES):
            return _mask_line(line)
    return None


def _format_tokens(tokens: int) -> str:
    if tokens >= 1000:
        return f"~{tokens / 1000:.1f}k"
    return f"~{tokens}"


def _receipt(details: dict) -> str:
    names = [
        f"devlog x{details['devlog_entries']}" if name == "devlog.md" else name
        for name in details["files"]
    ]
    listed = ", ".join(names) if names else "no files"
    line = (
        f"imported {details['topic']} ({listed}) "
        f"{_format_tokens(details['approx_tokens'])} tokens"
    )
    if details["skipped"]:
        line += ". skipped: " + ", ".join(details["skipped"])
    return line


def _read_topic(topic: str) -> dict:
    base = _topics_dir() / topic
    files: list[str] = []
    skipped: list[str] = []
    sections: list[str] = []
    devlog_entries = 0

    for name in ("overview.md", "devlog.md"):
        path = base / name
        if not path.exists() or not path.is_file():
            skipped.append(name)
            continue
        try:
            raw = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            skipped.append(name)
            continue
        if name == "devlog.md":
            body, devlog_entries = _last_devlog(raw)
        else:
            body = raw.strip()
        hit = _secret_line(body if name == "devlog.md" else raw)
        if hit is not None:
            return {"secret": f"{name}: {hit}"}
        files.append(name)
        if body:
            sections.append(f"{name}\n{body}")

    content = "\n".join(
        [
            f'<context topic="{topic}">',
            "Saved notes for this topic. Use them instead of re-exploring. Verify a fact before acting on it.",
            f"Other topics live in {_topics_dir()}. Read one if the task moves into it. Do not read across all of them at once.",
            "If two topics conflict, ask me.",
            *sections,
            "</context>",
        ]
    )
    return {
        "content": content,
        "details": {
            "topic": topic,
            "files": files,
            "skipped": skipped,
            "approx_tokens": round(len(content) / 4),
            "devlog_entries": devlog_entries,
        },
    }


def _handle_import(raw_args: str, session_id: str = "", **kwargs) -> str:
    words = (raw_args or "").strip().split()
    known = _topic_names()
    if not words:
        return "\n".join(
            [
                f"Usage: /{COMMAND} <topic> [topic...]",
                "Topics: " + (", ".join(known) if known else "none"),
            ]
        )
    if not session_id:
        return "No active session to import into yet. Send one message, then import."

    out: list[str] = []
    blocks: list[str] = []
    for word in words:
        if not NAME.fullmatch(word):
            out.append(f"Rejected topic name: {word}")
            continue
        if word not in known:
            suffix = f". Topics: {', '.join(known)}" if known else ""
            out.append(f"Unknown topic: {word}{suffix}")
            continue
        loaded = _read_topic(word)
        if "secret" in loaded:
            out.append(f"Skipped {word}. Possible secret in {loaded['secret']}")
            continue
        blocks.append(loaded["content"])
        out.append(_receipt(loaded["details"]))

    if blocks:
        block = "\n\n".join(blocks)
        with _LOCK:
            if session_id not in _PENDING:
                while len(_PENDING) >= MAX_PENDING:
                    _PENDING.pop(next(iter(_PENDING)))
            _PENDING[session_id] = block
    return "\n".join(out)


def _on_pre_llm_call(session_id: str = "", **kwargs):
    with _LOCK:
        content = _PENDING.pop(session_id or "", None)
    if not content:
        return None
    return {"context": content}


def register(ctx) -> None:
    ctx.register_hook("pre_llm_call", _on_pre_llm_call)
    ctx.register_command(
        COMMAND,
        handler=_handle_import,
        description="Import agent topic notes (overview + latest devlog) into this session",
        args_hint="<topic> [topic...]",
    )
