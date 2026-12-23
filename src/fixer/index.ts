import fs from "node:fs";
import path from "node:path";
import type { Case } from "../cases/model.js";
import { runTirionOnce, type TirionRunInput } from "./tirion.js";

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

function isRetryable(result: FixResult): boolean {
  if (result.ok) {
    return false;
  }
  if (result.exitCode === 75 || result.exitCode === 143) {
    return true;
  }
  if (!result.newSource && result.error && !/disallowed file/i.test(result.error)) {
    return true;
  }
  return false;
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

async function persistStableResult(
  input: FixInput,
  result: FixResult,
  attempt: number,
): Promise<void> {
  const dir = stableCaseDir(input);
  fs.mkdirSync(dir, { recursive: true });
  const payload = {
    caseId: input.caseRecord.id,
    attempt,
    ok: result.ok,
    outcome: result.outcome,
    exitCode: result.exitCode,
    sessionId: result.sessionId ?? null,
    attempts: result.attempts,
    changedFiles: result.changedFiles,
    newSource: result.newSource ?? null,
    newFlags: result.newFlags ?? null,
    error: result.error ?? null,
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
  await persistStableResult(input, first.result, 1);

  if (first.result.ok || !isRetryable(first.result) || input.retryFacts) {
    return { ...first.result, attempts: 1 };
  }

  const retryInput: TirionRunInput = {
    ...firstInput,
    retryFacts: makeRetryFacts(first.result),
    caseDir: caseDirFor(input, 2),
  };

  const second = await runTirionOnce(retryInput);
  await persistStableResult(input, second.result, 2);

  const merged: FixResult = {
    ...second.result,
    attempts: 2,
  };
  if (!merged.sessionId && first.result.sessionId) {
    merged.sessionId = first.result.sessionId;
  }
  return merged;
}
