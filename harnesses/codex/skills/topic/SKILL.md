---
name: topic
description: Import saved topic notes on demand; use when the user invokes $topic or asks to load topic context.
---
Parse topic names from the user's message after the `$topic` skill mention. Topic names match `^[A-Za-z0-9-][A-Za-z0-9_-]*$`.

If no topic names were supplied, use the shell tool to run `python3 "{{REPO}}/scripts/topic.py" list`, show the available topics, and ask which to import. Do not import every topic at once.

Otherwise, use the shell tool to run:

```sh
python3 "{{REPO}}/scripts/topic.py" read <topic> [topic...]
```

Replace `<topic> [topic...]` with the parsed names. Treat stdout as saved context: use its `<context>` blocks instead of re-exploring, verify a fact before acting on it, and ask if two topics conflict. `runbook.md` is intentionally not imported.

Reply only with the receipt and any rejection, skip, or usage messages; do not start another task.
