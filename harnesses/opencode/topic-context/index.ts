/**
 * Quiet topic import for OpenCode.
 * /context reads a topic folder into session instructions. It does not start a turn.
 * /wrap appends one devlog entry, then later runs in that session update that entry.
 */

import path from "node:path"
import { Plugin } from "@opencode/plugin"
import {
  KEY_PREFIX,
  NAME,
  agentLogPath,
  readTopic,
  receipt,
  today,
  topicDir,
  topicFromPath,
  topicNames,
  topicsDir,
} from "./topic.ts"

const PATH_KEYS = new Set(["path", "filePath", "file_path", "file"])
const FILE_TOOLS = new Set(["read", "write", "edit", "patch"])
const WRAP_KEY = "wrap-ran"

function wrapFiles(value: unknown): string[] {
  if (typeof value !== "string") return []
  try {
    const parsed = JSON.parse(value) as { files?: unknown }
    if (!Array.isArray(parsed.files)) return []
    return parsed.files.filter((file): file is string => typeof file === "string")
  } catch {
    return []
  }
}

function pathsIn(value: unknown, found: string[]) {
  if (!value || typeof value !== "object") return
  if (Array.isArray(value)) {
    for (const item of value) pathsIn(item, found)
    return
  }
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (PATH_KEYS.has(key) && typeof item === "string") found.push(item)
    else pathsIn(item, found)
  }
}

async function quiet(
  ctx: {
    session: {
      synthetic: (input: { sessionID: string; text: string; description?: string; resume?: boolean }) => Promise<unknown>
    }
  },
  sessionID: string,
  text: string,
) {
  await ctx.session.synthetic({ sessionID, text, description: text, resume: false })
}

export default Plugin.define({
  id: "topic-context",
  async setup(ctx) {
    const touched = new Map<string, Set<string>>()
    const imported = new Map<string, Set<string>>()
    const wrapped = new Set<string>()
    const add = (map: Map<string, Set<string>>, sessionID: string, topic: string) => {
      const set = map.get(sessionID) ?? new Set<string>()
      set.add(topic)
      map.set(sessionID, set)
    }

    await ctx.tool.hook("execute.before", async (event) => {
      if (!FILE_TOOLS.has(event.tool)) return
      const paths: string[] = []
      pathsIn(event.input, paths)
      if (paths.length === 0) return
      let cwd = ""
      try {
        const session = await ctx.session.get({ sessionID: event.sessionID })
        cwd = session.location.directory
      } catch {
        return
      }
      for (const filePath of paths) {
        const topic = topicFromPath(filePath, cwd)
        if (topic) add(touched, event.sessionID, topic)
      }
    })

    await ctx.command.transform((editor) => {
      editor.add({
        name: "context",
        description: "Import one or more topic folders into this session. Does not start a turn.",
        execute: async ({ sessionID, prompt }) => {
          const words = prompt.text.trim().split(/\s+/).filter(Boolean)
          if (words.length === 0) {
            const names = topicNames()
            const listed = names.length > 0 ? names.join(", ") : "none"
            await quiet(ctx, sessionID, `Usage: /context <topic> [topic...]. Topics: ${listed}`)
            return
          }
          const known = new Set(topicNames())
          for (const word of words) {
            if (!NAME.test(word)) {
              await quiet(ctx, sessionID, `Rejected topic name: ${word}`)
              continue
            }
            if (!known.has(word) || !topicDir(word)) {
              await quiet(ctx, sessionID, `Unknown topic: ${word}`)
              continue
            }
            const loaded = readTopic(word)
            if ("secret" in loaded) {
              await quiet(ctx, sessionID, `Skipped ${word}. Possible secret in ${loaded.secret}`)
              continue
            }
            await ctx.session.instructions.entry.put({
              sessionID,
              key: `${KEY_PREFIX}${word}`,
              value: loaded.content,
            })
            add(imported, sessionID, word)
            await quiet(ctx, sessionID, receipt(loaded.details))
          }
        },
      })

      editor.add({
        name: "wrap",
        description: "Write a devlog entry for topics used in this session and the Agent Log",
        execute: async ({ sessionID, delivery }) => {
          let logged: string[] | null = null
          try {
            const entries = await ctx.session.instructions.entry.list({ sessionID })
            const hit = entries.find((entry) => entry.key === WRAP_KEY)
            if (hit) logged = wrapFiles(hit.value)
          } catch {
            // The in-memory set still knows a wrap this process already sent.
          }
          const again = wrapped.has(sessionID) || logged !== null
          wrapped.add(sessionID)
          const topics = new Set<string>([...(imported.get(sessionID) ?? []), ...(touched.get(sessionID) ?? [])])
          try {
            const entries = await ctx.session.instructions.entry.list({ sessionID })
            for (const entry of entries) {
              if (typeof entry.key === "string" && entry.key.startsWith(KEY_PREFIX)) {
                topics.add(entry.key.slice(KEY_PREFIX.length))
              }
            }
          } catch {
            // The in-memory set still covers topics imported in this process.
          }
          const names = [...topics].filter((topic) => NAME.test(topic) && topicDir(topic)).sort()
          const files = names.map((topic) => path.join(topicsDir(), topic, "devlog.md"))
          const targets = [...files, agentLogPath()]
          const known = new Set(logged ?? [])
          const update = again ? targets.filter((file) => known.size === 0 || known.has(file)) : []
          const append = again ? targets.filter((file) => known.size > 0 && !known.has(file)) : targets
          try {
            await ctx.session.instructions.entry.put({
              sessionID,
              key: WRAP_KEY,
              value: JSON.stringify({ files: [...new Set([...(logged ?? []), ...targets])] }),
            })
          } catch {
            // The prompt still runs. The in-memory set keeps a second run in this process from appending again.
          }
          const date = today()
          const rules = [
            "## YYYY-MM-DD Short title",
            "- Did: what and why",
            "- Changed: each system, setting, or file, before → after",
            "- Undo: how to reverse it (live changes only)",
            "- Open: what is left",
            "",
            "Topic devlogs are newest first: entries go at the top, under the title.",
            "In Agent Log.md, keep one line for this session at the top: YYYY-MM-DD · topic · agent · what changed",
            "Update a topic's overview.md only if a standing fact changed, and then update its Last verified line.",
            "Never write secrets, keys, tokens, passwords, or raw command output.",
          ]
          const text = again
            ? [
                `Do not add a new heading. Today is ${date}.`,
                "Edit this session's entry (the newest, at the top) in each update file in place. Fold the later work into Did, Changed, and Open so that entry covers the whole session.",
                "Add one new entry only for the append files, and only if that list is not empty.",
                "",
                "Update:",
                ...(update.length > 0 ? update : ["(none)"]),
                "",
                "Append:",
                ...(append.length > 0 ? append : ["(none)"]),
                "",
                ...rules,
              ]
            : [
                `Log this session. Today is ${date}.`,
                ...targets,
                "",
                "For each topic devlog.md (if any) and the Agent Log:",
                ...rules,
              ]
          await ctx.session.prompt({
            sessionID,
            text: text.join("\n"),
            delivery,
          })
        },
      })
    })
  },
})
