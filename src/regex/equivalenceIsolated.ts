import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { RegexLiteral } from "./parseLiteral.js";
import type { EquivalenceResult } from "./equivalence.js";

export const EQUIVALENCE_MAX_OLD_SPACE_MB = 1024;
export const EQUIVALENCE_TIMEOUT_MS = 60_000;

function buildWorkerSource(equivalenceModuleUrl: string): string {
  return `
import { readFileSync } from "node:fs";

const inputPath = process.argv[2];
if (!inputPath) {
  process.stderr.write("missing input path");
  process.exit(2);
}

const data = JSON.parse(readFileSync(inputPath, "utf8"));
const mod = await import(${JSON.stringify(equivalenceModuleUrl)});
const fn = mod.equivalence;
if (typeof fn !== "function") {
  process.stderr.write("equivalence export not found");
  process.exit(2);
}

try {
  const result = fn(data.a, data.b);
  process.stdout.write(JSON.stringify(result));
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  process.stdout.write(JSON.stringify({
    verdict: "unprovable",
    examples: [],
    reason: "equivalence proof stopped: error: " + message,
  }));
}
`;
}

function resolveEquivalenceModuleUrl(): string {
  // Resolve the module next to this file. In src (tsx) this is .ts; in dist it is .js.
  const thisDir = new URL(".", import.meta.url);
  const isTs = import.meta.url.endsWith(".ts");
  const moduleUrl = new URL(isTs ? "./equivalence.ts" : "./equivalence.js", thisDir);
  return moduleUrl.href;
}

export function equivalenceIsolated(
  a: RegexLiteral,
  b: RegexLiteral,
  options?: { timeoutMs?: number; maxOldSpaceMb?: number; workerModuleUrl?: string },
): EquivalenceResult {
  const timeoutMs = options?.timeoutMs ?? EQUIVALENCE_TIMEOUT_MS;
  const maxOldSpaceMb = options?.maxOldSpaceMb ?? EQUIVALENCE_MAX_OLD_SPACE_MB;
  const moduleUrl = options?.workerModuleUrl ?? resolveEquivalenceModuleUrl();
  const isTs = moduleUrl.endsWith(".ts");

  const dir = mkdtempSync(join(tmpdir(), "backtrack-equiv-"));
  const inputPath = join(dir, "input.json");
  const workerPath = join(dir, "worker.mjs");

  try {
    writeFileSync(inputPath, JSON.stringify({ a, b }), "utf8");
    writeFileSync(workerPath, buildWorkerSource(moduleUrl), "utf8");

    const args: string[] = [];
    if (isTs) {
      args.push("--import", "tsx");
    }
    args.push(`--max-old-space-size=${maxOldSpaceMb}`, workerPath, inputPath);

    const result = spawnSync(process.execPath, args, {
      encoding: "utf8",
      timeout: timeoutMs,
    });

    if (result.error) {
      const err = result.error as NodeJS.ErrnoException;
      if (err.code === "ETIMEDOUT") {
        return {
          verdict: "unprovable",
          examples: [],
          reason: "equivalence proof stopped: timeout",
        };
      }
      return {
        verdict: "unprovable",
        examples: [],
        reason: `equivalence proof stopped: error: ${err.message}`,
      };
    }

    if (result.signal !== null) {
      // Killed by timeout or OOM killer/signal.
      // When spawnSync times out it may report SIGTERM; treat as timeout.
      // OOM may show as abort; also treat as stopped.
      const stderr = (result.stderr ?? "").toLowerCase();
      const isOom =
        stderr.includes("out of memory") ||
        stderr.includes("heap out of memory") ||
        stderr.includes("allocation failed") ||
        result.signal === "SIGABRT";
      if (isOom) {
        return {
          verdict: "unprovable",
          examples: [],
          reason: "equivalence proof stopped: out of memory",
        };
      }
      return {
        verdict: "unprovable",
        examples: [],
        reason: "equivalence proof stopped: timeout",
      };
    }

    if (result.status !== 0) {
      const stderr = (result.stderr ?? "").trim();
      const stdout = (result.stdout ?? "").trim();
      const detail = stderr || stdout || `exit code ${String(result.status)}`;
      const lower = detail.toLowerCase();
      if (lower.includes("out of memory") || lower.includes("allocation failed") || lower.includes("heap")) {
        return {
          verdict: "unprovable",
          examples: [],
          reason: "equivalence proof stopped: out of memory",
        };
      }
      return {
        verdict: "unprovable",
        examples: [],
        reason: `equivalence proof stopped: error: ${detail.slice(0, 500)}`,
      };
    }

    const out = (result.stdout ?? "").trim();
    if (!out) {
      return {
        verdict: "unprovable",
        examples: [],
        reason: "equivalence proof stopped: error: empty worker output",
      };
    }

    try {
      const parsed = JSON.parse(out) as EquivalenceResult;
      if (
        parsed &&
        (parsed.verdict === "equivalent" || parsed.verdict === "different" || parsed.verdict === "unprovable") &&
        Array.isArray(parsed.examples)
      ) {
        return {
          verdict: parsed.verdict,
          examples: parsed.examples.filter((e): e is string => typeof e === "string"),
          reason: typeof parsed.reason === "string" ? parsed.reason : "",
        };
      }
      return {
        verdict: "unprovable",
        examples: [],
        reason: "equivalence proof stopped: error: invalid worker result",
      };
    } catch {
      return {
        verdict: "unprovable",
        examples: [],
        reason: `equivalence proof stopped: error: invalid JSON: ${out.slice(0, 200)}`,
      };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
