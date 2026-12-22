import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RegexLiteral } from "./parseLiteral.js";

export interface AttackInput {
  source: string;
  flags: string;
  attack: string;
}

export type TimeAttackResult = number | "timeout";

const WORKER_SOURCE = `
import { readFileSync } from "node:fs";
const file = process.argv[2];
const data = JSON.parse(readFileSync(file, "utf8"));
const re = new RegExp(data.source, data.flags);
const start = performance.now();
re.test(data.attack);
const end = performance.now();
process.stdout.write(String(end - start));
`;

/**
 * Runs regex.test(attack) in a child process with a hard timeout.
 * The regex and attack are passed via a temp JSON file (attack may be very large).
 * Returns elapsed milliseconds, or "timeout" if the child was killed by timeout.
 * Spawn/IO errors are thrown (they are not treated as hangs).
 */
export function timeAttack(
  regex: RegexLiteral,
  attack: string,
  timeoutMs: number,
): TimeAttackResult {
  const dir = mkdtempSync(join(tmpdir(), "backtrack-"));
  const inputPath = join(dir, "input.json");
  const workerPath = join(dir, "worker.mjs");

  try {
    const payload: AttackInput = {
      source: regex.source,
      flags: regex.flags,
      attack,
    };
    writeFileSync(inputPath, JSON.stringify(payload), "utf8");
    writeFileSync(workerPath, WORKER_SOURCE, "utf8");

    const result = spawnSync(process.execPath, [workerPath, inputPath], {
      encoding: "utf8",
      timeout: timeoutMs,
      // Do not use shell. We pass only short file paths.
    });

    if (result.error) {
      const err = result.error as NodeJS.ErrnoException;
      if (err.code === "ETIMEDOUT") {
        return "timeout";
      }
      throw err;
    }

    // A real timeout: process killed by signal due to timeout.
    if (result.signal !== null) {
      // On timeout spawnSync sets signal (SIGTERM) and/or ETIMEDOUT error.
      // Treat any signal-killed run that hit the timeout as timeout.
      return "timeout";
    }

    if (result.status !== 0) {
      const stderr = (result.stderr ?? "").trim();
      const stdout = (result.stdout ?? "").trim();
      const detail = stderr || stdout || `exit code ${String(result.status)}`;
      throw new Error(`timeAttack worker failed: ${detail}`);
    }

    const out = (result.stdout ?? "").trim();
    const ms = Number.parseFloat(out);
    if (!Number.isFinite(ms)) {
      throw new Error(`timeAttack worker returned invalid timing: ${out}`);
    }
    return ms;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
