# Pi

## Mechanism

A native TypeScript extension registers `/context` and `/wrap`. `/context` adds a custom context message with `triggerTurn: false`, so the import waits for the next prompt. `/wrap` logs used and imported topics and records its targets so a later wrap edits the same session entry.

## Install

1. Configure `{{TOPICS_DIR}}` and `{{AGENT_LOG}}` as described in the root `AGENTS.md`; the extension reads them from the environment or `~/.config/agent-context/config.json`.
2. Back up `~/.pi/agent/settings.json` before editing it, for example with `cp ~/.pi/agent/settings.json ~/.pi/agent/settings.json.bak`. Create `~/.pi/agent` first if needed.
3. Add the extension's absolute path to the existing `"extensions"` array, preserving its other entries:

   ```json
   {
     "extensions": [
       "{{REPO}}/harnesses/pi/context.ts"
     ]
   }
   ```

   Replace `{{REPO}}` with the absolute path of this clone. Do not replace the whole config with the snippet.
4. Run `/reload` in Pi or restart it. No placeholder substitution is needed in the TypeScript file.

## Verify

- Run `python3 "{{REPO}}/scripts/topic.py" list` to confirm the shared topic path.
- In Pi, run `/context`; it should show usage and available topics without starting a turn.
- Run `/context <topic>` and look for the import receipt. Use `/wrap` after doing work.

Commands: `/context <topic> [topic...]` and `/wrap`.
