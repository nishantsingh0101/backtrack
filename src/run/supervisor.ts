import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync, type ChildProcess, type SpawnOptions } from "node:child_process";
import { resolveBin } from "../util/bin.js";
import { writeNightLog, writeEventJsonl } from "./log.js";
import { killProcessTree } from "../util/process.js";

export const RESTART_DELAY_MS = 15_000;
export const DEFAULT_MAX_RESTARTS = 20;

export type SpawnFn = (command: string, args: string[], options: SpawnOptions) => ChildProcess;

export type Clock = {
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
};

export type SupervisorOptions = {
  until: string;
  configPath?: string;
  maxRestarts?: number;
  runsDir?: string;
  cliEntrypoint?: string;
  nodeExec?: string;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  spawnFn?: SpawnFn;
  clock?: Clock;
  runDoctor?: () => Promise<number> | number;
  onSignal?: (signal: "SIGINT" | "SIGTERM", handler: () => void) => void;
  platform?: NodeJS.Platform;
};

export function nightNameLocal(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function untilDeadlineLocal(until: string, now: Date): Date {
  if (!/^\d{2}:\d{2}$/.test(until)) {
    throw new Error(`Invalid --until value: ${until} (expected HH:MM)`);
  }
  const [hhRaw, mmRaw] = until.split(":");
  const hh = Number(hhRaw);
  const mm = Number(mmRaw);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    throw new Error(`Invalid --until value: ${until} (expected HH:MM)`);
  }
  const d = new Date(now);
  d.setHours(hh, mm, 0, 0);
  if (d.getTime() <= now.getTime()) {
    d.setDate(d.getDate() + 1);
  }
  return d;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveBinSafe(name: "powershell" | "caffeinate" | "systemd-inhibit"): string | null {
  try {
    return resolveBin(name);
  } catch {
    // On Linux/macOS the absolute path may not be in our limited resolver; fall back to which-style lookup is already in resolveBin.
    return null;
  }
}

function resolveAwakeCommand(platform: NodeJS.Platform, supervisorPid: number): { cmd: string; args: string[]; label: string } | null {
  if (platform === "win32") {
    const ps = resolveBinSafe("powershell");
    if (!ps) return null;
    // Hidden PowerShell loop that keeps the system awake. 0x80000003 = ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_AWAYMODE_REQUIRED
    const script = [
      "$sig = '[DllImport(\"kernel32.dll\",CharSet=CharSet.Auto,SetLastError=true)] public static extern uint SetThreadExecutionState(uint esFlags);';",
      "Add-Type -MemberDefinition $sig -Name Win32SetThreadExecutionState -Namespace Win32Functions;",
      "while ($true) { [Win32Functions.Win32SetThreadExecutionState]::SetThreadExecutionState([uint32]'0x80000003') | Out-Null; Start-Sleep -Seconds 50 }",
    ].join(" ");
    return { cmd: ps, args: ["-NoProfile", "-WindowStyle", "Hidden", "-Command", script], label: "SetThreadExecutionState" };
  }
  if (platform === "darwin") {
    const caffeinate = resolveBinSafe("caffeinate");
    if (!caffeinate) return null;
    return { cmd: caffeinate, args: ["-i", "-w", String(supervisorPid)], label: "caffeinate" };
  }
  // linux and others
  const inhibit = resolveBinSafe("systemd-inhibit");
  if (!inhibit) return null;
  return { cmd: inhibit, args: ["--what=idle:sleep", "--why=backtrack", "sleep", "infinity"], label: "systemd-inhibit" };
}



type ExitInfo = { code: number | null; signal: NodeJS.Signals | null };

function waitForExit(child: ChildProcess): Promise<ExitInfo> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve({ code: child.exitCode, signal: child.signalCode as NodeJS.Signals | null });
      return;
    }
    child.once("exit", (code, signal) => resolve({ code, signal: signal as NodeJS.Signals | null }));
    child.once("error", () => resolve({ code: 1, signal: null }));
  });
}

function hasDoctorFailure(exitCode: number): boolean {
  return exitCode !== 0;
}

