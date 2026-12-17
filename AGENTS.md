# Agent Context installer

Set up this clone only for the user's harnesses. Keep the user's existing configuration and topic notes intact.

## 1. Identify the harnesses

Ask which of OpenCode, Pi, Hermes, Claude Code, Grok Build, and Codex the user uses. You may inspect the corresponding config directories to narrow the choices, but do not install for a harness the user does not use. If several are used, confirm which ones to configure.

## 2. Choose the topic and log paths

Ask where topic folders and the Agent Log should live. Offer these defaults:

- Topics: `~/topics`
- Agent Log: `<topics_dir>/Agent Log.md`

Expand `~` and use absolute paths for the installation. Create no files until the user confirms the paths.

## 3. Create shared configuration and the template

1. Create `~/.config/agent-context/config.json` with the confirmed absolute paths:

   ```json
   {
     "topics_dir": "/absolute/path/to/topics",
     "agent_log": "/absolute/path/to/topics/Agent Log.md"
   }
   ```

   If the file exists, back it up and preserve unrelated keys while updating only `topics_dir` and `agent_log` as needed.
2. Create the topics directory if it is missing.
3. Copy this repo's `topics/_template` directory to `<topics_dir>/_template` only if that destination is absent. Do not overwrite or reorganize existing topics.
4. Tell the user that `AGENT_TOPICS_DIR` and `AGENT_LOG` environment variables override the JSON values.

## 4. Install each selected harness

Follow `harnesses/<name>/README.md` for each confirmed harness. Those steps are authoritative for command names and destinations.

- Replace `{{REPO}}` with the absolute path of this clone.
- In copied Markdown command and skill files, replace `{{TOPICS_DIR}}` and `{{AGENT_LOG}}` with the confirmed absolute paths. Keep placeholders in this repo's source files.
- Back up an existing harness JSON or JSONC config before editing it. Add entries without removing existing plugins, extensions, or settings.
- Ask before replacing an existing command, skill, or plugin with the same name. Back up anything the user approves replacing.
- Use copies or symlinks as the harness README describes. Do not edit unrelated settings.

## 5. Verify

1. Run `python3 "<repo>/scripts/topic.py" list`, replacing `<repo>` with this clone's absolute path. It should list existing valid topics or print `none`.
2. Confirm every installed file and config entry from the selected harness READMEs.
3. Confirm that copied command and skill files contain no `{{REPO}}`, `{{TOPICS_DIR}}`, or `{{AGENT_LOG}}` placeholders.
4. Give the user the exact import and wrap command names for each installed harness. Show a one-line import example using an existing valid topic.
5. If no topic exists, show how to create the first one: copy `<topics_dir>/_template` to `<topics_dir>/my-topic`, replace the placeholders in its notes, then run the import command for `my-topic`. Do not create a real topic unless asked.

## 6. Stay within the setup

Do not install software, download dependencies, or change unrelated settings. Do not import every topic as a test. Report what changed, what was verified, and anything the user must restart or reload.
