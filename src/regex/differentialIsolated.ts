import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RegexLiteral } from "./parseLiteral.js";
import type { DifferentialResult } from "./differential.js";

export const DIFFERENTIAL_MAX_OLD_SPACE_MB = 1024;
export const DIFFERENTIAL_TIMEOUT_MS = 60_000;

function buildWorkerSource(differentialModuleUrl: string): string {
  return `
import { readFileSync } from "node:fs";

const inputPath = process.argv[2];
if (!inputPath) {
  process.stderr.write("missing input path");
  process.exit(2);
}

const data = JSON.parse(readFileSync(inputPath, "utf8"));
const mod = await import(${JSON.stringify(differentialModuleUrl)});
const fn = mod.differential;
if (typeof fn !== "function") {
  process.stderr.write("differential export not found");
  process.exit(2);
}

try {
  const result = fn(data.a, data.b, data.n);
  process.stdout.write(JSON.stringify(result));
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  process.stdout.write(JSON.stringify({
    mismatches: [],
    reason: "differential check stopped: error: " + message,
  }));
}
`;
}

function resolveDifferentialModuleUrl(): string {
  const thisDir = new URL(".", import.meta.url);
  const moduleUrl = new URL("./differential.ts", thisDir);
  return moduleUrl.href;
}

export function differentialIsolated(
  a: RegexLiteral,
  b: RegexLiteral,
  n: number,
  options?: { timeoutMs?: number; maxOldSpaceMb?: number; workerModuleUrl?: string },
): DifferentialResult & { stopped?: string } {
  const timeoutMs = options?.timeoutMs ?? DIFFERENTIAL_TIMEOUT_MS;
  const maxOldSpaceMb = options?.maxOldSpaceMb ?? DIFFERENTIAL_MAX_OLD_SPACE_MB;
  const moduleUrl = options?.workerModuleUrl ?? resolveDifferentialModuleUrl();

  const dir = mkdtempSync(join(tmpdir(), "backtrack-diff-"));
  const inputPath = join(dir, "input.json");
  const workerPath = join(dir, "worker.mjs");

  try {
    writeFileSync(inputPath, JSON.stringify({ a, b, n }), "utf8");
    writeFileSync(workerPath, buildWorkerSource(moduleUrl), "utf8");

    const result = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        `--max-old-space-size=${maxOldSpaceMb}`,
        workerPath,
        inputPath,
      ],
      {
        encoding: "utf8",
        timeout: timeoutMs,
      },
    );

    if (result.error) {
      const err = result.error as NodeJS.ErrnoException;
      if (err.code === "ETIMEDOUT") {
        return { mismatches: [], reason: "differential check stopped: timeout", stopped: "timeout" };
      }
      return { mismatches: [], reason: `differential check stopped: error: ${err.message}`, stopped: "error" };
    }

    if (result.signal !== null) {
      const stderr = (result.stderr ?? "").toLowerCase();
      const isOom =
        stderr.includes("out of memory") ||
        stderr.includes("heap out of memory") ||
        stderr.includes("allocation failed") ||
        result.signal === "SIGABRT";
      if (isOom) {
        return { mismatches: [], reason: "differential check stopped: out of memory", stopped: "out of memory" };
      }
      return { mismatches: [], reason: "differential check stopped: timeout", stopped: "timeout" };
    }

    if (result.status !== 0) {
      const stderr = (result.stderr ?? "").trim();
      const stdout = (result.stdout ?? "").trim();
      const detail = stderr || stdout || `exit code ${String(result.status)}`;
      const lower = detail.toLowerCase();
      if (lower.includes("out of memory") || lower.includes("allocation failed") || lower.includes("heap")) {
        return { mismatches: [], reason: "differential check stopped: out of memory", stopped: "out of memory" };
      }
      return { mismatches: [], reason: `differential check stopped: error: ${detail.slice(0, 500)}`, stopped: "error" };
    }

    const out = (result.stdout ?? "").trim();
    if (!out) {
      return { mismatches: [], reason: "differential check stopped: error: empty worker output", stopped: "error" };
    }

    try {
      const parsed = JSON.parse(out) as DifferentialResult;
      if (parsed && Array.isArray(parsed.mismatches) && typeof parsed.reason === "string") {
        return {
          mismatches: parsed.mismatches.filter((m): m is string => typeof m === "string"),
          reason: parsed.reason,
        };
      }
      return { mismatches: [], reason: "differential check stopped: error: invalid worker result", stopped: "error" };
    } catch {
      return { mismatches: [], reason: `differential check stopped: error: invalid JSON: ${out.slice(0, 200)}`, stopped: "error" };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
