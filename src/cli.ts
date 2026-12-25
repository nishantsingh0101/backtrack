#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { doctor } from "./doctor.js";
import { runNight } from "./run/night.js";
import { writeSite, writeMorningReport } from "./report/site.js";
import { resolveBin } from "./util/bin.js";
import { verifyLogFile } from "./run/verify-log.js";
import { runDemo } from "./run/demo.js";
import { runSupervisor } from "./run/supervisor.js";
import { runStatus } from "./run/status.js";
import { killProcessTree as killProcessTreeImpl } from "./util/process.js";

const COMMANDS = ["run", "night", "status", "drill", "backtest", "report", "site", "doctor", "verify-log", "demo"] as const;
export type Command = (typeof COMMANDS)[number];

export type CommandOutcome =
  | { kind: "usage"; exitCode: number }
  | { kind: "unknown"; command: string; exitCode: number }
  | { kind: "doctor"; exitCode: number }
  | { kind: "run"; exitCode: number }
  | { kind: "night"; exitCode: number }
  | { kind: "status"; exitCode: number }
  | { kind: "drill"; exitCode: number }
  | { kind: "demo"; exitCode: number }
  | { kind: "report"; exitCode: number }
  | { kind: "site"; exitCode: number }
  | { kind: "verify-log"; exitCode: number }
  | { kind: "not-yet"; command: Exclude<Command, "doctor" | "run" | "night" | "status" | "drill" | "demo" | "report" | "site" | "verify-log">; exitCode: number };

export function usage(): string {
  return [
    "Usage: backtrack <command> [args]",
    "",
    "Commands:",
    "  run [--until HH:MM] [--max-cases N] [--dry-run] [--config path] [--simulate]   Run the night shift",
    "  night --until HH:MM [--config path] [--max-restarts N]                          Run the night with a supervisor that restarts on crash",
    "  status [--night YYYY-MM-DD]                                                     Show live status of a night run",
    "  drill [--config path] [--simulate]                                              Pull-the-plug demo (kill during witness, resume)",
    "  backtest                                                                        Replay real advisories (not yet implemented)",
    "  report <night>                                                                  Render morning report for a night",
    "  site [--runs dir] [--out dir]                                                   Build static site from runs",
    "  verify-log [file | --all [runsDir]]   Check the hash chain of events.jsonl",
    "  demo [--keep]                                                                   Run a keyless 2-minute demo (no network, no keys)",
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
  if (command === "night") return { kind: "night", exitCode: 0 };
  if (command === "status") return { kind: "status", exitCode: 0 };
  if (command === "drill") return { kind: "drill", exitCode: 0 };
  if (command === "report") return { kind: "report", exitCode: 0 };
  if (command === "site") return { kind: "site", exitCode: 0 };
  if (command === "verify-log") return { kind: "verify-log", exitCode: 0 };
  if (command === "demo") return { kind: "demo", exitCode: 0 };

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
  try {
    await runNight({ configPath, until, maxCases, dryRun });
    return 0;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`backtrack run: ${message}`);
    return 1;
  }
}

async function nightCommand(argv: string[]): Promise<number> {
  const configPath = getArg(argv, "--config") ?? "backtrack.config.json";
  const until = getArg(argv, "--until");
  const maxRestartsRaw = getArg(argv, "--max-restarts");
  const maxRestarts = maxRestartsRaw ? Number(maxRestartsRaw) : undefined;
  if (!until) {
    console.error("Usage: backtrack night --until HH:MM [--config path] [--max-restarts N]");
    return 1;
  }
  if (maxRestartsRaw !== undefined && (!Number.isFinite(maxRestarts) || (maxRestarts as number) < 0)) {
    console.error("backtrack night: --max-restarts must be a non-negative number");
    return 1;
  }
  try {
    return await runSupervisor({ until, configPath, maxRestarts });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`backtrack night: ${message}`);
    return 1;
  }
}

