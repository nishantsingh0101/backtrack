import { existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export type BinName = "git" | "gh" | "taskkill" | "powershell" | "caffeinate" | "systemd-inhibit";

const cache = new Map<BinName, string>();

function envVarName(name: BinName): string {
  return `${name.toUpperCase()}_BIN`;
}

function isWindows(): boolean {
  return process.platform === "win32";
}

function whereExeAbsolute(): string {
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  return path.join(systemRoot, "System32", "where.exe");
}

function whichAbsolute(): string {
  return "/usr/bin/which";
}

function taskkillSystemPath(): string {
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  return path.join(systemRoot, "System32", "taskkill.exe");
}

function powershellSystemPath(): string {
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  return path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
}

function lookupOnPath(name: BinName): string | null {
  const command = isWindows() ? whereExeAbsolute() : whichAbsolute();
  const args = [name];
  const result = spawnSync(command, args, {
    encoding: "utf8",
    timeout: 5000,
    windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    return null;
  }
  const lines = String(result.stdout || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) {
    return null;
  }
  // On Windows, prefer .exe/.cmd when present; otherwise take first.
  if (isWindows()) {
    const exe = lines.find((l) => l.toLowerCase().endsWith(".exe"));
    if (exe) return exe;
    const cmd = lines.find((l) => l.toLowerCase().endsWith(".cmd"));
    if (cmd) return cmd;
  }
  return lines[0];
}

export function clearBinCache(): void {
  cache.clear();
}

export function resolveBin(name: BinName): string {
  const cached = cache.get(name);
  if (cached) {
    return cached;
  }

  const envName = envVarName(name);
  const override = process.env[envName]?.trim();
  if (override) {
    cache.set(name, override);
    return override;
  }

  if (name === "taskkill") {
    const absolute = taskkillSystemPath();
    if (existsSync(absolute)) {
      cache.set(name, absolute);
      return absolute;
    }
    // Fall through to lookup as a last resort.
  }

  if (name === "powershell") {
    const absolute = powershellSystemPath();
    if (existsSync(absolute)) {
      cache.set(name, absolute);
      return absolute;
    }
    // Fall through to lookup as a last resort.
  }

  const found = lookupOnPath(name);
  if (found) {
    cache.set(name, found);
    return found;
  }

  throw new Error(
    `Could not resolve absolute path for '${name}'. Set ${envName} to the full path of the ${name} executable.`,
  );
}
