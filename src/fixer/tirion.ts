import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { resolveBin } from "../util/bin.js";
import { stripTrailingSlashes } from "../util/strings.js";
import {
  SubagentSupervisor,
  createShellSubagentProfile,
  FileSubagentSessionStore,
  LocalSandbox,
} from "@future-agi/omega-core";
import type { Case } from "../cases/model.js";
import type { ModelRotation, ModelEntry } from "./models.js";
import { extractRegexLiteralFromSource, extractRegexLiteralsFromLine } from "../agents/index.js";

export interface FixResultShape {
  ok: boolean;
  newSource?: string;
  newFlags?: string;
  sessionId?: string;
  outcome: string;
  exitCode: number;
  attempts: number;
  changedFiles: string[];
  error?: string;
  model?: string;
  costUsd?: number;
}

const TIRION_TIMEOUT_MS = 900_000;
const TASK_PREVIEW_LIMIT = 120;



export interface TirionRunInput {
  caseRecord: Case;
  worktree: string;
  attackPreview: string;
  attackLength: number;
  growth: { len: number; ms: number | "timeout" }[];
  memoryHints: string[];
  retryFacts?: string;
  caseDir: string;
  sonarRule?: string;
  sonarIssueKey?: string;
  sourceLineText?: string;
  rotation?: ModelRotation;
}

export interface TirionRunOutput {
  result: FixResultShape;
  stdout: string;
}

export function resolveTirionBin(env: NodeJS.ProcessEnv = process.env): string {
  const value = env.TIRION_BIN;
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }
  return "tirion";
}

export function ensureStoreKey(cwd: string = process.cwd()): string {
  const envKey = process.env.OMEGA_STORE_KEY;
  if (typeof envKey === "string" && envKey.trim().length > 0) {
    return envKey;
  }
  if (process.env.OMEGA_HOME && process.env.OMEGA_HOME.trim().length > 0) {
    return process.env.OMEGA_STORE_KEY ?? "";
  }
  const keyDir = path.join(cwd, ".backtrack");
  const keyFile = path.join(keyDir, "omega-store.key");
  try {
    const existing = fs.readFileSync(keyFile, "utf-8").trim();
    if (existing.length > 0) {
      process.env.OMEGA_STORE_KEY = existing;
      return existing;
    }
  } catch {
    // No usable key file yet; create one below.
  }
  fs.mkdirSync(keyDir, { recursive: true });
  const key = crypto.randomBytes(32).toString("base64");
  fs.writeFileSync(keyFile, key, { encoding: "utf-8", mode: 0o600 });
  process.env.OMEGA_STORE_KEY = key;
  return key;
}

export function pickEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const allowPrefixes = ["TIRION_"];
  const allowExact = new Set([
    "OPENAI_API_KEY",
    "ANTHROPIC_API_KEY",
    "GOOGLE_API_KEY",
    "GEMINI_API_KEY",
    "AZURE_OPENAI_API_KEY",
    "AZURE_OPENAI_ENDPOINT",
    "MISTRAL_API_KEY",
    "GROQ_API_KEY",
    "OPENROUTER_API_KEY",
    "TOGETHER_API_KEY",
    "DEEPSEEK_API_KEY",
    "XAI_API_KEY",
    "COHERE_API_KEY",
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "AWS_SESSION_TOKEN",
    "AWS_REGION",
    "AWS_DEFAULT_REGION",
    "MODEL",
    "MODEL_PROVIDER",
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "NO_PROXY",
    "SYSTEMROOT",
    "WINDIR",
    "PATH",
    "Path",
    "HOME",
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "HOMEDRIVE",
    "HOMEPATH",
    "TMP",
    "TEMP",
    "ComSpec",
    "PATHEXT",
  ]);
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (typeof value !== "string") {
      continue;
    }
    if (allowExact.has(key) || allowPrefixes.some((p) => key.startsWith(p))) {
      out[key] = value;
    }
  }
  return out;
}

function extractSourceLineText(worktree: string, file: string, line: number): string {
  const abs = path.isAbsolute(file) ? file : path.join(worktree, file);
  try {
    const content = fs.readFileSync(abs, 'utf-8');
    const lines = content.split(/\r?\n/);
    const idx = Math.max(0, line - 1);
    return lines[idx] ?? '';
  } catch {
    return '';
  }
}

