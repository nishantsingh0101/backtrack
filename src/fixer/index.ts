import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { Case } from "../cases/model.js";
import { runTirionOnce, type TirionRunInput, readRegexFromFile, detectChangedFiles, isAllowedChange } from "./tirion.js";
import { resolveBin } from "../util/bin.js";
import { classifyOutcome, type ModelRotation, type ModelEntry, type RunOutcome } from "./models.js";

export interface FixInput {
  caseRecord: Case;                 // from src/cases/model.ts
  worktree: string;                 // absolute path of the git worktree for this case
  attackPreview: string;            // first 120 chars of the attack string
  attackLength: number;
  growth: { len: number; ms: number | "timeout" }[];
  memoryHints: string[];            // rewrite patterns that passed before (may be empty)
  retryFacts?: string;              // set on the single retry: what failed last time
  sonarRule?: string;               // e.g. typescript:S8786
  sonarIssueKey?: string;           // the Sonar issue key
  rotation?: ModelRotation;       // optional model rotation controller
  onModelSwitch?: (info: { from: ModelEntry; to: ModelEntry; reason: 'quota' | 'timeouts' }) => void;  // callback when model switches
}

export interface FixResult {
  ok: boolean;                      // Tirion completed and changed exactly the flagged regex
  newSource?: string;
  newFlags?: string;
  sessionId?: string;
  outcome: string;
  exitCode: number;
  attempts: number;
  changedFiles: string[];
  error?: string;
  model?: string;                   // label of the model used for this result
  costUsd?: number;
}

function resetFlaggedFile(worktree: string, flaggedFile: string): void {
  const r = spawnSync(resolveBin("git"), ["checkout", "--", flaggedFile], {
    cwd: worktree,
    encoding: "utf-8",
  });
  if (r.error) {
    throw r.error;
  }
  if (r.status !== 0) {
    const detail = String(r.stderr || r.stdout || "").trim();
    throw new Error(`git checkout -- ${flaggedFile} failed: ${detail || `exit ${String(r.status)}`}`);
  }
}

function isRetryable(result: FixResult): boolean {
  if (result.ok) {
    return false;
  }
  // Do not retry when Tirion touched disallowed files; resetting the flagged file
  // would not undo those changes.
  if (result.error && /disallowed file/i.test(result.error)) {
    return false;
  }
  return true;
}