async function defaultRunDoctor(): Promise<number> {
  // doctor() prints table and returns 0 today; treat non-ok check as failure for supervisor start.
  // We re-run the checks ourselves to get a real failure signal.
  const { collectDoctorChecks, formatDoctorTable, loadDotEnvIfPresent } = await import("../doctor.js");
  if (process.env) {
    loadDotEnvIfPresent(".env");
  }
  const checks = collectDoctorChecks(process.env);
  // Print table to stdout for visibility.
  process.stdout.write(formatDoctorTable(checks) + "\n");
  const failed = checks.some((c) => c.status === "fail");
  return failed ? 1 : 0;
}

export async function runSupervisor(options: SupervisorOptions): Promise<number> {
  const platform = options.platform ?? process.platform;
  const spawnFn = options.spawnFn ?? spawn;
  const clock = options.clock ?? { now: () => new Date(), sleep: defaultSleep };
  const cwd = options.cwd ?? process.cwd();
  const configPath = options.configPath ?? "backtrack.config.json";
  const maxRestarts = options.maxRestarts ?? DEFAULT_MAX_RESTARTS;
  const runsDir = path.resolve(cwd, options.runsDir ?? "runs");
  const nodeExec = options.nodeExec ?? process.execPath;
  const cliEntrypoint = options.cliEntrypoint ?? path.resolve(cwd, "dist", "cli.js");
  const runDoctor = options.runDoctor ?? defaultRunDoctor;
  const deadline = untilDeadlineLocal(options.until, clock.now());
  const envNight = (options.env?.BACKTRACK_NIGHT ?? process.env.BACKTRACK_NIGHT ?? "").trim();
  const night = envNight.length > 0 ? envNight : nightNameLocal(clock.now());
  const nightDir = path.join(runsDir, night);
  fs.mkdirSync(nightDir, { recursive: true });

  const doctorExit = await runDoctor();
  if (hasDoctorFailure(doctorExit)) {
    const msg = "Doctor checks failed. Fix the issues above before starting the night supervisor.";
    console.error(msg);
    writeNightLog(nightDir, `SUPERVISOR_END night=${night} reason=doctor-failed`);
    writeEventJsonl(nightDir, { event: "SUPERVISOR_END", night, reason: "doctor-failed" });
    return 1;
  }

  writeNightLog(nightDir, `SUPERVISOR_START night=${night} until=${options.until} deadline=${deadline.toISOString()} maxRestarts=${maxRestarts}`);
  writeEventJsonl(nightDir, { event: "SUPERVISOR_START", night, until: options.until, deadline: deadline.toISOString(), maxRestarts });

  const logPath = path.join(nightDir, "supervisor.out.log");
  const logFd = fs.openSync(logPath, "a");

  let activeChild: ChildProcess | null = null;
  let stopping = false;
  let stopReason: "signal" | "deadline" | "ok" | "max-restarts" | null = null;

  const awake = startAwakeKeeper(platform, spawnFn, nightDir);
  if (!awake) {
    const warn = "Could not start keep-awake helper; continuing without it.";
    writeNightLog(nightDir, `SUPERVISOR_WARN ${warn}`);
    writeEventJsonl(nightDir, { event: "SUPERVISOR_WARN", night, message: warn });
  }

  const shutdown = (signal: "SIGINT" | "SIGTERM"): void => {
    if (stopping) return;
    stopping = true;
    stopReason = "signal";
    writeNightLog(nightDir, `SUPERVISOR_SIGNAL signal=${signal}`);
    writeEventJsonl(nightDir, { event: "SUPERVISOR_SIGNAL", night, signal });
    if (activeChild && activeChild.pid) {
      killProcessTree(activeChild.pid);
    }
  };

  const onSigInt = () => shutdown("SIGINT");
  const onSigTerm = () => shutdown("SIGTERM");
  if (options.onSignal) {
    options.onSignal("SIGINT", onSigInt);
    options.onSignal("SIGTERM", onSigTerm);
  } else {
    process.on("SIGINT", onSigInt);
    process.on("SIGTERM", onSigTerm);
  }

  let restarts = 0;
  try {
    while (true) {
      if (stopping) break;
      if (clock.now().getTime() >= deadline.getTime()) {
        stopReason = "deadline";
        break;
      }

      const childArgs = [cliEntrypoint, "run", "--until", options.until, "--config", configPath];
      const childEnv = { ...process.env, ...(options.env ?? {}), BACKTRACK_NIGHT: night };
      activeChild = spawnFn(nodeExec, childArgs, {
        cwd,
        env: childEnv,
        stdio: ["ignore", logFd, logFd],
      });

      const exit = await waitForExit(activeChild);
      activeChild = null;

      if (stopping) {
        stopReason = "signal";
        break;
      }

      const code = exit.code ?? (exit.signal ? 1 : 0);
      if (code === 0) {
        stopReason = "ok";
        break;
      }

      if (clock.now().getTime() >= deadline.getTime()) {
        stopReason = "deadline";
        break;
      }

      if (restarts >= maxRestarts) {
        const msg = `Max restarts reached (${maxRestarts}). Stopping supervisor.`;
        writeNightLog(nightDir, `SUPERVISOR_END night=${night} reason=max-restarts restarts=${restarts}`);
        writeEventJsonl(nightDir, { event: "SUPERVISOR_END", night, reason: "max-restarts", restarts });
        console.error(msg);
        stopReason = "max-restarts";
        break;
      }

      restarts += 1;
      const restartLine = `SUPERVISOR_RESTART attempt=${restarts} exitCode=${code}`;
      writeNightLog(nightDir, restartLine);
      writeEventJsonl(nightDir, { event: "SUPERVISOR_RESTART", night, attempt: restarts, exitCode: code });
      console.error(`${restartLine} (waiting ${Math.round(RESTART_DELAY_MS / 1000)}s before restart)`);

      await clock.sleep(RESTART_DELAY_MS);
      if (stopping) break;
      if (clock.now().getTime() >= deadline.getTime()) {
        stopReason = "deadline";
        break;
      }
    }
  } finally {
    try { fs.closeSync(logFd); } catch { /* ignore */ }
    stopAwakeKeeper(awake);
    if (options.onSignal) {
      // caller owns signal lifecycle when injecting handlers
    } else {
      process.removeListener("SIGINT", onSigInt);
      process.removeListener("SIGTERM", onSigTerm);
    }
  }

  const finalReason = stopReason ?? (clock.now().getTime() >= deadline.getTime() ? "deadline" : "ok");
  if (finalReason !== "max-restarts") {
    // max-restarts already logged SUPERVISOR_END above
    writeNightLog(nightDir, `SUPERVISOR_END night=${night} reason=${finalReason} restarts=${restarts}`);
    writeEventJsonl(nightDir, { event: "SUPERVISOR_END", night, reason: finalReason, restarts });
  }

  if (finalReason === "max-restarts") return 1;
  if (finalReason === "signal") return 130;
  return 0;
}