export function modelArgs(rotation?: ModelRotation): string[] {
  if (!rotation) {
    return [];
  }
  const current = rotation.current();
  return ["--build-provider-profile", current.profile, "--build-base-model", current.model];
}

export function buildTaskMarkdown(input: TirionRunInput): string {
  const preview = input.attackPreview.slice(0, TASK_PREVIEW_LIMIT);
  const growthLines = input.growth
    .map((g) => `- len=${g.len} ms=${String(g.ms)}`)
    .join("\n");
  const hints = input.memoryHints.slice(0, 3);
  const hintsBlock =
    hints.length > 0
      ? hints.map((h, i) => `${i + 1}. ${h}`).join("\n")
      : "(none)";
  const retryBlock = input.retryFacts
    ? `\n## Retry facts (previous attempt failed)\n${input.retryFacts}\n`
    : "";
  const sourceLine = input.sourceLineText ?? extractSourceLineText(input.worktree, input.caseRecord.file, input.caseRecord.line);
  const sourceLineBlock = sourceLine.length > 0 ? sourceLine : '(unavailable)';

  const sonarRule = input.sonarRule ?? (input.caseRecord as { sonarRule?: string }).sonarRule ?? 'n/a';
  const sonarIssueKey = input.sonarIssueKey ?? (input.caseRecord as { sonarIssueKey?: string }).sonarIssueKey ?? 'n/a';

  return `# Fix catastrophic regex backtracking

## Case
- caseId: ${input.caseRecord.id}
- file: ${input.caseRecord.file}
- line: ${input.caseRecord.line}
- sonarRule: ${sonarRule}
- sonarIssueKey: ${sonarIssueKey}
- exact source line (${input.caseRecord.line}): ${sourceLineBlock}
- full regex literal to replace: /${input.caseRecord.pattern}/${input.caseRecord.flags}

## Attack evidence
- attack preview (first ${TASK_PREVIEW_LIMIT} chars): ${JSON.stringify(preview)}
- attack string length: ${input.attackLength}
- growth curve (input length -> time):
${growthLines || "- (no growth data)"}

## Constraints
- Rewrite ONLY this regex so it runs in linear time and matches exactly the same strings.
- Change only that regex literal (same location in the flagged file).
- Prefer possessive-free JS-compatible patterns.
- Classic safe rewrites: remove nested or overlapping quantifiers, make adjacent repeats match disjoint character sets, or unroll the loop (\`a+(?:b a+)*\` style).
- Do not add a semver-major dependency.
- Keep the public API the same.
- Do not touch other code.
- Keep tests passing.
${retryBlock}
## Tools
- Never run the original regex on the attack string or on any input longer than 30 characters: it freezes for minutes. That slowness is the bug you are fixing.
- Do not time anything. Backtrack's Witness measures the old and new regex after you finish, in a sandbox with a hard timeout.
- Make the edit first. If you want to check behaviour, compare old and new regex only on short inputs (under 30 characters), for example the strings in the target's tests.
- Aim to finish in under 5 minutes.
- You must not run \`npm install\`.
- You must not use the network.
- You must not commit.
- Finish with a one-line summary of what changed.

## Rewrite patterns that passed before (memory hints)
${hintsBlock}

## Output
Edit the flagged regex in the target file only. Replace the full regex literal shown above with the safe equivalent. When done, print a short summary of what changed.
`;
}

export function writeTaskFile(input: TirionRunInput): string {
  fs.mkdirSync(input.caseDir, { recursive: true });
  const taskPath = path.join(input.caseDir, "tirion-task.md");
  fs.writeFileSync(taskPath, buildTaskMarkdown(input), "utf-8");
  return taskPath;
}

interface TirionStdoutPayload {
  final_text?: string;
  outcome?: string;
  session_id?: string;
  usage?: unknown;
  estimated_usd?: unknown;
  cost_usd?: unknown;
  costUsd?: unknown;
}

export function parseTirionStdout(stdout: string): TirionStdoutPayload | null {
  const lines = stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (!line.startsWith("{") || !line.endsWith("}")) {
      continue;
    }
    try {
      const parsed = JSON.parse(line) as unknown;
      if (parsed && typeof parsed === "object") {
        return parsed as TirionStdoutPayload;
      }
    } catch {
      // try previous line
    }
  }
  return null;
}

