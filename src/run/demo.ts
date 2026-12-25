import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { resolveBin } from "../util/bin.js";

function ts(): string {
  return new Date().toISOString();
}

function runGit(args: string[], cwd: string): { status: number; stdout: string; stderr: string } {
  const r = spawnSync(resolveBin("git"), args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return { status: r.status ?? 1, stdout: String(r.stdout ?? ""), stderr: String(r.stderr ?? "") };
}

function mustGit(args: string[], cwd: string, label: string): void {
  const r = runGit(args, cwd);
  if (r.status !== 0) {
    const detail = (r.stderr || r.stdout || "").trim();
    throw new Error(`${label} failed: ${detail}`);
  }
}

export type DemoSetup = {
  tempDir: string;
  originRepo: string;
  targetDir: string;
  configPath: string;
  nightName: string;
};

export function setupDemoWorkspace(prefix = "backtrack-demo-"): DemoSetup {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const originRepo = path.join(tempDir, "origin.git");
  const targetDir = path.join(tempDir, "target");

  mustGit(["init", "--bare", "--initial-branch=main", originRepo], tempDir, "git init --bare");

  mustGit(["clone", originRepo, targetDir], tempDir, "git clone");
  mustGit(["config", "user.email", "demo@backtrack.local"], targetDir, "git config user.email");
  mustGit(["config", "user.name", "Backtrack Demo"], targetDir, "git config user.name");

  fs.mkdirSync(path.join(targetDir, "src"), { recursive: true });
  fs.writeFileSync(path.join(targetDir, "src", "target.ts"), "export const re = /(a+)+$/;\n");
  fs.writeFileSync(path.join(targetDir, "package.json"), JSON.stringify({ name: "demo-target", version: "1.0.0" }, null, 2) + "\n");

  mustGit(["add", "."], targetDir, "git add");
  mustGit(["commit", "-m", "initial commit"], targetDir, "git commit");
  mustGit(["branch", "-M", "main"], targetDir, "git branch -M main");
  mustGit(["push", "-u", "origin", "main"], targetDir, "git push");

  const configPath = path.join(tempDir, "backtrack.config.json");
  const config = {
    targets: [
      {
        repo: "demo/target",
        branch: "main",
        sonarProjectKey: "demo",
        localPath: path.resolve(targetDir),
      },
    ],
    attackTimeoutMs: 2000,
    slowMs: 100,
    fixedMs: 10,
    fuzzCount: 20000,
  };
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n");

  const nightName = `demo-${Date.now()}`;
  return { tempDir, originRepo, targetDir, configPath, nightName };
}

function readTextIfExists(filePath: string): string {
  try {
    return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
  } catch {
    return "";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function killProcessTree(pid: number | undefined): void {
  if (!pid) return;
  if (process.platform === "win32") {
    spawn(resolveBin("taskkill"), ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    // ignore
  }
}

function cliArgs(cliEntrypoint: string, args: string[]): string[] {
  if (cliEntrypoint.endsWith(".ts")) {
    return [...process.execArgv, cliEntrypoint, ...args];
  }
  return [cliEntrypoint, ...args];
}

async function runNodeCli(
  args: string[],
  env: NodeJS.ProcessEnv,
  cwd: string,
  nodeExec: string
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(nodeExec, args, {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += String(d); });
    child.stderr.on("data", (d) => { stderr += String(d); });
    child.on("exit", (code) => {
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });
    child.on("error", (e) => {
      resolve({ exitCode: 1, stdout: "", stderr: String(e) });
    });
  });
}

export type DemoOptions = {
  keep?: boolean;
  cliEntrypoint?: string;
  nodeExec?: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
};

export type DemoResult = {
  ok: boolean;
  passed: boolean;
  tempDir: string;
  nightDir: string;
  reason?: string;
  stdout: string;
  stderr: string;
};

export async function runDemo(opts: DemoOptions = {}): Promise<DemoResult> {
  const lines: string[] = [];
  const log = (msg: string) => { lines.push(msg); };

  const nodeExec = opts.nodeExec ?? process.execPath;
  const cliEntrypoint = opts.cliEntrypoint ?? process.argv[1] ?? path.resolve("dist/cli.js");

  let setup: DemoSetup;
  try {
    setup = setupDemoWorkspace();
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    log(`${ts()} DEMO FAILED: ${reason}`);
    return { ok: false, passed: false, tempDir: "", nightDir: "", reason, stdout: lines.join("\n") + "\n", stderr: "" };
  }

  const { tempDir, configPath, nightName } = setup;
  const nightDir = path.join(tempDir, "runs", nightName);
  const logPath = path.join(nightDir, "night.log");
  fs.mkdirSync(nightDir, { recursive: true });

  log(`${ts()} started night=${nightName}`);
  log(`${ts()} temp=${tempDir}`);

  const runArgs = cliArgs(cliEntrypoint, ["run", "--config", configPath, "--max-cases", "1", "--simulate"]);

  const child = spawn(nodeExec, runArgs, {
    cwd: tempDir,
    env: { ...process.env, ...(opts.env ?? {}), BACKTRACK_DRILL: "1", BACKTRACK_NIGHT: nightName, BACKTRACK_SIMULATE: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let childStderr = "";
  child.stdout.on("data", (d) => { /* ignore stdout from child */ void d; });
  child.stderr.on("data", (d) => { childStderr += String(d); });

  const deadline = Date.now() + 60_000;
  let sawWitness = false;
  while (Date.now() < deadline) {
    const nightLog = readTextIfExists(logPath);
    if (nightLog.includes("DRILL_IN_WITNESS") || nightLog.includes("WITNESS_START case=")) {
      await sleep(250);
      const nightLog2 = readTextIfExists(logPath);
      if (nightLog2.includes("WITNESS_START case=") || nightLog2.includes("DRILL_IN_WITNESS")) {
        sawWitness = true;
        break;
      }
    }
    if (child.exitCode !== null) break;
    await sleep(100);
  }

  if (!sawWitness) {
    killProcessTree(child.pid);
    const nightLog = readTextIfExists(logPath);
    const nightErrLine = nightLog.split(/\r?\n/).find((l) => l.includes("NIGHT_ERROR")) ?? "";
    const reason = nightErrLine.trim() || childStderr.trim() || "did not observe witness step";
    log(`${ts()} DEMO FAILED: ${reason}`);
    log(`night.log: ${logPath}`);
    log(`events.jsonl: ${path.join(nightDir, "events.jsonl")}`);
    log(`morning-report.html: ${path.join(nightDir, "morning-report.html")}`);
    log(`temp: ${tempDir}`);
    return { ok: false, passed: false, tempDir, nightDir, reason, stdout: lines.join("\n") + "\n", stderr: childStderr };
  }

  log(`${ts()} killed during witness`);
  killProcessTree(child.pid);
  await new Promise<void>((resolve) => {
    child.on("exit", () => resolve());
    setTimeout(() => resolve(), 5000);
  });

  log(`${ts()} restarted`);
  const resumed = await runNodeCli(runArgs, {
    ...process.env,
    ...(opts.env ?? {}),
    BACKTRACK_DRILL: "0",
    BACKTRACK_NIGHT: nightName,
    BACKTRACK_SIMULATE: "1",
  }, tempDir, nodeExec);

  const nightLog = readTextIfExists(logPath);
  const resumedLine = nightLog.split(/\r?\n/).find((l) => l.includes("RESUMED case=")) ?? "";
  const resumedMatch = resumedLine.match(/RESUMED case=\S+ at step=(\S+)/);
  const resumedStep = resumedMatch ? resumedMatch[1] : "";

  if (resumedLine) {
    log(`${ts()} RESUMED at step ${resumedStep || "unknown"}`);
  } else {
    log(`${ts()} resumed (no RESUMED marker found)`);
  }

  const caseFinished = nightLog.includes("NIGHT_END");
  const hasFailed = nightLog.includes("CASE_FAILED") || nightLog.includes("NIGHT_ERROR");
  const hasCaseDecision = /PR_READY|DECIDED|NIGHT_END/.test(nightLog);

  let verdict = "unknown";
  const reportPath = path.join(nightDir, "report.json");
  if (fs.existsSync(reportPath)) {
    try {
      const report = JSON.parse(fs.readFileSync(reportPath, "utf8")) as { cases?: Array<{ decision?: string }> };
      const decisions = (report.cases ?? []).map((c) => c.decision ?? "pending");
      verdict = decisions.length > 0 ? decisions.join(",") : "no-cases";
    } catch {
      // ignore
    }
  }

  const finishedOnce = caseFinished && hasCaseDecision && !hasFailed && resumed.exitCode === 0;

  if (finishedOnce) {
    log(`${ts()} finished verdict=${verdict}`);
  } else {
    if (resumed.exitCode !== 0) {
      log(`${ts()} resumed run exited non-zero: ${resumed.exitCode}`);
    }
    if (hasFailed) {
      const errLine = nightLog.split(/\r?\n/).find((l) => l.includes("NIGHT_ERROR") || l.includes("CASE_FAILED")) ?? "";
      if (errLine) log(`${ts()} ${errLine.trim()}`);
    }
  }

  const eventsPath = path.join(nightDir, "events.jsonl");
  const reportHtml = path.join(nightDir, "morning-report.html");
  log(`night.log: ${logPath}`);
  log(`events.jsonl: ${eventsPath}`);
  log(`morning-report.html: ${reportHtml}`);
  log(`temp: ${tempDir}`);

  const passed = finishedOnce && !!resumedLine;
  if (passed) {
    log("DEMO PASSED");
  } else {
    const reason = !resumedLine
      ? "missing RESUMED marker"
      : (resumed.exitCode !== 0 ? `resumed run exited ${resumed.exitCode}` : (hasFailed ? "night reported failure" : "case did not finish cleanly"));
    log(`DEMO FAILED: ${reason}`);
  }

  const stdout = lines.join("\n") + "\n";
  const stderrOut = [childStderr.trim(), resumed.stderr.trim()].filter(Boolean).join("\n");
  return { ok: true, passed, tempDir, nightDir, reason: passed ? undefined : (lines[lines.length - 1] ?? "").replace(/^DEMO FAILED: /, ""), stdout, stderr: stderrOut };
}