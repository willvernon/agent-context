#!/usr/bin/env python3
"""List and import Agent Context topic folders using only the Python stdlib."""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

NAME = re.compile(r"^[A-Za-z0-9-][A-Za-z0-9_-]*$")
ENTRY = re.compile(r"^## \d{4}-\d{2}-\d{2}")
SECRET_RES = (
    re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----"),
    re.compile(r"\b(?:sk-|ghp_|github_pat_|AKIA|xox[a-z]-)[A-Za-z0-9_-]{8,}"),
    re.compile(r"\b(?:password|token|secret|api_key)\b\s*[:=]\s*\S+", re.IGNORECASE),
)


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


def topics_dir() -> Path:
    raw = os.environ.get("AGENT_TOPICS_DIR") or _config_value("topics_dir") or "~/topics"
    return _expand(raw)


def agent_log_path() -> Path:
    raw = os.environ.get("AGENT_LOG") or _config_value("agent_log")
    return _expand(raw) if raw else topics_dir() / "Agent Log.md"


def topic_names() -> list[str]:
    try:
        entries = list(topics_dir().iterdir())
    except OSError:
        return []
    return sorted(p.name for p in entries if p.is_dir() and NAME.fullmatch(p.name))


def topic_dir(topic: str) -> Path | None:
    if not NAME.fullmatch(topic):
        return None
    root = topics_dir()
    try:
        real_root = root.resolve(strict=True)
        directory = (root / topic).resolve(strict=True)
        directory.relative_to(real_root)
    except (OSError, ValueError):
        return None
    return directory if directory.is_dir() else None


def last_devlog(text: str) -> tuple[str, int]:
    parts = re.split(r"\n(?=## \d{4}-\d{2}-\d{2})", text)
    entries = [part for part in parts if ENTRY.match(part.strip())]
    kept = entries[:5]
    return "\n".join(kept).strip(), len(kept)


def mask_line(line: str) -> str:
    line = re.sub(
        r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----",
        "***REDACTED KEY HEADER***",
        line,
    )
    line = re.sub(
        r"\b(sk-|ghp_|github_pat_|AKIA|xox[a-z]-)[A-Za-z0-9_-]{8,}",
        r"\1***",
        line,
    )
    return re.sub(
        r"\b(password|token|secret|api_key)(\s*[:=]\s*)(\S+)",
        r"\1\2***",
        line,
        flags=re.IGNORECASE,
    )


def secret_line(text: str) -> str | None:
    for line in text.split("\n"):
        if any(pattern.search(line) for pattern in SECRET_RES):
            return mask_line(line)
    return None


def format_tokens(tokens: int) -> str:
    return f"~{tokens / 1000:.1f}k" if tokens >= 1000 else f"~{tokens}"


def receipt(details: dict[str, object]) -> str:
    files = details["files"]
    assert isinstance(files, list)
    entries = details["devlog_entries"]
    names = [f"devlog x{entries}" if name == "devlog.md" else name for name in files]
    listed = ", ".join(names) if names else "no files"
    line = (
        f"imported {details['topic']} ({listed}) "
        f"{format_tokens(int(details['approx_tokens']))} tokens"
    )
    skipped = details["skipped"]
    assert isinstance(skipped, list)
    if skipped:
        line += ". skipped: " + ", ".join(skipped)
    return line


def read_topic(topic: str) -> dict[str, object]:
    directory = topic_dir(topic)
    if directory is None:
        return {"error": f"Unknown topic: {topic}"}

    files: list[str] = []
    skipped: list[str] = []
    sections: list[str] = []
    devlog_entries = 0
    for name in ("overview.md", "devlog.md"):
        path = directory / name
        if not path.exists() or not path.is_file():
            skipped.append(name)
            continue
        try:
            raw = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            skipped.append(name)
            continue
        if name == "devlog.md":
            body, devlog_entries = last_devlog(raw)
        else:
            body = raw.strip()
        hit = secret_line(body if name == "devlog.md" else raw)
        if hit is not None:
            return {"secret": f"{name}: {hit}"}
        files.append(name)
        if body:
            sections.append(f"{name}\n{body}")

    content = "\n".join(
        [
            f'<context topic="{topic}">',
            "Saved notes for this topic. Use them instead of re-exploring. Verify a fact before acting on it.",
            f"Other topics live in {topics_dir()}. Read one if the task moves into it. Do not read across all of them at once.",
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


def usage(program: str) -> str:
    names = topic_names()
    return "\n".join(
        [
            "Usage:",
            f"  {program} list",
            f"  {program} read <topic> [topic...]",
            "Topics: " + (", ".join(names) if names else "none"),
        ]
    )


def main(argv: list[str]) -> int:
    program = Path(argv[0]).name if argv else "topic.py"
    args = argv[1:]
    if args == ["list"]:
        names = topic_names()
        print("\n".join(names) if names else "none")
        return 0
    if not args or args[0] != "read" or len(args) == 1:
        print(usage(program))
        return 2

    receipts: list[str] = []
    blocks: list[str] = []
    known = set(topic_names())
    for word in args[1:]:
        if not NAME.fullmatch(word):
            receipts.append(f"Rejected topic name: {word}")
            continue
        if word not in known or topic_dir(word) is None:
            receipts.append(f"Unknown topic: {word}")
            continue
        loaded = read_topic(word)
        if "secret" in loaded:
            receipts.append(f"Skipped {word}. Possible secret in {loaded['secret']}")
            continue
        if "error" in loaded:
            receipts.append(str(loaded["error"]))
            continue
        details = loaded["details"]
        assert isinstance(details, dict)
        receipts.append(receipt(details))
        blocks.append(str(loaded["content"]))

    print("\n".join(receipts))
    if blocks:
        print("\n" + "\n\n".join(blocks))
    return 0 if blocks else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
