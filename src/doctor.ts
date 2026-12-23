import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path, { isAbsolute } from "node:path";
import process from "node:process";
import { resolveBin } from "./util/bin.js";

export type CheckStatus = "ok" | "warn" | "fail";

export interface DoctorCheck {
  name: string;
  status: CheckStatus;
  detail: string;
}

interface Writable {
  write(chunk: string): unknown;
}

interface CommandResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}

type CommandRunner = (command: string, args: string[]) => CommandResult;
type FileExists = (path: string) => boolean;
type EnvLoader = (path?: string) => void;

function runCommand(command: string, args: string[]): CommandResult {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    shell: process.platform === "win32",
    timeout: 5000,
  });
  return {
    status: result.status,
    stdout: (result.stdout ?? "").trim(),
    stderr: (result.stderr ?? "").trim(),
    error: result.error,
  };
}

function parseNodeMajor(version: string): number | null {
  const match = version.match(/^v?(\d+)\./);
  if (!match) {
    return null;
  }
  return Number.parseInt(match[1], 10);
}

export function checkNodeVersion(
  version: string = process.version,
  minMajor = 22,
  minMinor = 18,
): DoctorCheck {
  const match = version.match(/^v?(\d+)\.(\d+)\.(\d+)/);
  if (!match) {
    return {
      name: "node",
      status: "fail",
      detail: `Unrecognized Node.js version: ${version}`,
    };
  }

  const major = Number.parseInt(match[1], 10);
  const minor = Number.parseInt(match[2], 10);
  const meetsMinimum =
    major > minMajor || (major === minMajor && minor >= minMinor);

  if (!meetsMinimum) {
    return {
      name: "node",
      status: "fail",
      detail: `${version} (requires >= ${minMajor}.${minMinor})`,
    };
  }

  return {
    name: "node",
    status: "ok",
    detail: `${version} (>= ${minMajor}.${minMinor})`,
  };
}

export function checkBinaryOnPath(
  binary: string,
  displayName: string,
  runner: CommandRunner = runCommand,
): DoctorCheck {
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  const probe = process.platform === "win32"
    ? path.join(systemRoot, "System32", "where.exe")
    : "/usr/bin/which";
  const result = runner(probe, [binary]);

  if (result.error || result.status !== 0) {
    return {
      name: displayName,
      status: "fail",
      detail: `${binary} not found on PATH`,
    };
  }

  const location = result.stdout.split(/\r?\n/)[0]?.trim() || "found";
  return {
    name: displayName,
    status: "ok",
    detail: location,
  };
}

export function checkTirionBinary(
  env: NodeJS.ProcessEnv = process.env,
  runner: CommandRunner = runCommand,
  fileExists: FileExists = existsSync,
): DoctorCheck {
  const configured = env.TIRION_BIN?.trim();
  if (configured) {
    if (isAbsolute(configured)) {
      if (fileExists(configured)) {
        return {
          name: "tirion",
          status: "ok",
          detail: configured,
        };
      }
      return {
        name: "tirion",
        status: "fail",
        detail: `${configured} (from TIRION_BIN) not found`,
      };
    }
    return checkBinaryOnPath(configured, "tirion", runner);
  }
  return checkBinaryOnPath("tirion", "tirion", runner);
}

export function checkGhAuth(runner: CommandRunner = runCommand): DoctorCheck {
  let ghBin: string;
  try {
    ghBin = resolveBin("gh");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      name: "gh auth",
      status: "fail",
      detail: `gh not available: ${message}`,
    };
  }
  const result = runner(ghBin, ["auth", "status"]);

  if (result.error) {
    return {
      name: "gh auth",
      status: "fail",
      detail: `gh not available: ${result.error.message}`,
    };
  }

  if (result.status !== 0) {
    const detail = result.stderr || result.stdout || "not authenticated";
    return {
      name: "gh auth",
      status: "fail",
      detail,
    };
  }

  const detail =
    result.stdout.split(/\r?\n/).find((line) => line.trim().length > 0) ||
    "authenticated";
  return {
    name: "gh auth",
    status: "ok",
    detail,
  };
}

export function checkSonarToken(env: NodeJS.ProcessEnv = process.env): DoctorCheck {
  const token = env.SONAR_TOKEN;
  if (!token || token.trim().length === 0) {
    return {
      name: "SONAR_TOKEN",
      status: "warn",
      detail: "not set (required for SonarQube API access)",
    };
  }

  const masked =
    token.length <= 8 ? "set" : `set (${token.slice(0, 4)}...${token.slice(-4)})`;
  return {
    name: "SONAR_TOKEN",
    status: "ok",
    detail: masked,
  };
}

export function loadDotEnvIfPresent(
  envPath = ".env",
  fileExists: FileExists = existsSync,
  loader: EnvLoader = process.loadEnvFile.bind(process),
): boolean {
  if (!fileExists(envPath)) {
    return false;
  }
  // Never print secret values. process.loadEnvFile populates process.env only.
  loader(envPath);
  return true;
}

export function collectDoctorChecks(
  env: NodeJS.ProcessEnv = process.env,
  runner: CommandRunner = runCommand,
  fileExists: FileExists = existsSync,
): DoctorCheck[] {
  return [
    checkNodeVersion(process.version),
    checkTirionBinary(env, runner, fileExists),
    checkGhAuth(runner),
    checkSonarToken(env),
  ];
}

function pad(value: string, width: number): string {
  return value.padEnd(width, " ");
}

export function formatDoctorTable(checks: DoctorCheck[]): string {
  const headers = ["Check", "Status", "Detail"] as const;
  const rows = checks.map((check) => [check.name, check.status.toUpperCase(), check.detail]);

  const widths = headers.map((header, index) => {
    const cellWidths = rows.map((row) => row[index].length);
    return Math.max(header.length, ...cellWidths);
  });

  const divider = widths.map((width) => "-".repeat(width)).join("-+-");
  const headerLine = headers
    .map((header, index) =>
      index === headers.length - 1 ? header : pad(header, widths[index]),
    )
    .join(" | ");
  const rowLines = rows.map((row) =>
    row
      .map((cell, index) => (index === row.length - 1 ? cell : pad(cell, widths[index])))
      .join(" | "),
  );

  return [headerLine, divider, ...rowLines].join("\n");
}

export async function doctor(
  out: Writable = process.stdout,
  env: NodeJS.ProcessEnv = process.env,
  runner: CommandRunner = runCommand,
  fileExists: FileExists = existsSync,
): Promise<number> {
  if (env === process.env) {
    // Load ./.env at startup when present so doctor sees local config.
    // Never print secret values.
    loadDotEnvIfPresent(".env", fileExists);
  }
  const checks = collectDoctorChecks(env, runner, fileExists);
  out.write(formatDoctorTable(checks) + "\n");

  // Print the table as the primary output. Exit 0 so the command succeeds
  // as a diagnostic report even when some tools are not installed yet.
  return 0;
}
