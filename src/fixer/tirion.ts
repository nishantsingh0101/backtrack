import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { resolveBin } from "../util/bin.js";
import {
  SubagentSupervisor,
  createShellSubagentProfile,
  FileSubagentSessionStore,
  LocalSandbox,
} from "@future-agi/omega-core";
import type { Case } from "../cases/model.js";
import { extractRegexLiteralFromSource } from "../agents/index.js";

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

function ensureStoreKey(): void {
  if (process.env.OMEGA_STORE_KEY && process.env.OMEGA_STORE_KEY.trim().length > 0) {
    return;
  }
  if (process.env.OMEGA_HOME && process.env.OMEGA_HOME.trim().length > 0) {
    return;
  }
  process.env.OMEGA_STORE_KEY = crypto.randomBytes(32).toString("base64");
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
- Do not add a semver-major dependency.
- Keep the public API the same.
- Do not touch other code.
- Keep tests passing.
${retryBlock}
## Tools
- You may run \`node\` to time the old and new regex on the attack string.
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

function extractChangedFilesFromText(text: string): string[] {
  const files = new Set<string>();
  const patterns = [
    /(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)/gi,
    /file\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)/gi,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const raw = m[1].replace(/\\/g, "/");
      files.add(raw);
    }
  }
  return [...files];
}

export function normalizeChangedFiles(files: string[], worktree: string): string[] {
  const out: string[] = [];
  const worktreeSlashed = worktree.replace(/\\/g, "/").replace(/\/+$/, "");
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

  const tirionArgs = [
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
    stdout: stdout.slice(0, 20_000),
    stderr: stderr.slice(0, 20_000),
    parsed,
  };
  fs.writeFileSync(resultPath, JSON.stringify(payload, null, 2) + "\n", "utf-8");

  return { result, stdout: combinedOutput };
}
