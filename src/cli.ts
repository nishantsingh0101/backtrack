#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { doctor } from "./doctor.js";
import { runNight } from "./run/night.js";
import { writeSite, writeMorningReport } from "./report/site.js";

const COMMANDS = ["run", "drill", "backtest", "report", "site", "doctor"] as const;
export type Command = (typeof COMMANDS)[number];

export type CommandOutcome =
  | { kind: "usage"; exitCode: number }
  | { kind: "unknown"; command: string; exitCode: number }
  | { kind: "doctor"; exitCode: number }
  | { kind: "run"; exitCode: number }
  | { kind: "drill"; exitCode: number }
  | { kind: "report"; exitCode: number }
  | { kind: "site"; exitCode: number }
  | { kind: "not-yet"; command: Exclude<Command, "doctor" | "run" | "drill" | "report" | "site">; exitCode: number };

export function usage(): string {
  return [
    "Usage: backtrack <command> [args]",
    "",
    "Commands:",
    "  run [--until HH:MM] [--max-cases N] [--dry-run] [--config path] [--simulate]   Run the night shift",
    "  drill [--config path] [--simulate]                                              Pull-the-plug demo (kill during witness, resume)",
    "  backtest                                                                        Replay real advisories (not yet implemented)",
    "  report <night>                                                                  Render morning report for a night",
    "  site [--runs dir] [--out dir]                                                   Build static site from runs",
    "  doctor                                                                          Check local environment",
  ].join("\n");
}

function isCommand(value: string): value is Command {
  return (COMMANDS as readonly string[]).includes(value);
}

export function getCommandOutcome(argv: string[]): CommandOutcome {
  const command = argv[2];

  if (!command || command === "--help" || command === "-h") {
    return { kind: "usage", exitCode: command ? 0 : 1 };
  }

  if (!isCommand(command)) {
    return { kind: "unknown", command, exitCode: 1 };
  }

  if (command === "doctor") return { kind: "doctor", exitCode: 0 };
  if (command === "run") return { kind: "run", exitCode: 0 };
  if (command === "drill") return { kind: "drill", exitCode: 0 };
  if (command === "report") return { kind: "report", exitCode: 0 };
  if (command === "site") return { kind: "site", exitCode: 0 };

  return { kind: "not-yet", command, exitCode: 0 };
}

function getArg(argv: string[], name: string): string | undefined {
  const idx = argv.indexOf(name);
  if (idx === -1) return undefined;
  return argv[idx + 1];
}

function hasFlag(argv: string[], name: string): boolean {
  return argv.includes(name);
}

async function runCommand(argv: string[]): Promise<number> {
  const configPath = getArg(argv, "--config") ?? "backtrack.config.json";
  const until = getArg(argv, "--until");
  const maxCasesRaw = getArg(argv, "--max-cases");
  const maxCases = maxCasesRaw ? Number(maxCasesRaw) : undefined;
  const dryRun = hasFlag(argv, "--dry-run");
  const simulate = hasFlag(argv, "--simulate");
  if (simulate) process.env.BACKTRACK_SIMULATE = "1";
  await runNight({ configPath, until, maxCases, dryRun });
  return 0;
}

async function reportCommand(argv: string[]): Promise<number> {
  const night = argv[3];
  if (!night) {
    console.error("Usage: backtrack report <night>");
    return 1;
  }
  const nightDir = path.resolve(process.cwd(), "runs", night);
  const { htmlPath, mdPath } = await writeMorningReport(nightDir);
  console.log(`Wrote ${htmlPath}`);
  console.log(`Wrote ${mdPath}`);
  return 0;
}

async function siteCommand(argv: string[]): Promise<number> {
  const runsDir = path.resolve(process.cwd(), getArg(argv, "--runs") ?? "runs");
  const outDir = path.resolve(process.cwd(), getArg(argv, "--out") ?? "site");
  const result = await writeSite(runsDir, outDir);
  console.log(`Site written to ${result.outDir} (${result.nights.length} nights, ${result.casePages} case pages)`);
  return 0;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function killProcessTree(pid: number | undefined): void {
  if (!pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    // ignore
  }
}

function readTextIfExists(filePath: string): string {
  try {
    return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
  } catch {
    return "";
  }
}

function findFirstCaseId(nightDir: string): string | undefined {
  const casesDir = path.join(nightDir, "cases");
  if (!fs.existsSync(casesDir)) return undefined;
  const entries = fs.readdirSync(casesDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  if (entries.length === 0) return undefined;
  entries.sort((a, b) => a.name.localeCompare(b.name));
  return entries[0]?.name;
}

function loadCasePrInfo(nightDir: string, caseId: string): { number: number; url: string } | null {
  const prPath = path.join(nightDir, "cases", caseId, "pr.json");
  const raw = readTextIfExists(prPath);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { number?: number; url?: string };
    if (typeof parsed.number === "number" && typeof parsed.url === "string") {
      return { number: parsed.number, url: parsed.url };
    }
  } catch {
    // ignore
  }
  return null;
}

async function countOpenPrsForBranch(branch: string, cwd: string): Promise<number | null> {
  return await new Promise((resolve) => {
    const child = spawn("gh", ["pr", "list", "--head", branch, "--state", "open", "--json", "number"], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
    });
    let out = "";
    child.stdout.on("data", (d) => { out += String(d); });
    child.on("error", () => resolve(null));
    child.on("exit", (code) => {
      if (code !== 0) {
        resolve(null);
        return;
      }
      try {
        const arr = JSON.parse(out) as Array<{ number: number }>;
        resolve(Array.isArray(arr) ? arr.length : null);
      } catch {
        resolve(null);
      }
    });
  });
}

