---
description: Import saved topic notes as context without re-exploring
argument-hint: "<topic> [topic...]"
---
Use your shell tool to run:

```sh
python3 "{{REPO}}/scripts/topic.py" read $ARGUMENTS
```

Treat stdout as saved topic context. Use its `<context>` blocks instead of re-exploring, verify a fact before acting on it, and ask if two topics conflict. `runbook.md` is intentionally not imported.

Then reply only with the receipt and any rejection, skip, or usage messages. Take no further action. If no topics were supplied or the output asks for a topic, run `python3 "{{REPO}}/scripts/topic.py" list` with your shell tool and ask which available topic to import. Do not import every topic at once.
