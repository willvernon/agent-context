# Codex

## Mechanism

Codex uses skills rather than deprecated custom prompts in `~/.codex/prompts`. The `topic` skill tells the agent to run the shared Python importer with its shell tool; the `wrap` skill supplies logging rules. Invoke them as `$topic` and `$wrap`, or select them through the `/skills` picker.

## Install

1. Ask before replacing existing `~/.codex/skills/topic/` or `~/.codex/skills/wrap/` directories and back them up first.
2. Copy both skill directories:

   ```sh
   mkdir -p ~/.codex/skills
   cp -R "{{REPO}}/harnesses/codex/skills/topic" ~/.codex/skills/
   cp -R "{{REPO}}/harnesses/codex/skills/wrap" ~/.codex/skills/
   ```

3. In the copied `topic/SKILL.md`, replace `{{REPO}}` with the absolute path of this clone. In the copied `wrap/SKILL.md`, replace `{{TOPICS_DIR}}` with the absolute topics directory and `{{AGENT_LOG}}` with the absolute Agent Log path. Leave the source files in this repo unchanged.
4. Start a new Codex session if the skills do not appear immediately.

## Verify

- Run `python3 "{{REPO}}/scripts/topic.py" list` with the same configuration used during installation.
- Open `/skills` and confirm that `topic` and `wrap` appear.
- `$topic <topic>` should run the importer and return only its receipt and skip messages. `$topic` without a name should list topics and ask which to import.
- `$wrap` should write the session's devlog and Agent Log entries; running it again should update them in place.

Commands: `$topic <topic> [topic...]` and `$wrap` (or the `/skills` picker).