export type AwakeKeeper = { child: ChildProcess; label: string } | null;

export function startAwakeKeeper(platform: NodeJS.Platform, spawnFn: SpawnFn, nightDir: string): AwakeKeeper {
  const cmd = resolveAwakeCommand(platform, process.pid);
  if (!cmd) return null;
  try {
    const child = spawnFn(cmd.cmd, cmd.args, {
      stdio: "ignore",
      detached: platform !== "win32",
      windowsHide: true,
    });
    child.unref?.();
    writeNightLog(nightDir, `SUPERVISOR_AWAKE tool=${cmd.label} pid=${child.pid ?? "?"}`);
    writeEventJsonl(nightDir, { event: "SUPERVISOR_AWAKE", tool: cmd.label, pid: child.pid ?? null });
    return { child, label: cmd.label };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    writeNightLog(nightDir, `SUPERVISOR_WARN keep-awake failed: ${msg}`);
    writeEventJsonl(nightDir, { event: "SUPERVISOR_WARN", message: `keep-awake failed: ${msg}` });
    return null;
  }
}

export function stopAwakeKeeper(keeper: AwakeKeeper): void {
  if (!keeper) return;
  const pid = keeper.child.pid;
  if (!pid) return;
  try {
    if (process.platform === "win32") {
      // Use taskkill for reliable termination on Windows.
      try {
        const taskkill = resolveBin("taskkill");
        spawn(taskkill, ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
      } catch {
        keeper.child.kill();
      }
    } else {
      try {
        process.kill(-pid, "SIGTERM");
      } catch {
        keeper.child.kill("SIGTERM");
      }
    }
  } catch {
    // ignore
  }
}
