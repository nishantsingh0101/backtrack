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

export type SpawnLike = typeof spawnSync;

export const STARTUP_ALLOWANCE_MS = 3000;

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
 *
 * The child process is killed only after timeoutMs + STARTUP_ALLOWANCE_MS so a
 * slow Node.js startup on a loaded machine does not mask a fast regex. The
 * worker measures only re.test() time; a measured time above timeoutMs is
 * reported as "timeout" even if the child exited on its own.
 */
export function timeAttack(
  regex: RegexLiteral,
  attack: string,
  timeoutMs: number,
  spawn: SpawnLike = spawnSync,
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

    const killAfterMs = timeoutMs + STARTUP_ALLOWANCE_MS;
    const result = spawn(process.execPath, [workerPath, inputPath], {
      encoding: "utf8",
      timeout: killAfterMs,
      // Do not use shell. We pass only short file paths.
    });

    if (result.error) {
      const err = result.error as NodeJS.ErrnoException;
      if (err.code === "ETIMEDOUT") {
        return "timeout";
      }
      throw err;
    }

    // A real timeout: process killed by signal due to the hard kill timeout.
    if (result.signal !== null) {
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
    if (ms > timeoutMs) {
      return "timeout";
    }
    return ms;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
