# Grok Build

## Mechanism

Grok Build reads the legacy Claude custom-command layout, including frontmatter and `$ARGUMENTS`. These prompt commands use `/topic` and `/wrap`. Grok does not execute inline shell `` !`...` `` in command bodies, so `topic.md` explicitly tells the model to run the Python importer with its shell tool and use stdout as context.

The import command is `/topic`, not `/context`: Grok Build already has a built-in `/context` command.

## Install

1. Choose user commands in `~/.grok/commands/` or project commands in `.grok/commands/`. Ask before replacing existing `topic.md` or `wrap.md` files and back them up first.
2. Copy the commands, creating the destination directory if needed:

   ```sh
   mkdir -p ~/.grok/commands
   cp "{{REPO}}/harnesses/grok-build/commands/topic.md" ~/.grok/commands/topic.md
   cp "{{REPO}}/harnesses/grok-build/commands/wrap.md" ~/.grok/commands/wrap.md
   ```

   For project installation, use `.grok/commands/` as the destination instead.
3. In both copied files, replace `{{REPO}}` with the absolute path of this clone where it occurs, `{{TOPICS_DIR}}` with the absolute topics directory, and `{{AGENT_LOG}}` with the absolute Agent Log path. Leave the source files in this repo unchanged.
4. Start a new Grok Build session if the commands do not appear immediately.

## Verify

- Run `python3 "{{REPO}}/scripts/topic.py" list` with the same configuration used during installation.
- `/topic <topic>` should make one shell call to the importer and return only its receipt and skip messages, with no further action.
- `/wrap` should write the session's devlog and Agent Log entries; running it again should update them in place.

Commands: `/topic <topic> [topic...]` and `/wrap`.
