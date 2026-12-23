import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { Case } from "../cases/model.js";
import { runTirionOnce, type TirionRunInput } from "./tirion.js";
import { resolveBin } from "../util/bin.js";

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
  const firstInput: TirionRunInput = {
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
  };

  const first = await runTirionOnce(firstInput);
  const firstRecord = readAttemptRecord(firstInput.caseDir, 1, first.result);

  if (first.result.ok || !isRetryable(first.result) || input.retryFacts) {
    const finalResult: FixResult = { ...first.result, attempts: 1 };
    await persistStableResult(input, finalResult, [firstRecord]);
    return finalResult;
  }

  // Reset the flagged file before retry so attempt 2 starts from a clean state.
  resetFlaggedFile(input.worktree, input.caseRecord.file);

  const retryInput: TirionRunInput = {
    ...firstInput,
    retryFacts: makeRetryFacts(first.result),
    caseDir: caseDirFor(input, 2),
  };

  const second = await runTirionOnce(retryInput);
  const secondRecord = readAttemptRecord(retryInput.caseDir, 2, second.result);

  const merged: FixResult = {
    ...second.result,
    attempts: 2,
  };
  if (!merged.sessionId && first.result.sessionId) {
    merged.sessionId = first.result.sessionId;
  }
  await persistStableResult(input, merged, [firstRecord, secondRecord]);
  return merged;
}
