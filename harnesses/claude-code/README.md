# Claude Code

## Mechanism

These are prompt commands. `topic.md` asks the model to run the shared Python importer with its Bash tool and use stdout as saved context. `wrap.md` supplies the logging rules. Both commands set `disable-model-invocation: true`, so they run only when the user invokes them. Unlike the native plugins, a prompt command runs through the model.

The import command is `/topic`, not `/context`: Claude Code already has a built-in `/context` command.

## Install

1. Choose user commands in `~/.claude/commands/` or project commands in `.claude/commands/`. Ask before replacing existing `topic.md` or `wrap.md` files and back them up first.
2. Copy the commands, creating the destination directory if needed:

   ```sh
   mkdir -p ~/.claude/commands
   cp "{{REPO}}/harnesses/claude-code/commands/topic.md" ~/.claude/commands/topic.md
   cp "{{REPO}}/harnesses/claude-code/commands/wrap.md" ~/.claude/commands/wrap.md
   ```

   For project installation, use `.claude/commands/` as the destination instead.
3. In both copied files, replace `{{REPO}}` with the absolute path of this clone where it occurs, `{{TOPICS_DIR}}` with the absolute topics directory, and `{{AGENT_LOG}}` with the absolute Agent Log path. Leave the source files in this repo unchanged.
4. Start a new Claude Code session if the commands do not appear immediately.

## Verify

- Run `python3 "{{REPO}}/scripts/topic.py" list` with the same configuration used during installation.
- `/topic` should show the argument hint and available-topic usage. `/topic <topic>` should return only the import receipt and skip messages.
- `/wrap` should write the session's devlog and Agent Log entries; running it again should update them in place.

Commands: `/topic <topic> [topic...]` and `/wrap`.