async function statusCommand(argv: string[]): Promise<number> {
  const night = getArg(argv, "--night");
  const runsDir = path.resolve(process.cwd(), "runs");
  try {
    const out = runStatus({ runsDir, night });
    console.log(out);
    return 0;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`backtrack status: ${message}`);
    return 1;
  }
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

export function killProcessTree(pid: number | undefined): void {
  killProcessTreeImpl(pid);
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
    const child = spawn(resolveBin("gh"), ["pr", "list", "--head", branch, "--state", "open", "--json", "number"], {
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
  const child = spawn(node, cliSpawnArgs(cliEntrypoint, args), {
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

function formatVerifyLine(night: string, result: ReturnType<typeof verifyLogFile>): string {
  if (result.status === "broken") {
    return `${night}: BROKEN at line ${result.errorLine}: ${result.errorReason}`;
  }
  if (result.chainedLines === 0) {
    return `${night}: NOT CHAINED: ${result.lines} lines written before hash chaining, first ${result.firstTime}, last ${result.lastTime}`;
  }
  if (result.unchainedLines > 0) {
    return `${night}: OK: ${result.lines} lines, chain intact (${result.chainedLines} chained, ${result.unchainedLines} written before hash chaining), first ${result.firstTime}, last ${result.lastTime}`;
  }
  return `${night}: OK: ${result.lines} lines, chain intact, first ${result.firstTime}, last ${result.lastTime}`;
}

function formatVerifySingle(result: ReturnType<typeof verifyLogFile>): string {
  if (result.status === "broken") {
    return `BROKEN at line ${result.errorLine}: ${result.errorReason}`;
  }
  if (result.chainedLines === 0) {
    return `NOT CHAINED: ${result.lines} lines written before hash chaining, first ${result.firstTime}, last ${result.lastTime}`;
  }
  if (result.unchainedLines > 0) {
    return `OK: ${result.lines} lines, chain intact (${result.chainedLines} chained, ${result.unchainedLines} written before hash chaining), first ${result.firstTime}, last ${result.lastTime}`;
  }
  return `OK: ${result.lines} lines, chain intact, first ${result.firstTime}, last ${result.lastTime}`;
}

function cliSpawnArgs(cliEntrypoint: string, commandArgs: string[]): string[] {
  if (cliEntrypoint.endsWith(".ts")) {
    // Running from source: re-use the current process exec args (e.g. --import tsx)
    const execArgs = process.execArgv.filter((a) => a !== "--");
    return [...execArgs, cliEntrypoint, ...commandArgs];
  }
  return [cliEntrypoint, ...commandArgs];
}

async function verifyLogCommand(argv: string[]): Promise<number> {
  const hasAll = argv.includes("--all");
  if (hasAll) {
    const runsDirArg = argv.slice(3).find((a) => a !== "--all");
    const runsDir = runsDirArg ? path.resolve(process.cwd(), runsDirArg) : path.join(process.cwd(), "runs");
    if (!fs.existsSync(runsDir)) {
      console.error(`No events.jsonl found under ${runsDir}`);
      return 1;
    }
    const entries = fs.readdirSync(runsDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b));
    const nights: string[] = [];
    for (const name of entries) {
      const eventsPath = path.join(runsDir, name, "events.jsonl");
      if (fs.existsSync(eventsPath)) nights.push(name);
    }
    if (nights.length === 0) {
      console.error(`No events.jsonl found under ${runsDir}`);
      return 1;
    }
    let anyBroken = false;
    for (const night of nights) {
      const eventsPath = path.join(runsDir, night, "events.jsonl");
      const result = verifyLogFile(eventsPath);
      const line = formatVerifyLine(night, result);
      if (result.status === "broken") {
        console.error(line);
        anyBroken = true;
      } else {
        console.log(line);
      }
    }
    return anyBroken ? 1 : 0;
  }

  const file = argv[3];
  if (!file) {
    console.error("Usage: backtrack verify-log <events.jsonl> | --all [runsDir]");
    return 1;
  }
  const filePath = path.resolve(process.cwd(), file);
  const result = verifyLogFile(filePath);
  const line = formatVerifySingle(result);
  if (result.status === "broken") {
    console.error(line);
    return 1;
  }
  console.log(line);
  return 0;
}

async function drillCommand(argv: string[]): Promise<number> {
  const configPath = getArg(argv, "--config") ?? "backtrack.config.json";
  const simulate = hasFlag(argv, "--simulate");
  const waitMinutesRaw = getArg(argv, "--wait-minutes");
  const waitMinutes = waitMinutesRaw ? Number(waitMinutesRaw) : 30;
  if (!Number.isFinite(waitMinutes) || waitMinutes <= 0) {
    console.error("drill: --wait-minutes must be a positive number");
    return 1;
  }

  const night = `drill-${Date.now()}`;
  const nightDir = path.resolve(process.cwd(), "runs", night);
  const logPath = path.join(nightDir, "night.log");

  const node = process.execPath;
  const cliEntrypoint = process.argv[1] ?? path.resolve("dist/cli.js");
  const runCliArgs = ["run", "--config", configPath, "--max-cases", "1"];
  if (simulate) runCliArgs.push("--simulate");
  const runArgs = cliSpawnArgs(cliEntrypoint, runCliArgs);

  // First run: real pipeline (simulate only when explicitly requested). Kill during witness.
  const child = spawn(node, runArgs, {
    cwd: process.cwd(),
    env: { ...process.env, BACKTRACK_DRILL: "1", BACKTRACK_NIGHT: night },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stderr = "";
  child.stderr.on("data", (d) => { stderr += String(d); });

  // Wait until witness step is observed in log.
  const deadline = Date.now() + waitMinutes * 60_000;
  let sawWitness = false;
  let sawDrillMarker = false;
  let childExitedEarly: number | null = null;
  while (Date.now() < deadline) {
    const log = readTextIfExists(logPath);
    if (log.includes("DRILL_IN_WITNESS")) {
      sawWitness = true;
      sawDrillMarker = true;
      break;
    }
    if (log.includes("WITNESS_START case=")) {
      sawWitness = true;
      // Prefer the explicit drill marker, but do not wait forever if missing.
    }
    if (sawWitness) {
      // Give the marker a short grace period to land on disk.
      await sleep(250);
      const log2 = readTextIfExists(logPath);
      if (log2.includes("DRILL_IN_WITNESS")) {
        sawDrillMarker = true;
      }
      break;
    }
    if (child.exitCode !== null) {
      childExitedEarly = child.exitCode;
      break;
    }
    await sleep(100);
  }

  if (!sawWitness) {
    killProcessTree(child.pid);
    const nightLog = readTextIfExists(logPath);
    const nightErrLine = nightLog.split(/\r?\n/).find((l) => l.includes("NIGHT_ERROR")) ?? "";
    if (childExitedEarly !== null && childExitedEarly !== 0) {
      const detail = nightErrLine.trim() || stderr.trim() || `child exited ${childExitedEarly}`;
      console.error(`drill: night run failed before witness: ${detail}`);
      if (stderr.trim() && stderr.trim() !== detail) console.error(stderr.trim());
      return 1;
    }
    console.error(`drill: did not observe witness step within ${waitMinutes} minute(s)`);
    if (nightErrLine.trim()) console.error(nightErrLine.trim());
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
  const resumed = await runNodeCli(runArgs, {
    ...process.env,
    BACKTRACK_DRILL: "0",
    BACKTRACK_NIGHT: night,
  });

  const log = readTextIfExists(logPath);
  const resumedLine = log.split(/\r?\n/).find((l) => l.includes("RESUMED case=")) ?? "";
  const caseId = findFirstCaseId(nightDir);
  const fixStartCount = caseId
    ? (log.match(new RegExp(String.raw`FIX_START case=${caseId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "g")) ?? []).length
    : 0;
  // A resumed run should not execute fix again: the journal records it as succeeded/replayed.
  // We infer "did not run fix again" by checking the log has no second FIX_START after resume marker
  // and that the resumed line reports a skipped fix step when present.
  const resumedIndex = log.indexOf("RESUMED case=");
  const fixStartsAfterResume = resumedIndex >= 0
    ? (log.slice(resumedIndex).match(/FIX_START case=/g) ?? []).length
    : fixStartCount;
  const fixReran = fixStartsAfterResume > 0;
  const resumedSkippedFix = /RESUMED case=\S+ at step=\S+ skipped=\d+/.test(resumedLine) && !fixReran;

  let openPrCount: number | null = null;
  let prNumber: number | null = null;
  if (caseId) {
    const branch = `backtrack/${caseId}`;
    const prInfo = loadCasePrInfo(nightDir, caseId);
    prNumber = prInfo?.number ?? null;
    openPrCount = await countOpenPrsForBranch(branch, process.cwd());
  }

  const checks: Array<{ name: string; pass: boolean; detail: string }> = [
    { name: "witness observed", pass: sawWitness, detail: sawDrillMarker ? "DRILL_IN_WITNESS" : "WITNESS_START" },
    { name: "resumed", pass: resumedLine.length > 0, detail: resumedLine.trim() || "missing RESUMED line" },
    { name: "fix not rerun", pass: !fixReran, detail: fixReran ? `FIX_START seen ${fixStartsAfterResume} time(s) after resume` : "no FIX_START after resume" },
    { name: "single PR", pass: openPrCount === null ? prNumber !== null : openPrCount <= 1, detail: openPrCount === null ? (prNumber !== null ? `pr.json #${prNumber} (gh unavailable)` : "no PR evidence") : `${openPrCount} open` },
    { name: "resumed run exit", pass: resumed.exitCode === 0, detail: `exit ${resumed.exitCode}` },
  ];

  const pass = checks.every((c) => c.pass);
  console.log(`drill: ${pass ? "PASS" : "FAIL"}`);
  for (const c of checks) {
    console.log(`- ${c.pass ? "ok" : "fail"}: ${c.name} (${c.detail})`);
  }
  if (caseId) {
    console.log(`- case: ${caseId}`);
  }
  if (resumedLine.trim()) {
    console.log(`- ${resumedLine.trim()}`);
  }

  if (resumed.stderr.trim()) console.error(resumed.stderr.trim());
  if (resumed.stdout.trim()) console.log(resumed.stdout.trim());
  if (stderr.trim() && !pass) console.error(stderr.trim());
  if (!pass) {
    const failed = checks.filter((c) => !c.pass).map((c) => c.name).join(", ");
    console.error(`drill: FAILED (${failed})`);
  }
  return pass ? 0 : 1;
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
    case "night":
      process.exitCode = await nightCommand(argv);
      return;
    case "status":
      process.exitCode = await statusCommand(argv);
      return;
    case "drill":
      process.exitCode = await drillCommand(argv);
      return;
    case "demo": {
      const result = await runDemo({
        keep: hasFlag(argv, "--keep"),
        cliEntrypoint: process.argv[1] ?? path.resolve("dist/cli.js"),
        nodeExec: process.execPath,
        cwd: process.cwd(),
        env: process.env,
      });
      process.stdout.write(result.stdout);
      if (result.stderr.trim()) process.stderr.write(result.stderr.trim() + "\n");
      process.exitCode = result.passed ? 0 : 1;
      return;
    }
    case "report":
      process.exitCode = await reportCommand(argv);
      return;
    case "site":
      process.exitCode = await siteCommand(argv);
      return;
    case "verify-log":
      process.exitCode = await verifyLogCommand(argv);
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
