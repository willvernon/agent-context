# Hermes

## Mechanism

The native plugin registers `/agentcontext`. It queues imported blocks and a `pre_llm_call` hook attaches them once to the next prompt, so importing starts no turn. The wrap skill is exposed by Hermes as `/wrap`; it prompts the model to write and update logs.

The command is intentionally `/agentcontext`, not `/context`: Hermes already has a built-in `/context` command.

## Install

1. Configure `{{TOPICS_DIR}}` and `{{AGENT_LOG}}` as described in the root `AGENTS.md`.
2. Ask before replacing an existing `~/.hermes/plugins/agent-topics` or `~/.hermes/skills/wrap/SKILL.md`; back up anything you will replace.
3. Copy the plugin and skill (symlinking the plugin directory to the same destination also works):

   ```sh
   mkdir -p ~/.hermes/plugins ~/.hermes/skills/wrap
   cp -R "{{REPO}}/harnesses/hermes/plugins/agent-topics" ~/.hermes/plugins/
   cp "{{REPO}}/harnesses/hermes/skills/wrap/SKILL.md" ~/.hermes/skills/wrap/SKILL.md
   ```

4. In the copied `~/.hermes/skills/wrap/SKILL.md`, replace `{{TOPICS_DIR}}` with the absolute topics directory and `{{AGENT_LOG}}` with the absolute Agent Log path. Replace `{{REPO}}` in the commands above with the absolute path of this clone. Leave the source files in this repo unchanged.
5. Restart Hermes or start a new session.

## Verify

- Run `python3 "{{REPO}}/scripts/topic.py" list` to confirm the shared topic path.
- `/agentcontext` should show usage and available topics. `/agentcontext <topic>` should print a receipt without starting a turn; its context rides the next message.
- `/wrap` should be available as a skill command after the new session starts.

Commands: `/agentcontext <topic> [topic...]` and `/wrap`.