function readFileOrNull(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

function isTimeoutResult(result: FixResult): boolean {
  if (result.outcome === "timeout") {
    return true;
  }
  const err = result.error ?? "";
  return err.includes("--timeout elapsed") || err.includes("cancelled after") || err.includes("interrupted by termination signal");
}

function trySalvageTimeoutEdit(input: FixInput, result: FixResult, originalContent: string | null): FixResult | null {
  if (!isTimeoutResult(result)) {
    return null;
  }
  // Read back the regex from the (possibly edited) flagged file before any reset.
  const extracted = readRegexFromFile(
    input.worktree,
    input.caseRecord.file,
    input.caseRecord.line,
    input.caseRecord.pattern,
    originalContent,
  );
  if (!extracted.newSource) {
    return null;
  }
  if (extracted.newSource === input.caseRecord.pattern && (extracted.newFlags ?? "") === (input.caseRecord.flags ?? "")) {
    return null;
  }

  // Accept only when the flagged file is the sole changed file (ignore .backtrack/).
  const changedFiles = detectChangedFiles(input.worktree, input.caseRecord.file, "");
  const allowed = isAllowedChange(changedFiles, input.caseRecord.file);
  if (!allowed.ok) {
    return null;
  }

  return {
    ...result,
    ok: true,
    newSource: extracted.newSource,
    newFlags: extracted.newFlags ?? "",
    outcome: "timeout-with-edit",
    changedFiles,
    error: undefined,
  };
}

function makeRetryFacts(previous: FixResult): string {
  const parts: string[] = [];
  parts.push(`previous outcome: ${previous.outcome}`);
  parts.push(`previous exitCode: ${previous.exitCode}`);
  if (previous.error) {
    parts.push(`previous error: ${previous.error}`);
  }
  if (previous.changedFiles.length > 0) {
    parts.push(`previous changedFiles: ${previous.changedFiles.join(", ")}`);
  } else {
    parts.push("previous changedFiles: (none)");
  }
  if (!previous.newSource) {
    parts.push("previous attempt did not produce a detectable new regex source.");
  }
  return parts.join("\n");
}

function caseDirFor(input: FixInput, attempt: number): string {
  const base = path.join(input.worktree, ".backtrack", "cases", input.caseRecord.id);
  return path.join(base, `attempt-${attempt}`);
}

function stableCaseDir(input: FixInput): string {
  return path.join(input.worktree, ".backtrack", "cases", input.caseRecord.id);
}

type AttemptRecord = {
  attempt: number;
  ok: boolean;
  outcome: string;
  exitCode: number;
  sessionId: string | null;
  changedFiles: string[];
  newSource: string | null;
  newFlags: string | null;
  error: string | null;
  stdout: string;
  stderr: string;
};

function readAttemptRecord(caseDir: string, attempt: number, fallback: FixResult): AttemptRecord {
  const resultPath = path.join(caseDir, "tirion-result.json");
  let parsed: Record<string, unknown> | null = null;
  try {
    const raw = fs.readFileSync(resultPath, "utf-8");
    const v = JSON.parse(raw) as unknown;
    if (v && typeof v === "object") parsed = v as Record<string, unknown>;
  } catch {
    parsed = null;
  }
  const str = (v: unknown, fb: string): string => (typeof v === "string" ? v : fb);
  const num = (v: unknown, fb: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fb);
  const bool = (v: unknown, fb: boolean): boolean => (typeof v === "boolean" ? v : fb);
  const strArr = (v: unknown, fb: string[]): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : fb;
  const strOrNull = (v: unknown, fb: string | null): string | null =>
    typeof v === "string" ? v : v === null ? null : fb;

  return {
    attempt,
    ok: bool(parsed?.ok, fallback.ok),
    outcome: str(parsed?.outcome, fallback.outcome),
    exitCode: num(parsed?.exitCode, fallback.exitCode),
    sessionId: strOrNull(parsed?.sessionId, fallback.sessionId ?? null),
    changedFiles: strArr(parsed?.changedFiles, fallback.changedFiles),
    newSource: strOrNull(parsed?.newSource, fallback.newSource ?? null),
    newFlags: strOrNull(parsed?.newFlags, fallback.newFlags ?? null),
    error: strOrNull(parsed?.error, fallback.error ?? null),
    stdout: str(parsed?.stdout, ""),
    stderr: str(parsed?.stderr, ""),
  };
}

async function persistStableResult(
  input: FixInput,
  finalResult: FixResult,
  attempts: AttemptRecord[],
): Promise<void> {
  const dir = stableCaseDir(input);
  fs.mkdirSync(dir, { recursive: true });
  const payload = {
    caseId: input.caseRecord.id,
    ok: finalResult.ok,
    outcome: finalResult.outcome,
    exitCode: finalResult.exitCode,
    sessionId: finalResult.sessionId ?? null,
    attempts: attempts.length,
    attemptRecords: attempts,
    changedFiles: finalResult.changedFiles,
    newSource: finalResult.newSource ?? null,
    newFlags: finalResult.newFlags ?? null,
    error: finalResult.error ?? null,
    // Convenience top-level fields mirror the last attempt for easy reading.
    stdout: attempts.length > 0 ? attempts[attempts.length - 1].stdout : "",
    stderr: attempts.length > 0 ? attempts[attempts.length - 1].stderr : "",
  };
  fs.writeFileSync(
    path.join(dir, "tirion-result.json"),
    JSON.stringify(payload, null, 2) + "\n",
    "utf-8",
  );
}

export async function fixWithTirion(input: FixInput): Promise<FixResult> {
  const flaggedAbs = path.isAbsolute(input.caseRecord.file)
    ? input.caseRecord.file
    : path.join(input.worktree, input.caseRecord.file);
  const originalFlaggedContent = readFileOrNull(flaggedAbs);

  let currentInput: TirionRunInput = {
    caseRecord: input.caseRecord,
    worktree: input.worktree,
    attackPreview: input.attackPreview,
    attackLength: input.attackLength,
    growth: input.growth,
    memoryHints: input.memoryHints,
    retryFacts: input.retryFacts,
    caseDir: caseDirFor(input, 1),
    sonarRule: input.sonarRule,
    sonarIssueKey: input.sonarIssueKey,
    rotation: input.rotation,
  };

  let attempts: AttemptRecord[] = [];
  let lastResult: FixResult | undefined;
  let lastRecord: AttemptRecord | undefined;
  let attemptNum = 1;

  const runAttempt = async (): Promise<FixResult> => {
    const result = await runTirionOnce(currentInput);
    const record = readAttemptRecord(currentInput.caseDir, attemptNum, result.result);
    attempts.push(record);
    lastResult = result.result;
    lastRecord = record;
    return result.result;
  };

  const first = await runAttempt();

  // Report model switch if rotation is set
  if (input.rotation) {
    const switchInfo = input.rotation.report(
      classifyOutcome({
        ok: first.ok,
        outcome: first.outcome,
        stderr: lastRecord?.stderr ?? "",
        error: lastRecord?.error ?? first.error ?? "",
        exitCode: first.exitCode,
      }),
    );
    if (switchInfo.switched && input.onModelSwitch) {
      input.onModelSwitch({ from: switchInfo.from!, to: switchInfo.to!, reason: switchInfo.reason! });
    }
  }

  if (!first.ok) {
    const salvaged = trySalvageTimeoutEdit(input, first, originalFlaggedContent);
    if (salvaged) {
      const finalResult: FixResult = { ...salvaged, attempts: 1, costUsd: first.costUsd ?? 0 };
      await persistStableResult(input, finalResult, attempts);
      return finalResult;
    }
  }

  if (first.ok || !isRetryable(first) || input.retryFacts) {
    const finalResult: FixResult = { ...first, attempts: 1, costUsd: first.costUsd ?? 0 };
    await persistStableResult(input, finalResult, attempts);
    return finalResult;
  }

  // Reset the flagged file before retry so attempt 2 starts from a clean state.
  resetFlaggedFile(input.worktree, input.caseRecord.file);

  attemptNum = 2;
  currentInput = {
    ...currentInput,
    retryFacts: makeRetryFacts(first),
    caseDir: caseDirFor(input, attemptNum),
  };

  const second = await runAttempt();

  // Report model switch after retry
  if (input.rotation) {
    const switchInfo = input.rotation.report(
      classifyOutcome({
        ok: second.ok,
        outcome: second.outcome,
        stderr: lastRecord?.stderr ?? "",
        error: lastRecord?.error ?? second.error ?? "",
        exitCode: second.exitCode,
      }),
    );
    if (switchInfo.switched && input.onModelSwitch) {
      input.onModelSwitch({ from: switchInfo.from!, to: switchInfo.to!, reason: switchInfo.reason! });
    }
  }

  if (!second.ok) {
    const salvaged = trySalvageTimeoutEdit(input, second, originalFlaggedContent);
    if (salvaged) {
      const finalResult: FixResult = {
        ...salvaged,
        attempts: 2,
        costUsd: (first.costUsd ?? 0) + (second.costUsd ?? 0),
      };
      if (!finalResult.sessionId && first.sessionId) {
        finalResult.sessionId = first.sessionId;
      }
      await persistStableResult(input, finalResult, attempts);
      return finalResult;
    }
  }

  const finalResult: FixResult = {
    ...second,
    attempts: 2,
    costUsd: (first.costUsd ?? 0) + (second.costUsd ?? 0),
  };
  if (!finalResult.sessionId && first.sessionId) {
    finalResult.sessionId = first.sessionId;
  }
  await persistStableResult(input, finalResult, attempts);
  return finalResult;
}