function isAsciiLetter(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isFileNameChar(code: number): boolean {
  // [A-Za-z0-9_./\\-]
  return (
    isAsciiLetter(code) ||
    isDigit(code) ||
    code === 95 /* _ */ ||
    code === 46 /* . */ ||
    code === 47 /* / */ ||
    code === 92 /* \ */ ||
    code === 45 /* - */
  );
}

function isFileNameTailChar(code: number): boolean {
  // [A-Za-z0-9]
  return isAsciiLetter(code) || isDigit(code);
}

function isWhitespace(code: number): boolean {
  // \s in JS
  return (
    code === 32 ||
    code === 9 ||
    code === 10 ||
    code === 13 ||
    code === 12 ||
    code === 11 ||
    code === 160 ||
    code === 0x1680 ||
    (code >= 0x2000 && code <= 0x200a) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x202f ||
    code === 0x205f ||
    code === 0x3000 ||
    code === 0xfeff
  );
}

function lowerAsciiChar(code: number): number {
  if (code >= 65 && code <= 90) {
    return code + 32;
  }
  return code;
}

function matchesKeywordAt(text: string, index: number, keyword: string): boolean {
  if (index + keyword.length > text.length) {
    return false;
  }
  for (let i = 0; i < keyword.length; i += 1) {
    if (lowerAsciiChar(text.charCodeAt(index + i)) !== keyword.charCodeAt(i)) {
      return false;
    }
  }
  return true;
}

const CHANGE_KEYWORDS = ["modified", "changed", "edited", "updated", "wrote"] as const;

function scanFileToken(text: string, start: number): { token: string; end: number } | null {
  // Replicates greedy regex capture: ([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)
  // Greedy: consume as many filename chars as possible, then backtrack so the
  // capture ends with '.' followed by one or more [A-Za-z0-9].
  let limit = start;
  while (limit < text.length && isFileNameChar(text.charCodeAt(limit))) {
    limit += 1;
  }
  for (let end = limit; end > start; end -= 1) {
    // find rightmost dot such that suffix is alnum+
    let dot = -1;
    for (let k = end - 1; k >= start; k -= 1) {
      if (text.charCodeAt(k) === 46 /* . */) {
        dot = k;
        break;
      }
    }
    if (dot < 0 || dot === start) {
      // no dot or dot is first char (would mean empty prefix before dot in capture? prefix is [start,dot) length >=1 required)
      // but dot==start means prefix is empty; regex requires [A-Za-z0-9_./\\-]+ before dot so prefix length>=1
      if (dot === start) {
        // try earlier dot? no, this is the rightmost dot in [start,end)
        // but maybe there is no valid split
      }
      // if no dot at all, cannot match
      if (dot < 0) {
        return null;
      }
    }
    if (dot <= start) {
      continue;
    }
    let allAlnum = dot + 1 < end;
    for (let k = dot + 1; k < end; k += 1) {
      if (!isFileNameTailChar(text.charCodeAt(k))) {
        allAlnum = false;
        break;
      }
    }
    if (allAlnum) {
      return { token: text.slice(start, end), end };
    }
  }
  return null;
}

function tryMatchAt(text: string, i: number, keyword: string): { token: string; end: number } | null {
  if (!matchesKeywordAt(text, i, keyword)) {
    return null;
  }
  let j = i + keyword.length;
  const wsStart = j;
  // \s*
  while (j < text.length && isWhitespace(text.charCodeAt(j))) {
    j += 1;
  }
  const wsAfterStar = j;
  // optional ':'
  let hasColon = false;
  if (j < text.length && text.charCodeAt(j) === 58 /* : */) {
    j += 1;
    hasColon = true;
  }
  // \s+ (one or more required)
  const beforeMandatoryWs = j;
  while (j < text.length && isWhitespace(text.charCodeAt(j))) {
    j += 1;
  }
  if (j === beforeMandatoryWs) {
    // No whitespace after colon/after star. But if there was no colon and \s* consumed some,
    // regex backtracking lets \s+ take one char from \s*'s match.
    if (!hasColon && wsAfterStar > wsStart) {
      // backtrack: \s* gives back one char to \s+, token starts at wsAfterStar (same position)
      // j is already wsAfterStar
    } else {
      return null;
    }
  }
  const scanned = scanFileToken(text, j);
  if (scanned === null) {
    return null;
  }
  return scanned;
}

function collectPatternMatches(text: string, keywords: readonly string[]): string[] {
  // Mirrors: let m; while ((m = re.exec(text)) !== null) out.push(m[1]);
  // The regex tries to match at each position left-to-right; on success lastIndex
  // advances to end of the full match, on failure it advances by 1.
  // For alternation (kw1|kw2|...) the engine tries alternatives in order at the same position.
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    let matched: { token: string; end: number } | null = null;
    for (const keyword of keywords) {
      matched = tryMatchAt(text, i, keyword);
      if (matched !== null) {
        break;
      }
    }
    if (matched === null) {
      i += 1;
      continue;
    }
    out.push(matched.token.replace(/\\/g, "/"));
    // RegExp.exec with /g advances lastIndex to end of full match.
    i = matched.end;
  }
  return out;
}

