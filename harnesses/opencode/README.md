# OpenCode

## Mechanism

A native TypeScript plugin registers `/context` and `/wrap`. `/context` puts topic blocks into session instructions and prints a quiet receipt without starting a turn. `/wrap` starts a logging turn and updates the session's existing entry when run again.

## Install

1. Configure `{{TOPICS_DIR}}` and `{{AGENT_LOG}}` as described in the root `AGENTS.md`; the plugin reads them from the environment or `~/.config/agent-context/config.json`.
2. Back up `~/.config/opencode/opencode.jsonc` before editing it, for example with `cp ~/.config/opencode/opencode.jsonc ~/.config/opencode/opencode.jsonc.bak`. Create `~/.config/opencode` first if needed.
3. Add this absolute path to the existing `"plugins"` array, preserving its other entries:

   ```jsonc
   {
     "plugins": [
       "{{REPO}}/harnesses/opencode/topic-context"
     ]
   }
   ```

   Replace `{{REPO}}` with the absolute path of this clone. Do not replace the whole config with the snippet.
4. Restart OpenCode. No placeholder substitution is needed in the TypeScript files.

## Verify

- Run `python3 "{{REPO}}/scripts/topic.py" list` to confirm the shared topic path.
- In OpenCode, run `/context`; it should show usage and available topics without starting a turn.
- Run `/context <topic>` and look for `imported <topic> (...) ... tokens`. Use `/wrap` after doing work.

Commands: `/context <topic> [topic...]` and `/wrap`.
