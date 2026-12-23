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
    "  run [--until HH:MM] [--max-cases N] [--dry-run] [--config path]   Run the night shift",
    "  drill [--config path]                                            Pull-the-plug demo (kill during witness, resume)",
    "  backtest                                                         Replay real advisories (not yet implemented)",
    "  report <night>                                                   Render morning report for a night",
    "  site [--runs dir] [--out dir]                                    Build static site from runs",
    "  doctor                                                           Check local environment",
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

async function drillCommand(argv: string[]): Promise<number> {
  const configPath = getArg(argv, "--config") ?? "backtrack.config.json";
  const night = `drill-${Date.now()}`;
  const nightDir = path.resolve(process.cwd(), "runs", night);
  const logPath = path.join(nightDir, "night.log");

  const node = process.execPath;
  const cliEntrypoint = process.argv[1] ?? path.resolve("dist/cli.js");
  const args = [cliEntrypoint, "run", "--config", configPath, "--dry-run", "--max-cases", "1"];

  const child = spawn(node, args, {
    cwd: process.cwd(),
    env: { ...process.env, BACKTRACK_DRILL: "1", BACKTRACK_NIGHT: night },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (d) => { stdout += String(d); });
  child.stderr.on("data", (d) => { stderr += String(d); });

  // Wait until witness step is observed in log.
  const deadline = Date.now() + 30_000;
  let sawWitness = false;
  while (Date.now() < deadline) {
    if (fs.existsSync(logPath)) {
      const log = fs.readFileSync(logPath, "utf8");
      if (log.includes("DRILL_IN_WITNESS")) {
        sawWitness = true;
        break;
      }
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  if (!sawWitness) {
    // Try to kill anyway; report what we saw.
    try { child.kill("SIGKILL"); } catch { /* ignore */ }
    console.error("drill: did not observe witness step in time");
    if (stderr) console.error(stderr.trim());
    return 1;
  }

  // Pull the plug.
  if (process.platform === "win32") {
    spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try { child.kill("SIGKILL"); } catch { /* ignore */ }
  }

  await new Promise<void>((resolve) => {
    child.on("exit", () => resolve());
    setTimeout(() => resolve(), 5000);
  });

  // Restart.
  const child2 = spawn(node, args, {
    cwd: process.cwd(),
    env: { ...process.env, BACKTRACK_DRILL: "0", BACKTRACK_NIGHT: night },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout2 = "";
  let stderr2 = "";
  child2.stdout.on("data", (d) => { stdout2 += String(d); });
  child2.stderr.on("data", (d) => { stderr2 += String(d); });
  const exitCode2: number = await new Promise((resolve) => {
    child2.on("exit", (code) => resolve(code ?? 1));
  });

  const log = fs.existsSync(logPath) ? fs.readFileSync(logPath, "utf8") : "";
  const resumedLine = log.split(/\r?\n/).find((l) => l.includes("RESUMED case=")) ?? "";
  if (resumedLine) {
    console.log(resumedLine.trim());
  } else {
    console.log("RESUMED line not found in night log");
  }

  // Proof no PR was duplicated: drill runs in dry-run and never calls PR creation.
  // Also show the journal has no duplicate side effects by counting RESUMED/skipped info.
  const prMentions = (log.match(/PR_CREATED|gh pr create/gi) ?? []).length;
  console.log(`PR creations observed: ${prMentions} (expected 0 in dry-run drill)`);
  if (exitCode2 !== 0) {
    if (stderr2) console.error(stderr2.trim());
    return exitCode2;
  }
  if (stderr2 && stderr2.trim()) console.error(stderr2.trim());
  if (stdout2 && stdout2.trim()) console.log(stdout2.trim());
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