export function extractChangedFilesFromText(text: string): string[] {
  const files = new Set<string>();
  // First pattern: (modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)
  for (const f of collectPatternMatches(text, CHANGE_KEYWORDS)) {
    files.add(f);
  }
  // Second pattern: file\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)
  for (const f of collectPatternMatches(text, ["file"])) {
    files.add(f);
  }
  return [...files];
}

export function normalizeChangedFiles(files: string[], worktree: string): string[] {
  const out: string[] = [];
  const worktreeSlashed = stripTrailingSlashes(worktree.replace(/\\/g, "/"));
  for (const f of files) {
    let slashed = f.replace(/\\/g, "/").trim();
    if (slashed.length === 0) {
      continue;
    }
    if (slashed.toLowerCase().startsWith(worktreeSlashed.toLowerCase() + "/")) {
      slashed = slashed.slice(worktreeSlashed.length + 1);
    }
    if (slashed.startsWith("./")) {
      slashed = slashed.slice(2);
    }
    // Ignore our own case artifact directory.
    if (slashed === ".backtrack" || slashed.startsWith(".backtrack/")) {
      continue;
    }
    out.push(slashed);
  }
  return [...new Set(out)];
}

export function detectChangedFiles(
  worktree: string,
  flaggedFile: string,
  stdout: string,
): string[] {
  try {
    const r = spawnSync(resolveBin("git"), ["status", "--porcelain"], {
      cwd: worktree,
      encoding: "utf-8",
    });
    if (!r.error && r.status === 0) {
      const names = String(r.stdout || "")
        .split(/\r?\n/)
        .map((s) => s.trimEnd())
        .filter((s) => s.length > 0)
        .map((s) => {
          const raw = s.slice(3);
          const arrow = raw.indexOf(" -> ");
          return arrow >= 0 ? raw.slice(arrow + 4) : raw;
        })
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      const normalized = normalizeChangedFiles(names, worktree);
      if (normalized.length > 0) {
        return normalized;
      }
      // git status ran but only showed .backtrack/ (ignored) or nothing: fall through.
    }
  } catch {
    // fall back to stdout parsing
  }

  const fromStdout = extractChangedFilesFromText(stdout);
  if (fromStdout.length > 0) {
    const normalized = normalizeChangedFiles(fromStdout, worktree);
    if (normalized.length > 0) {
      return normalized;
    }
  }
  // No detectable changes outside our artifacts.
  return [];
}

