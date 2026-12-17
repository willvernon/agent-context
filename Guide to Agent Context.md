# Guide to Agent Context

2026-12-17 · Will Vernon

- [Why this matters](#why-this-matters)
- [The Rule of Agent Context](#the-rule-of-agent-context)
- [The three layers](#the-three-layers)
- [How harnesses find context files](#how-harnesses-find-context-files)
- [Where new information goes](#where-new-information-goes)
- [Formatting across layers](#formatting-across-layers)
- [Enforcement isn’t context](#enforcement-isnt-context)
- [Pruning](#pruning)
- [Quick checks before adding a line](#quick-checks-before-adding-a-line)

## Why this matters

Agents treat everything in their context as relevant. If the user puts details about a project from 2 years ago into high level instructions, the agent will find ways to force that project into as many tasks as it can relate it to. That’s very bad.

The name for this is **context confusion**: information that doesn’t help the current task still shapes the answer. When two pieces of context disagree, that’s **context clash**. Everything below exists to give the agent the best chance of not getting confused.

## The Rule of Agent Context

1. Near absolute minimal instruction without losing quality of instruction.
2. Zero specifics of subtopics inside the highest level memory or context.
3. Every layer is additive. Each layer supports the one before it and should refrain from replacing it.

Additive is a goal, not something the harness enforces. Most harnesses just stack the files together and nothing ranks them. So if two layers conflict, that’s a bug in the context, and this makes agents have to triage by stopping and asking or using best guess and picking one. Which leads to bad/unintended outputs and confusion.

## The three layers

The layer above another layer gets loaded more often but with less specifics. The higher the layer, the more every extra line costs, because it rides along on every task.

*Diagram: Each layer adds to the one above and gets more specific (context layers · 3 levels, each additive)*

- **Soul** is the agent’s base commands for how to operate no matter where, what, or how it’s doing things. It’s my global instruction file. In most harnesses that isn’t the real system prompt: Claude Code sends it as context the model can decide to skip.
- **AGENTS.md** is additive instruction tailored to the current directory only. It says what the project is, what it’s for, and its rules and formatting. Still no specifics on any particular thing inside.
- **Skills and topic context** are the highest level of specificity. My topic context is a skill plus background info that the user pulls in with a slash command. A fresh agent doesn’t waste tokens and time guessing what was done before and why.

Three rules for the lowest layer:

- Load a short state file (current setup, key decisions and why, dead ends), not the raw log. Old log entries contradict newer ones. The log stays as deep reference.
- Loaded context stays for the whole session. When the user switches topics, the user should start a fresh session or a subagent.
- A skill’s short description is always loaded, so write it as a trigger (“use when X”), not a summary.

## How harnesses find context files

Additive layers only work if you know which files actually load. Each harness walks the folder tree differently, so the same AGENTS.md can load in one harness and be skipped in another.

| Harness | Reads | Global file | Parent folders | Subfolders |
| --- | --- | --- | --- | --- |
| [Claude Code](https://code.claude.com/docs/en/memory) | CLAUDE.md; AGENTS.md only when no CLAUDE.md sits in the working folder or above | `~/.claude/CLAUDE.md` | Every parent, skipping the filesystem root | Loaded once the agent reads, writes or edits a file there |
| [Codex CLI](https://developers.openai.com/codex/guides/agents-md) | AGENTS.override.md, else AGENTS.md, one per folder | `~/.codex/AGENTS.md` | From the git root down to the working folder; no root means the working folder only | Not loaded |
| [OpenCode](https://opencode.ai/docs/instructions) | AGENTS.md, else CLAUDE.md, per folder | `~/.config/opencode/AGENTS.md` | Up toward home; outside home, stops at the project root | Loaded when the agent reads a file or lists a folder there |
| [Pi](https://pi.dev/docs/latest/configuration) | AGENTS.md or CLAUDE.md; AGENTS.override.md wins in its folder | `~/.pi/agent/AGENTS.md` | Every parent | Not built in; the pi-subdir-context extension adds it |
| [Hermes Agent](https://hermesagent.com/docs/user-guide/features/context-files) | One type only, first match: .hermes.md, AGENTS.override.md, AGENTS.md, CLAUDE.md, .cursorrules | `~/.hermes/SOUL.md` as identity | Inside a git repo, from the git root down; outside one, the working folder only | Checked as tool calls touch them, added to the tool result |

What this means for the architecture:

- A parent AGENTS.md loads into every session below it. Treat it almost like a soul and keep it just as lean.
- Launch sessions from the folder whose AGENTS.md should load. Codex and Hermes only see parent files inside a git repo.
- Pi can replace its system prompt with `~/.pi/agent/SYSTEM.md`, and Hermes loads `SOUL.md` as the agent’s identity. Elsewhere the soul is a global file sent as context.
- Behavior changes between versions. Check the harness docs before restructuring.

## Where new information goes

A line goes in the most general layer where it’s true for every task where that layer loads. If it’s false for even some of those tasks, push it down a layer. This keeps every layer lean, adaptive, and meaningful.

| Information                                | Layer       | Why                                                                                |
| ------------------------------------------ | ----------- | ---------------------------------------------------------------------------------- |
| User’s Name                                | Soul        | Never changes                                                                      |
| My technical level                         | Soul        | Sets how LLM responds not having to assume competency in certain domains           |
| User’s core/work philosophy                | Soul        | Almost never changes                                                               |
| How I like outputs formatted               | AGENTS.md   | True for most places but could vary depending on what the user/agent is working on |
| What this folder is for and its file rules | AGENTS.md   | True for every task in this folder                                                 |
| What we did on the home network and why    | Topic skill | Only true when the user is working on the network                                  |
| How to make a study note                   | Topic skill | Only true when the user making study notes                                         |

Write the trait, not a stand-in for it. “High technical level, explain at graduate level” beats a job title. A job title makes the agent guess what the user means and can pull that job’s field into answers that have nothing to do with it.

## Formatting across layers

Formatting splits by what it covers. How the agent writes to the user is global and almost never changes. How a file looks depends on where it lives. Each layer adds formatting and none takes any away.

| Layer | Adds | Example |
| --- | --- | --- |
| Soul | How every reply reads, globally | No em dashes or double hyphens. Terse by default. TLDR on long chat replies. |
| AGENTS.md | How formatting that covers everything done in this folder or project, whether it's chat replies or files. | Obsidian Markdown, `[[wikilinks]]`, YAML properties at the top |
| Skill | How one kind of file looks | The study note template |

A study note follows all three at once: no em dashes from the soul, wikilinks from AGENTS.md, the template from the skill. Nothing conflicts because each line covers only its own scope.

That only works if the global lines are scoped right. “TLDR on long outputs” clashes with notes, which never get one, so the notes folder would have to cancel it. “TLDR on long chat replies” never touches a note.

## Enforcement isn’t context

Hard rules don’t belong in context usually. After compaction or in a bloated context window, the agent could ignore them. Anything that must never happen should be enforced by the harness: permissions, hooks, sandboxing. That’s a coding problem, not a context problem.

Block the outcome, not the command. If the user only block `rm`, the agent can still delete files with `python -c`.

## Pruning

Context only stays lean if the user cut it on purpose: on a schedule, and after any bad output that stale context caused. The vault is in git, so nothing cut is lost.

**Rules (soul and AGENTS.md).** Cut a line when:

- It fails the delete test: most sessions would go just as well without it.
- The model now does it by default. Rules written for an older model turn into noise.
- The harness now enforces it.
- It’s a fact with a date or “currently” in it.

**Skills.** Every skill’s description loads every session, so:

- Archive a skill that hasn’t triggered in a long time.
- Merge two skills that trigger on the same tasks.
- Narrow a description that fires on the wrong tasks.

**Topic context.** Rewrite the state file when anything in it stops being true. Never prune the log. It’s history, and only what gets loaded has to stay lean.

## Quick checks before adding a line

- **Does it change most tasks at this layer?** If not, push it down.
- **Is it the content or a pointer to it?** A higher layer can say where something lives. The content itself lives lower.
- **Does it fight a layer above?** Fix the layer above. Don’t stack an override on top.
- **Is it a “never” rule?** Move it to the harness.
- **Is it raw log history?** Distill it into current state first.
