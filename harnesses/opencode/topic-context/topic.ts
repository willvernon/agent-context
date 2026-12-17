import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"

// Names starting with _ (like _template) are not topics.
export const NAME = /^[A-Za-z0-9-][A-Za-z0-9_-]*$/
const ENTRY = /^## \d{4}-\d{2}-\d{2}/
export const KEY_PREFIX = "topic-"
const MAX_BYTES = 256 * 1024
const SECRET = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
  /\b(?:sk-|ghp_|github_pat_|AKIA|xox[a-z]-)[A-Za-z0-9_-]{8,}/,
  /\b(?:password|token|secret|api_key)\b\s*[:=]\s*\S+/i,
]

export type Details = {
  topic: string
  files: string[]
  skipped: string[]
  approxTokens: number
  devlogEntries: number
  truncated: boolean
}

export type Loaded = { content: string; details: Details } | { secret: string }

function expandHome(raw: string): string {
  if (raw === "~") return homedir()
  if (raw.startsWith("~/")) return path.resolve(homedir(), raw.slice(2))
  return path.resolve(raw)
}

function configValue(key: "topics_dir" | "agent_log"): string | undefined {
  try {
    const file = path.join(homedir(), ".config", "agent-context", "config.json")
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"))
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined
    const value = (parsed as Record<string, unknown>)[key]
    return typeof value === "string" && value.trim() ? value : undefined
  } catch {
    return undefined
  }
}

export function topicsDir(): string {
  const configured = configValue("topics_dir")
  const legacy = process.env.OPENCODE_TOPICS_DIR || process.env.PI_TOPICS_DIR
  return expandHome(process.env.AGENT_TOPICS_DIR || configured || legacy || "~/topics")
}

export function agentLogPath(): string {
  const configured = configValue("agent_log")
  const legacy = process.env.OPENCODE_AGENTLOG_PATH || process.env.PI_AGENTLOG_PATH
  const raw = process.env.AGENT_LOG || configured || legacy
  return raw ? expandHome(raw) : path.join(topicsDir(), "Agent Log.md")
}

export function topicNames(): string[] {
  const dir = topicsDir()
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && NAME.test(entry.name))
    .map((entry) => entry.name)
    .sort()
}

export function topicDir(topic: string): string | null {
  if (!NAME.test(topic)) return null
  const root = topicsDir()
  if (!existsSync(root)) return null
  const dir = path.resolve(root, topic)
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return null
  const realRoot = realpathSync(root)
  const real = realpathSync(dir)
  if (real !== realRoot && !real.startsWith(realRoot + path.sep)) return null
  return real
}

function lastDevlog(text: string): { body: string; count: number } {
  const parts = text.split(/\n(?=## \d{4}-\d{2}-\d{2})/)
  const entries = parts.filter((part) => ENTRY.test(part.trim()))
  // Devlogs are newest first, so the latest 5 are at the top.
  const kept = entries.slice(0, 5)
  return { body: kept.join("\n").trim(), count: kept.length }
}

function maskLine(line: string): string {
  return line
    .replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g, "***REDACTED KEY HEADER***")
    .replace(/\b(sk-|ghp_|github_pat_|AKIA|xox[a-z]-)[A-Za-z0-9_-]{8,}/g, "$1***")
    .replace(/\b(password|token|secret|api_key)(\s*[:=]\s*)(\S+)/gi, "$1$2***")
}

function secretLine(text: string): string | null {
  for (const line of text.split("\n")) {
    if (SECRET.some((pattern) => pattern.test(line))) return maskLine(line)
  }
  return null
}

export function receipt(details: Details): string {
  const names = details.files.map((file) => (file === "devlog.md" ? `devlog x${details.devlogEntries}` : file))
  const listed = names.length > 0 ? names.join(", ") : "no files"
  let line = `imported ${details.topic} (${listed}) ~${details.approxTokens >= 1000 ? (details.approxTokens / 1000).toFixed(1) + "k" : details.approxTokens} tokens`
  if (details.skipped.length > 0) line += `. skipped: ${details.skipped.join(", ")}`
  if (details.truncated) line += ". truncated to fit"
  return line
}

function render(topic: string, sections: string[]): string {
  return [
    `<context topic="${topic}">`,
    "Saved notes for this topic. Use them instead of re-exploring. Verify a fact before acting on it.",
    `Other topics live in ${topicsDir()}. Read one if the task moves into it. Do not read across all of them at once.`,
    "If two topics conflict, ask me.",
    ...sections,
    "</context>",
  ].join("\n")
}

export function readTopic(topic: string): Loaded {
  const dir = topicDir(topic)
  if (!dir) return { secret: "missing topic" }
  const files: string[] = []
  const skipped: string[] = []
  const sections: string[] = []
  let devlogEntries = 0
  let truncated = false

  for (const file of ["overview.md", "devlog.md"]) {
    const filePath = path.join(dir, file)
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      skipped.push(file)
      continue
    }
    const raw = readFileSync(filePath, "utf8")
    const body = file === "devlog.md" ? lastDevlog(raw).body : raw.trim()
    if (file === "devlog.md") devlogEntries = lastDevlog(raw).count
    const hit = secretLine(file === "devlog.md" ? body : raw)
    if (hit) return { secret: `${file}: ${hit}` }
    files.push(file)
    if (body) sections.push(`${file}\n${body}`)
  }

  let kept = sections
  let content = render(topic, kept)
  if (Buffer.byteLength(content) > MAX_BYTES) {
    truncated = true
    kept = kept.filter((section) => !section.startsWith("devlog.md\n"))
    content = render(topic, kept)
    const index = files.indexOf("devlog.md")
    if (index >= 0) files.splice(index, 1)
  }
  if (Buffer.byteLength(content) > MAX_BYTES) {
    content = Buffer.from(content).subarray(0, MAX_BYTES - 80).toString("utf8") + "\n[truncated]\n</context>"
  }

  return {
    content,
    details: {
      topic,
      files,
      skipped,
      approxTokens: Math.round(content.length / 4),
      devlogEntries,
      truncated,
    },
  }
}

export function topicFromPath(filePath: string, cwd: string): string | null {
  let resolved = path.resolve(cwd, filePath)
  try {
    resolved = realpathSync(resolved)
  } catch {
    // A new file has no real path yet. The resolved path still names the topic.
  }
  const root = topicsDir()
  if (!existsSync(root)) return null
  const realRoot = realpathSync(root)
  const rel = path.relative(realRoot, resolved)
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null
  const topic = rel.split(path.sep)[0]
  return topic && NAME.test(topic) ? topic : null
}

export function today(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}
