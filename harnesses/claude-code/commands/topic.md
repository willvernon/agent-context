---
description: Import saved topic notes as context without re-exploring
argument-hint: "<topic> [topic...]"
disable-model-invocation: true
---
Run `python3 "{{REPO}}/scripts/topic.py" read $ARGUMENTS` using your Bash tool and treat stdout as saved topic context. Treat its `<context>` blocks as reference notes: use them instead of re-exploring, verify a fact before acting on it, and ask if two topics conflict. `runbook.md` is intentionally not imported.

Reply only with the receipt and any rejection, skip, or usage messages; do not start another task. If no topics were supplied or the output asks for a topic, you may run `python3 "{{REPO}}/scripts/topic.py" list` and ask which available topic to import. Do not import every topic at once.