async function runNodeCli(args: string[], env: NodeJS.ProcessEnv): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const node = process.execPath;
  const cliEntrypoint = process.argv[1] ?? path.resolve("dist/cli.js");
  const child = spawn(node, [cliEntrypoint, ...args], {
    cwd: process.cwd(),
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (d) => { stdout += String(d); });
  child.stderr.on("data", (d) => { stderr += String(d); });
  const exitCode: number = await new Promise((resolve) => {
    child.on("exit", (code) => resolve(code ?? 1));
  });
  return { exitCode, stdout, stderr };
}

async function drillCommand(argv: string[]): Promise<number> {
  const configPath = getArg(argv, "--config") ?? "backtrack.config.json";
  const simulate = hasFlag(argv, "--simulate");
  const night = `drill-${Date.now()}`;
  const nightDir = path.resolve(process.cwd(), "runs", night);
  const logPath = path.join(nightDir, "night.log");

  const node = process.execPath;
  const cliEntrypoint = process.argv[1] ?? path.resolve("dist/cli.js");
  const args = [cliEntrypoint, "run", "--config", configPath, "--max-cases", "1"];
  if (simulate) args.push("--simulate");

  // First run: real pipeline (or simulate only when explicitly requested). Kill during witness.
  const child = spawn(node, args, {
    cwd: process.cwd(),
    env: { ...process.env, BACKTRACK_DRILL: "1", BACKTRACK_NIGHT: night },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stderr = "";
  child.stderr.on("data", (d) => { stderr += String(d); });

  // Wait until witness step is observed in log.
  const deadline = Date.now() + 60_000;
  let sawWitness = false;
  while (Date.now() < deadline) {
    const log = readTextIfExists(logPath);
    if (log.includes("WITNESS_START case=") || log.includes("DRILL_IN_WITNESS")) {
      sawWitness = true;
      break;
    }
    await sleep(100);
  }

  if (!sawWitness) {
    killProcessTree(child.pid);
    console.error("drill: did not observe witness step in time");
    if (stderr.trim()) console.error(stderr.trim());
    return 1;
  }

  // Pull the plug hard.
  killProcessTree(child.pid);
  await new Promise<void>((resolve) => {
    child.on("exit", () => resolve());
    setTimeout(() => resolve(), 5000);
  });

  // Restart the same command.
  const resumed = await runNodeCli(["run", "--config", configPath, "--max-cases", "1", ...(simulate ? ["--simulate"] : [])], {
    ...process.env,
    BACKTRACK_DRILL: "0",
    BACKTRACK_NIGHT: night,
  });

  const log = readTextIfExists(logPath);
  const resumedLine = log.split(/\r?\n/).find((l) => l.includes("RESUMED case=")) ?? "";
  if (resumedLine) {
    console.log(resumedLine.trim());
  } else {
    console.log("RESUMED line not found in night log");
  }

  // Print number of open PRs for that case branch (must be at most 1).
  const caseId = findFirstCaseId(nightDir);
  if (caseId) {
    const branch = `backtrack/${caseId}`;
    const prInfo = loadCasePrInfo(nightDir, caseId);
    const count = await countOpenPrsForBranch(branch, process.cwd());
    if (count === null) {
      console.log(`Open PRs for ${branch}: unknown (gh unavailable); pr.json=${prInfo ? `#${prInfo.number}` : "missing"}`);
    } else {
      console.log(`Open PRs for ${branch}: ${count}`);
    }
  } else {
    console.log("Open PRs: unknown (no case found)");
  }

  if (resumed.exitCode !== 0) {
    if (resumed.stderr.trim()) console.error(resumed.stderr.trim());
    if (resumed.stdout.trim()) console.log(resumed.stdout.trim());
    return resumed.exitCode;
  }
  if (resumed.stderr.trim()) console.error(resumed.stderr.trim());
  if (resumed.stdout.trim()) console.log(resumed.stdout.trim());
  return 0;
}

async function main(argv: string[]): Promise<void> {
  const outcome = getCommandOutcome(argv);

  switch (outcome.kind) {
    case "usage":
      console.log(usage());
      process.exitCode = outcome.exitCode;
      return;
    case "unknown":
      console.error(`Unknown command: ${outcome.command}`);
      console.error("");
      console.error(usage());
      process.exitCode = outcome.exitCode;
      return;
    case "doctor": {
      const exitCode = await doctor(process.stdout);
      process.exitCode = exitCode;
      return;
    }
    case "run":
      process.exitCode = await runCommand(argv);
      return;
    case "drill":
      process.exitCode = await drillCommand(argv);
      return;
    case "report":
      process.exitCode = await reportCommand(argv);
      return;
    case "site":
      process.exitCode = await siteCommand(argv);
      return;
    case "not-yet":
      console.log(`${outcome.command}: not yet implemented`);
      process.exitCode = outcome.exitCode;
      return;
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith("cli.ts") ||
    process.argv[1].endsWith("cli.js") ||
    process.argv[1].endsWith("backtrack"));

if (isDirectRun) {
  main(process.argv).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`backtrack: ${message}`);
    process.exitCode = 1;
  });
}
