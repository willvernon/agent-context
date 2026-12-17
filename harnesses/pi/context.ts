/**
 * On-command topic context loader.
 * /context reads a topic folder and stores it for the next prompt without starting a turn.
 * /wrap asks for a devlog entry on the topics this session used.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

// Names starting with _ (like _template) are not topics.
const NAME = /^[A-Za-z0-9-][A-Za-z0-9_-]*$/;
const ENTRY = /^## \d{4}-\d{2}-\d{2}/;
const SECRET = [
	/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
	/\b(?:sk-|ghp_|github_pat_|AKIA|xox[a-z]-)[A-Za-z0-9_-]{8,}/,
	/\b(?:password|token|secret|api_key)\b\s*[:=]\s*\S+/i,
];

type ContextDetails = {
	topic: string;
	files: string[];
	skipped: string[];
	approxTokens: number;
	devlogEntries: number;
};

function expandHome(raw: string): string {
	if (raw === "~") return homedir();
	if (raw.startsWith("~/")) return path.resolve(homedir(), raw.slice(2));
	return path.resolve(raw);
}

function configValue(key: "topics_dir" | "agent_log"): string | undefined {
	try {
		const file = path.join(homedir(), ".config", "agent-context", "config.json");
		const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
		const value = (parsed as Record<string, unknown>)[key];
		return typeof value === "string" && value.trim() ? value : undefined;
	} catch {
		return undefined;
	}
}

function topicsDir(): string {
	const raw = process.env.AGENT_TOPICS_DIR || configValue("topics_dir") || process.env.PI_TOPICS_DIR || "~/topics";
	return expandHome(raw);
}

function agentLogPath(): string {
	const raw = process.env.AGENT_LOG || configValue("agent_log") || process.env.PI_AGENTLOG_PATH;
	return raw ? expandHome(raw) : path.join(topicsDir(), "Agent Log.md");
}

function topicNames(): string[] {
	const dir = topicsDir();
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && NAME.test(entry.name))
		.map((entry) => entry.name)
		.sort();
}

function lastDevlog(text: string): { body: string; count: number } {
	const parts = text.split(/\n(?=## \d{4}-\d{2}-\d{2})/);
	const entries = parts.filter((part) => ENTRY.test(part.trim()));
	// Devlogs are newest first, so the latest 5 are at the top.
	const kept = entries.slice(0, 5);
	return { body: kept.join("\n").trim(), count: kept.length };
}

function maskLine(line: string): string {
	return line
		.replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g, "***REDACTED KEY HEADER***")
		.replace(/\b(sk-|ghp_|github_pat_|AKIA|xox[a-z]-)[A-Za-z0-9_-]{8,}/g, "$1***")
		.replace(/\b(password|token|secret|api_key)(\s*[:=]\s*)(\S+)/gi, "$1$2***");
}

function secretLine(text: string): string | null {
	const lines = text.split("\n");
	for (const line of lines) {
		if (SECRET.some((pattern) => pattern.test(line))) return maskLine(line);
	}
	return null;
}

function formatTokens(tokens: number): string {
	if (tokens >= 1000) return `~${(tokens / 1000).toFixed(1)}k`;
	return `~${tokens}`;
}

function receipt(details: ContextDetails): string {
	const names = details.files.map((file) =>
		file === "devlog.md" ? `devlog x${details.devlogEntries}` : file,
	);
	const listed = names.length > 0 ? names.join(", ") : "no files";
	let line = `imported ${details.topic} (${listed}) ${formatTokens(details.approxTokens)} tokens`;
	if (details.skipped.length > 0) line += `. skipped: ${details.skipped.join(", ")}`;
	return line;
}

function readTopic(topic: string): { content: string; details: ContextDetails } | { secret: string } {
	const dir = path.join(topicsDir(), topic);
	const files: string[] = [];
	const skipped: string[] = [];
	const sections: string[] = [];
	let devlogEntries = 0;

	for (const file of ["overview.md", "devlog.md"]) {
		const filePath = path.join(dir, file);
		if (!existsSync(filePath) || !statSync(filePath).isFile()) {
			skipped.push(file);
			continue;
		}
		const raw = readFileSync(filePath, "utf8");
		const body = file === "devlog.md" ? lastDevlog(raw).body : raw.trim();
		if (file === "devlog.md") devlogEntries = lastDevlog(raw).count;
		const hit = secretLine(file === "devlog.md" ? body : raw);
		if (hit) return { secret: `${file}: ${hit}` };
		files.push(file);
		if (body) sections.push(`${file}\n${body}`);
	}

	const content = [
		`<context topic="${topic}">`,
		"Saved notes for this topic. Use them instead of re-exploring. Verify a fact before acting on it.",
		`Other topics live in ${topicsDir()}. Read one if the task moves into it. Do not read across all of them at once.`,
		"If two topics conflict, ask me.",
		...sections,
		"</context>",
	].join("\n");

	return {
		content,
		details: {
			topic,
			files,
			skipped,
			approxTokens: Math.round(content.length / 4),
			devlogEntries,
		},
	};
}

function topicFromPath(filePath: string, cwd: string): string | null {
	const resolved = path.resolve(cwd, filePath);
	const rel = path.relative(topicsDir(), resolved);
	if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
	const topic = rel.split(path.sep)[0];
	return topic && NAME.test(topic) ? topic : null;
}

function topicsOnBranch(ctx: { sessionManager: { getBranch: () => unknown[] }; cwd: string }): string[] {
	const found: string[] = [];
	const add = (topic: string) => {
		if (!found.includes(topic)) found.push(topic);
	};
	for (const entry of ctx.sessionManager.getBranch() as Array<Record<string, any>>) {
		if (entry.type === "custom_message" && entry.customType === "context" && typeof entry.details?.topic === "string") {
			add(entry.details.topic);
		}
		if (entry.type !== "message" || entry.message?.role !== "assistant" || !Array.isArray(entry.message.content)) {
			continue;
		}
		for (const block of entry.message.content) {
			if (block?.type !== "toolCall") continue;
			if (block.name !== "read" && block.name !== "edit" && block.name !== "write") continue;
			const filePath = block.arguments?.path;
			if (typeof filePath !== "string") continue;
			const topic = topicFromPath(filePath, ctx.cwd);
			if (topic) add(topic);
		}
	}
	return found;
}

function wrapFilesOnBranch(ctx: { sessionManager: { getBranch: () => unknown[] } }): string[] | null {
	let logged: string[] | null = null;
	for (const entry of ctx.sessionManager.getBranch() as Array<Record<string, any>>) {
		if (entry.type !== "custom_message" || entry.customType !== "agent-context-wrap") continue;
		const files = entry.details?.files;
		logged = Array.isArray(files) ? files.filter((file): file is string => typeof file === "string") : [];
	}
	return logged;
}

function today(): string {
	const now = new Date();
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const day = String(now.getDate()).padStart(2, "0");
	return `${now.getFullYear()}-${month}-${day}`;
}

export default function (pi: ExtensionAPI) {
	pi.registerMessageRenderer("context", (message, options, theme) => {
		const details = message.details as ContextDetails | undefined;
		const line = details ? receipt(details) : "imported context";
		return new Text(theme.fg("success", line), options.outputPad, 0);
	});

	pi.registerCommand("context", {
		description: "Import one or more topic folders into this session. Does not start a turn.",
		getArgumentCompletions: (prefix: string) => {
			const endsWithSpace = /\s$/.test(prefix);
			const parts = prefix.trim().split(/\s+/).filter(Boolean);
			const stem = endsWithSpace ? "" : (parts.pop() ?? "");
			const names = topicNames().filter((name) => name.startsWith(stem));
			if (names.length === 0) return null;
			return names.map((name) => ({
				value: [...parts, name].join(" ") + " ",
				label: name,
			}));
		},
		handler: async (args, ctx) => {
			const words = args.trim().split(/\s+/).filter(Boolean);
			if (words.length === 0) {
				const names = topicNames();
				ctx.ui.notify(`Usage: /context <topic> [topic...]. Topics: ${names.join(", ") || "none"}`, "info");
				return;
			}
			const known = new Set(topicNames());
			for (const word of words) {
				if (!NAME.test(word)) {
					ctx.ui.notify(`Rejected topic name: ${word}`, "warning");
					continue;
				}
				if (!known.has(word)) {
					ctx.ui.notify(`Unknown topic: ${word}`, "warning");
					continue;
				}
				const loaded = readTopic(word);
				if ("secret" in loaded) {
					ctx.ui.notify(`Skipped ${word}. Possible secret in ${loaded.secret}`, "warning");
					continue;
				}
				pi.sendMessage(
					{
						customType: "context",
						content: loaded.content,
						display: true,
						details: loaded.details,
					},
					{ triggerTurn: false },
				);
			}
		},
	});

	pi.registerCommand("wrap", {
		description: "Write a devlog entry for topics used in this session and a line in the Agent Log",
		handler: async (_args, ctx) => {
			const topics = topicsOnBranch(ctx);
			if (!ctx.isIdle()) {
				ctx.ui.notify("Wait until this turn finishes, then run /wrap", "warning");
				return;
			}
			const logged = wrapFilesOnBranch(ctx);
			const again = logged !== null;
			const files = topics.map((topic) => path.join(topicsDir(), topic, "devlog.md"));
			const targets = [...files, agentLogPath()];
			const known = new Set(logged ?? []);
			const update = again ? targets.filter((file) => known.size === 0 || known.has(file)) : [];
			const append = again ? targets.filter((file) => known.size > 0 && !known.has(file)) : targets;
			pi.sendMessage(
				{
					customType: "agent-context-wrap",
					content: "Agent Context wrap targets",
					display: false,
					details: { files: [...new Set([...(logged ?? []), ...targets])] },
				},
				{ triggerTurn: false },
			);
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
			];
			const text = again
				? [
						`Do not add a new heading. Today is ${today()}.`,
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
						`Log this session. Today is ${today()}.`,
						...targets,
						"",
						"For each topic devlog.md (if any) and the Agent Log:",
						...rules,
					];
			pi.sendUserMessage(text.join("\n"));
		},
	});
}
