---
name: wrap
description: Log the current session to each used topic's devlog and the Agent Log; use when the user runs /wrap or asks to wrap up topic work.
---

Log the current session only for topics imported or used in this session. Do not scan or log unrelated topics.

Targets:
- `{{TOPICS_DIR}}/<topic>/devlog.md` for each used or imported topic.
- `{{AGENT_LOG}}`.

Use today's date in `YYYY-MM-DD`. For each topic devlog, put a newest-first entry at the top, under the title:

```markdown
## YYYY-MM-DD Short title
- Did: what and why
- Changed: each system, setting, or file, before → after
- Undo: how to reverse it (live changes only)
- Open: what is left
```

At the top of the Agent Log, keep one line for this session:

```text
YYYY-MM-DD · topic · agent · what changed
```

If this session was already wrapped, edit its existing newest devlog entry and Agent Log line in place instead of adding duplicates. Fold later work into Did, Changed, and Open. Add a new entry only for a topic first used since the previous wrap.

Update a topic's `overview.md` only if a standing fact changed, and then update its `Last verified: YYYY-MM-DD` line. Never write secrets, keys, tokens, passwords, or raw command output.