export function isAllowedChange(
  changedFiles: string[],
  flaggedFile: string,
): { ok: boolean; reason?: string } {
  if (changedFiles.length === 0) {
    return { ok: false, reason: "Tirion made no detectable file changes" };
  }
  const normalizedFlagged = flaggedFile.replace(/\\/g, "/").replace(/^\.\//, "");
  const normalized = changedFiles.map((f) => f.replace(/\\/g, "/").replace(/^\.\//, ""));
  const unique = [...new Set(normalized)];
  if (unique.length !== 1) {
    return {
      ok: false,
      reason: `Tirion touched disallowed files: ${unique.join(", ")}`,
    };
  }
  const only = unique[0];
  if (only !== normalizedFlagged) {
    const flaggedEndsWithOnly = normalizedFlagged.endsWith("/" + only);
    const onlyEndsWithFlagged = only.endsWith("/" + normalizedFlagged);
    if (!flaggedEndsWithOnly && !onlyEndsWithFlagged) {
      return {
        ok: false,
        reason: `Tirion touched disallowed file: ${only} (expected ${normalizedFlagged})`,
      };
    }
  }
  return { ok: true };
}

function countChangedLineHunks(original: string, updated: string): number {
  const a = original.split(/\r?\n/);
  const b = updated.split(/\r?\n/);
  let hunks = 0;
  let inHunk = false;
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    const av = i < a.length ? a[i] : undefined;
    const bv = i < b.length ? b[i] : undefined;
    if (av !== bv) {
      if (!inHunk) {
        hunks += 1;
        inHunk = true;
      }
    } else {
      inHunk = false;
    }
  }
  return hunks;
}

export function validateSingleRegexLineEdit(
  worktree: string,
  flaggedFile: string,
  originalContent: string | null,
): { ok: boolean; reason?: string } {
  if (originalContent === null) {
    return { ok: true };
  }
  const abs = path.isAbsolute(flaggedFile) ? flaggedFile : path.join(worktree, flaggedFile);
  let updated: string;
  try {
    updated = fs.readFileSync(abs, "utf-8");
  } catch (err) {
    return { ok: false, reason: `Could not read updated file: ${String(err)}` };
  }
  if (originalContent === updated) {
    return { ok: false, reason: "Tirion did not change the flagged file" };
  }
  const hunks = countChangedLineHunks(originalContent, updated);
  if (hunks > 2) {
    return {
      ok: false,
      reason: `Tirion changed more than the regex location (${hunks} changed hunks)`,
    };
  }
  return { ok: true };
}

export function readRegexFromFile(
  worktree: string,
  flaggedFile: string,
  line: number,
  originalSource: string,
  originalContent: string | null = null,
): { newSource?: string; newFlags?: string; error?: string } {
  const abs = path.isAbsolute(flaggedFile) ? flaggedFile : path.join(worktree, flaggedFile);
  let content: string;
  try {
    content = fs.readFileSync(abs, "utf-8");
  } catch (err) {
    return { error: `Could not read flagged file: ${String(err)}` };
  }

  const totalLines = content.split(/\r?\n/).length;
  const idx = Math.max(0, line - 1);
  if (totalLines === 0) {
    return { error: "Tirion did not change the flagged regex" };
  }

  // Look at the flagged line first, then at most 3 lines above and below (Tirion may reformat).
  // The flagged line is authoritative: if it still contains the original regex unchanged, treat
  // the case as unchanged even if another line in the window has a different regex.
  const flaggedLineNo = idx + 1;

  if (originalContent !== null) {
    const originalLiterals = extractRegexLiteralsFromLine(originalContent, flaggedLineNo, abs);
    const updatedLiterals = extractRegexLiteralsFromLine(content, flaggedLineNo, abs);
    let k = -1;
    for (let i = 0; i < originalLiterals.length; i += 1) {
      if (originalLiterals[i].pattern === originalSource) {
        k = i;
        break;
      }
    }
    if (k !== -1 && originalLiterals.length === updatedLiterals.length) {
      const picked = updatedLiterals[k];
      if (picked) {
        if (picked.pattern === originalSource) {
          return { error: "Tirion did not change the flagged regex" };
        }
        return { newSource: picked.pattern, newFlags: picked.flags };
      }
    }
    // k not found or counts differ: fall back to current behaviour below.
  }

  const flaggedFound = extractRegexLiteralFromSource(content, flaggedLineNo, undefined, abs);
  if (flaggedFound) {
    if (flaggedFound.pattern !== originalSource) {
      return { newSource: flaggedFound.pattern, newFlags: flaggedFound.flags };
    }
    return { error: "Tirion did not change the flagged regex" };
  }

  const ordered: number[] = [];
  const push = (i: number): void => {
    if (i < 0 || i >= totalLines) return;
    if (i === idx) return;
    if (!ordered.includes(i)) ordered.push(i);
  };
  for (let d = 1; d <= 3; d += 1) {
    push(idx - d);
    push(idx + d);
  }

  let sawRegexInWindow = false;
  for (const i of ordered) {
    const lineNo = i + 1;
    const found = extractRegexLiteralFromSource(content, lineNo, undefined, abs);
    if (!found) {
      continue;
    }
    sawRegexInWindow = true;
    if (found.pattern !== originalSource) {
      return { newSource: found.pattern, newFlags: found.flags };
    }
  }

  if (sawRegexInWindow) {
    return { error: "Tirion did not change the flagged regex" };
  }
  return { error: "Tirion did not change the flagged regex" };
}

function readFileOrNull(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

function resolveCommandAndArgs(
  tirionBin: string,
  args: string[],
): { command: string; args: string[] } {
  const lower = tirionBin.toLowerCase();
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) {
    return { command: process.execPath, args: [tirionBin, ...args] };
  }
  if (process.platform === "win32" && (lower.endsWith(".cmd") || lower.endsWith(".bat"))) {
    return { command: "cmd.exe", args: ["/d", "/s", "/c", tirionBin, ...args] };
  }
  return { command: tirionBin, args };
}

export async function runTirionOnce(input: TirionRunInput): Promise<TirionRunOutput> {
  const tirionBin = resolveTirionBin();
  const taskPath = writeTaskFile(input);
  const caseDir = input.caseDir;
  fs.mkdirSync(caseDir, { recursive: true });

  const flaggedAbs = path.isAbsolute(input.caseRecord.file)
    ? input.caseRecord.file
    : path.join(input.worktree, input.caseRecord.file);
  const originalContent = readFileOrNull(flaggedAbs);

  ensureStoreKey();
  const storePath = path.join(caseDir, "tirion-session.json");
  const store = new FileSubagentSessionStore(storePath);
  const supervisor = new SubagentSupervisor({
    store,
    supervisorId: `fixer-${input.caseRecord.id}`,
  });

  const tirionArgs: string[] = [
    "--prompt",
    `@${taskPath}`,
    "--format",
    "result-json",
    "--prompt-permission-mode",
    "allow-and-record",
    "--access",
    "workspace",
    "--timeout",
    "900",
    "--cd",
    input.worktree,
  ];
  
  // Add model rotation args if rotation is provided
  const modelArg = input.rotation ? input.rotation.current() : undefined;
  tirionArgs.push(...modelArgs(input.rotation));
  const resolved = resolveCommandAndArgs(tirionBin, tirionArgs);

  const profile = createShellSubagentProfile({
    id: `tirion-fixer-${input.caseRecord.id}`,
    name: "tirion-regex-fixer",
    runtime: "shell",
    command: resolved.command,
    args: resolved.args,
    cwd: input.worktree,
    env: pickEnv(process.env),
    timeoutMs: TIRION_TIMEOUT_MS + 30_000,
    description: "Run Tirion to rewrite one flagged regex in a worktree",
  });

  const sandbox = new LocalSandbox({
    mode: "local",
    root: input.worktree,
    inheritEnv: false,
    env: pickEnv(process.env),
  });

  let stdout = "";
  let stderr = "";
  let exitCode = 1;
  let outcome = "failed";
  let sessionId: string | undefined;
  let error: string | undefined;

  try {
    const started = await supervisor.start({
      task: buildTaskMarkdown(input),
      profile,
      sandbox,
      cwd: input.worktree,
      timeoutMs: TIRION_TIMEOUT_MS + 30_000,
      env: pickEnv(process.env),
    });
    const finished = await supervisor.wait(started.id);
    const runResult = finished.result;
    stdout = runResult?.stdout ?? "";
    stderr = runResult?.stderr ?? "";
    exitCode = typeof runResult?.exitCode === "number" ? runResult.exitCode : 1;
    sessionId = started.id;
    if (runResult?.timedOut) {
      outcome = "timeout";
      exitCode = 143;
    } else if (runResult?.status === "succeeded") {
      outcome = "ok";
    } else if (runResult?.status) {
      outcome = runResult.status;
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    outcome = "failed";
    exitCode = 1;
  } finally {
    try {
      await sandbox.dispose();
    } catch {
      // ignore sandbox cleanup errors
    }
    try {
      supervisor.dispose();
    } catch {
      // ignore supervisor cleanup errors
    }
  }

  const parsed = parseTirionStdout(stdout);
  if (parsed?.session_id && typeof parsed.session_id === "string") {
    sessionId = parsed.session_id;
  }
  if (parsed?.outcome && typeof parsed.outcome === "string") {
    outcome = parsed.outcome;
  }

  const combinedOutput = [stdout, stderr].filter((s) => s.length > 0).join("\n");
  const rawChanged = detectChangedFiles(input.worktree, input.caseRecord.file, combinedOutput);
  const changedFiles = normalizeChangedFiles(rawChanged, input.worktree);

  const allowed = isAllowedChange(changedFiles, input.caseRecord.file);
  const lineEdit = allowed.ok
    ? validateSingleRegexLineEdit(input.worktree, input.caseRecord.file, originalContent)
    : { ok: false, reason: allowed.reason };

  const statusOk = exitCode === 0 && !error;

  let newSource: string | undefined;
  let newFlags: string | undefined;
  let validationError: string | undefined = lineEdit.ok ? undefined : lineEdit.reason;

  if (statusOk && lineEdit.ok) {
    const extracted = readRegexFromFile(
      input.worktree,
      input.caseRecord.file,
      input.caseRecord.line,
      input.caseRecord.pattern,
      originalContent,
    );
    newSource = extracted.newSource;
    newFlags = extracted.newFlags;
    if (extracted.error) {
      validationError = extracted.error;
    }
  }

  const ok = statusOk && lineEdit.ok && !validationError;
  let finalError = error ?? validationError;
  // When Tirion exited unsuccessfully and produced no valid edit, prefer the real
  // process outcome over the generic "no detectable file changes" message so the
  // caller can report why Tirion failed (permission denial, timeout, etc.).
  if (!ok && !error && !statusOk) {
    const detailParts: string[] = [];
    if (outcome && outcome !== "ok" && outcome !== "failed") {
      detailParts.push('outcome=' + String(outcome));
    }
    if (stderr.trim().length > 0) {
      const stderrTail = stderr.trim().replace(/\s+/g, " ").slice(-500);
      detailParts.push(stderrTail);
    }
    if (validationError && validationError !== "Tirion made no detectable file changes") {
      detailParts.push(validationError);
    }
    if (detailParts.length > 0) {
      finalError = detailParts.join("; ");
    } else if (validationError) {
      finalError = validationError;
    }
  }

  function asFiniteNumber(v: unknown): number | undefined {
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
    if (typeof v === "string" && v.trim().length > 0) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) return n;
    }
    return undefined;
  }
  function extractCostUsd(payload: TirionStdoutPayload | null): number {
    if (!payload) return 0;
    const direct = asFiniteNumber(payload.estimated_usd) ?? asFiniteNumber(payload.cost_usd) ?? asFiniteNumber(payload.costUsd);
    if (direct !== undefined) return direct;
    const usage = payload.usage;
    if (usage && typeof usage === "object") {
      const u = usage as Record<string, unknown>;
      const nested = asFiniteNumber(u.estimated_usd) ?? asFiniteNumber(u.cost_usd) ?? asFiniteNumber(u.costUsd) ?? asFiniteNumber(u.usd);
      if (nested !== undefined) return nested;
    }
    return 0;
  }
  const costUsd = extractCostUsd(parsed);

  const result: FixResultShape = {
    ok,
    ...(newSource !== undefined ? { newSource } : {}),
    ...(newFlags !== undefined ? { newFlags } : {}),
    ...(sessionId !== undefined ? { sessionId } : {}),
    outcome,
    exitCode,
    attempts: 1,
    changedFiles,
    ...(finalError ? { error: finalError } : {}),
    ...(modelArg ? { model: `${modelArg.profile}/${modelArg.model}` } : {}),
    costUsd,
  };

  const resultPath = path.join(caseDir, "tirion-result.json");
  const payload: Record<string, unknown> = {
    caseId: input.caseRecord.id,
    ok,
    outcome,
    exitCode,
    sessionId: sessionId ?? null,
    attempts: 1,
    changedFiles,
    newSource: newSource ?? null,
    newFlags: newFlags ?? null,
    error: finalError ?? null,
    costUsd,
    stdout: stdout.slice(0, 20_000),
    stderr: stderr.slice(0, 20_000),
    parsed,
    ...(modelArg ? { model: `${modelArg.profile}/${modelArg.model}` } : {}),
  };
  fs.writeFileSync(resultPath, JSON.stringify(payload, null, 2) + "\n", "utf-8");

  return { result, stdout: combinedOutput };
}
