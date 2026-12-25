import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { EventEmitter } from "node:events";
import type { ChildProcess } from "node:child_process";
import { runSupervisor, DEFAULT_MAX_RESTARTS, RESTART_DELAY_MS, nightNameLocal, untilDeadlineLocal } from "./supervisor.js";

type FakeChild = ChildProcess & { emitExit: (code: number | null, signal?: NodeJS.Signals | null) => void };

function makeFakeChild(): FakeChild {
  const child = new EventEmitter() as FakeChild;
  (child as any).pid = 4242;
  (child as any).exitCode = null;
  (child as any).signalCode = null;
  (child as any).kill = () => true;
  (child as any).unref = () => undefined;
  child.emitExit = (code, signal = null) => {
    (child as any).exitCode = code;
    (child as any).signalCode = signal;
    child.emit("exit", code, signal);
  };
  return child;
}

function mkTmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-supervisor-"));
}

function makeClock(startIso: string) {
  let nowMs = Date.parse(startIso);
  const sleeps: number[] = [];
  return {
    now: () => new Date(nowMs),
    sleep: async (ms: number) => { sleeps.push(ms); nowMs += ms; },
    sleeps,
    setNow: (iso: string) => { nowMs = Date.parse(iso); },
    advance: (ms: number) => { nowMs += ms; },
  };
}

test("nightNameLocal uses local date parts", () => {
  const d = new Date(2026, 11, 23, 23, 59, 0); // local 2026-12-23
  assert.equal(nightNameLocal(d), "2026-12-23");
});

test("untilDeadlineLocal rolls to next day when time has passed", () => {
  const now = new Date(2026, 0, 2, 8, 0, 0); // 08:00 local
  const d = untilDeadlineLocal("07:00", now);
  assert.equal(d.getDate(), 3);
  assert.equal(d.getHours(), 7);
  assert.equal(d.getMinutes(), 0);
});

test("supervisor uses BACKTRACK_NIGHT from env when set (non-empty)", async () => {
  const tmp = mkTmp();
  const prev = process.env.BACKTRACK_NIGHT;
  process.env.BACKTRACK_NIGHT = "x-night";
  try {
    const clock = makeClock("2026-01-02T20:00:00");
    const spawnCalls: Array<{ cmd: string; args: string[]; env: NodeJS.ProcessEnv }> = [];
    const spawnFn = ((cmd: string, args: string[], options: any) => {
      if (String(cmd).toLowerCase().includes("powershell") || args.includes("-i") || args.includes("--what=idle:sleep")) {
        return makeFakeChild() as unknown as ChildProcess;
      }
      const child = makeFakeChild();
      spawnCalls.push({ cmd, args: [...args], env: { ...(options?.env ?? {}) } });
      queueMicrotask(() => child.emitExit(0));
      return child as unknown as ChildProcess;
    }) as any;

    const code = await runSupervisor({
      until: "23:00",
      configPath: "backtrack.config.json",
      maxRestarts: 5,
      runsDir: tmp,
      spawnFn,
      clock,
      runDoctor: async () => 0,
      nodeExec: "/fake/node",
      cliEntrypoint: "/fake/dist/cli.js",
      cwd: "/fake",
      platform: "linux",
    });

    assert.equal(code, 0);
    assert.equal(spawnCalls.length, 1);
    assert.equal(spawnCalls[0].env.BACKTRACK_NIGHT, "x-night");
    // night dir uses the env night name
    assert.ok(fs.existsSync(path.join(tmp, "x-night", "night.log")));
  } finally {
    if (prev === undefined) delete process.env.BACKTRACK_NIGHT;
    else process.env.BACKTRACK_NIGHT = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("supervisor restarts after non-zero exit and passes same BACKTRACK_NIGHT each time", async () => {
  const tmp = mkTmp();
  try {
    const clock = makeClock("2026-01-02T20:00:00");
    const children: FakeChild[] = [];
    const spawnCalls: Array<{ cmd: string; args: string[]; env: NodeJS.ProcessEnv }> = [];

    const spawnFn = ((cmd: string, args: string[], options: any) => {
      // keep-awake helper: return a child that never exits
      if (String(cmd).toLowerCase().includes("powershell") || args.includes("-i") || args.includes("--what=idle:sleep")) {
        const helper = makeFakeChild();
        return helper as unknown as ChildProcess;
      }
      const child = makeFakeChild();
      children.push(child);
      spawnCalls.push({ cmd, args: [...args], env: { ...(options?.env ?? {}) } });
      // first two runs fail, third exits 0
      const n = children.length;
      queueMicrotask(() => {
        if (n <= 2) child.emitExit(2);
        else child.emitExit(0);
      });
      return child as unknown as ChildProcess;
    }) as any;

    const code = await runSupervisor({
      until: "23:00",
      configPath: "backtrack.config.json",
      maxRestarts: 5,
      runsDir: tmp,
      spawnFn,
      clock,
      runDoctor: async () => 0,
      nodeExec: "/fake/node",
      cliEntrypoint: "/fake/dist/cli.js",
      cwd: "/fake",
      platform: "linux", // avoid powershell specifics; awake helper may be null which is fine
    });

    assert.equal(code, 0);
    assert.equal(spawnCalls.length, 3);
    for (const call of spawnCalls) {
      assert.equal(call.cmd, "/fake/node");
      assert.deepEqual(call.args.slice(1), ["run", "--until", "23:00", "--config", "backtrack.config.json"]);
      assert.equal(call.env.BACKTRACK_NIGHT, "2026-01-02");
    }
    // two restarts => two sleeps of RESTART_DELAY_MS
    const restartSleeps = clock.sleeps.filter((ms) => ms === RESTART_DELAY_MS);
    assert.equal(restartSleeps.length, 2);

    const nightDir = path.join(tmp, "2026-01-02");
    const log = fs.readFileSync(path.join(nightDir, "night.log"), "utf8");
    assert.match(log, /SUPERVISOR_START/);
    assert.match(log, /SUPERVISOR_RESTART attempt=1 exitCode=2/);
    assert.match(log, /SUPERVISOR_RESTART attempt=2 exitCode=2/);
    assert.match(log, /SUPERVISOR_END .*reason=ok/);

    const events = fs.readFileSync(path.join(nightDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const types = events.map((e: any) => e.event);
    assert.ok(types.includes("SUPERVISOR_START"));
    assert.ok(types.filter((t: string) => t === "SUPERVISOR_RESTART").length === 2);
    assert.ok(types.includes("SUPERVISOR_END"));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("supervisor stops after max restarts", async () => {
  const tmp = mkTmp();
  try {
    const clock = makeClock("2026-01-02T20:00:00");
    let runCount = 0;
    const spawnFn = ((cmd: string, args: string[]) => {
      if (String(cmd).toLowerCase().includes("powershell") || args.includes("-i") || args.includes("--what=idle:sleep")) {
        return makeFakeChild() as unknown as ChildProcess;
      }
      runCount++;
      const child = makeFakeChild();
      queueMicrotask(() => child.emitExit(1));
      return child as unknown as ChildProcess;
    }) as any;

    const code = await runSupervisor({
      until: "23:00",
      configPath: "backtrack.config.json",
      maxRestarts: 2,
      runsDir: tmp,
      spawnFn,
      clock,
      runDoctor: async () => 0,
      nodeExec: "/fake/node",
      cliEntrypoint: "/fake/dist/cli.js",
      cwd: "/fake",
      platform: "linux",
    });

    assert.equal(code, 1);
    // initial run + 2 restarts = 3 runs total, then stop
    assert.equal(runCount, 3);
    const nightDir = path.join(tmp, "2026-01-02");
    const log = fs.readFileSync(path.join(nightDir, "night.log"), "utf8");
    assert.match(log, /SUPERVISOR_RESTART attempt=1 exitCode=1/);
    assert.match(log, /SUPERVISOR_RESTART attempt=2 exitCode=1/);
    assert.match(log, /SUPERVISOR_END .*reason=max-restarts/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("supervisor does not restart after exit 0", async () => {
  const tmp = mkTmp();
  try {
    const clock = makeClock("2026-01-02T20:00:00");
    let runCount = 0;
    const spawnFn = ((cmd: string, args: string[]) => {
      if (String(cmd).toLowerCase().includes("powershell") || args.includes("-i") || args.includes("--what=idle:sleep")) {
        return makeFakeChild() as unknown as ChildProcess;
      }
      runCount++;
      const child = makeFakeChild();
      queueMicrotask(() => child.emitExit(0));
      return child as unknown as ChildProcess;
    }) as any;

    const code = await runSupervisor({
      until: "23:00",
      configPath: "backtrack.config.json",
      maxRestarts: 5,
      runsDir: tmp,
      spawnFn,
      clock,
      runDoctor: async () => 0,
      nodeExec: "/fake/node",
      cliEntrypoint: "/fake/dist/cli.js",
      cwd: "/fake",
      platform: "linux",
    });

    assert.equal(code, 0);
    assert.equal(runCount, 1);
    const log = fs.readFileSync(path.join(tmp, "2026-01-02", "night.log"), "utf8");
    assert.doesNotMatch(log, /SUPERVISOR_RESTART/);
    assert.match(log, /SUPERVISOR_END .*reason=ok/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("supervisor does not restart after deadline passes", async () => {
  const tmp = mkTmp();
  try {
    // start at 06:50, deadline 07:00
    const clock = makeClock("2026-01-02T06:50:00");
    let runCount = 0;
    const spawnFn = ((cmd: string, args: string[]) => {
      if (String(cmd).toLowerCase().includes("powershell") || args.includes("-i") || args.includes("--what=idle:sleep")) {
        return makeFakeChild() as unknown as ChildProcess;
      }
      runCount++;
      const child = makeFakeChild();
      queueMicrotask(() => {
        // child fails but we also move time past deadline
        clock.setNow("2026-01-02T07:01:00");
        child.emitExit(1);
      });
      return child as unknown as ChildProcess;
    }) as any;

    const code = await runSupervisor({
      until: "07:00",
      configPath: "backtrack.config.json",
      maxRestarts: 5,
      runsDir: tmp,
      spawnFn,
      clock,
      runDoctor: async () => 0,
      nodeExec: "/fake/node",
      cliEntrypoint: "/fake/dist/cli.js",
      cwd: "/fake",
      platform: "linux",
    });

    assert.equal(code, 0);
    assert.equal(runCount, 1);
    const log = fs.readFileSync(path.join(tmp, "2026-01-02", "night.log"), "utf8");
    assert.doesNotMatch(log, /SUPERVISOR_RESTART/);
    assert.match(log, /SUPERVISOR_END .*reason=deadline/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("night name is fixed at start and unchanged across a fake midnight", async () => {
  const tmp = mkTmp();
  try {
    // start at 23:55 local (use a Date that is local; clock.now() returns Date from ms)
    const start = new Date(2026, 0, 2, 23, 55, 0); // 2026-01-02 23:55 local
    let nowMs = start.getTime();
    const sleeps: number[] = [];
    const clock = {
      now: () => new Date(nowMs),
      sleep: async (ms: number) => { sleeps.push(ms); nowMs += ms; },
    };

    const seenNights: string[] = [];
    let runCount = 0;
    const spawnFn = ((cmd: string, args: string[], options: any) => {
      if (String(cmd).toLowerCase().includes("powershell") || args.includes("-i") || args.includes("--what=idle:sleep")) {
        return makeFakeChild() as unknown as ChildProcess;
      }
      runCount++;
      const env = (options?.env ?? {}) as NodeJS.ProcessEnv;
      seenNights.push(String(env.BACKTRACK_NIGHT));
      const child = makeFakeChild();
      queueMicrotask(() => {
        if (runCount === 1) {
          // cross midnight before failing
          nowMs = new Date(2026, 0, 3, 0, 5, 0).getTime();
          child.emitExit(1);
        } else {
          child.emitExit(0);
        }
      });
      return child as unknown as ChildProcess;
    }) as any;

    const code = await runSupervisor({
      until: "06:00",
      configPath: "backtrack.config.json",
      maxRestarts: 5,
      runsDir: tmp,
      spawnFn,
      clock,
      runDoctor: async () => 0,
      nodeExec: "/fake/node",
      cliEntrypoint: "/fake/dist/cli.js",
      cwd: "/fake",
      platform: "linux",
    });

    assert.equal(code, 0);
    assert.deepEqual(seenNights, ["2026-01-02", "2026-01-02"]);
    // logs should be in the 2026-01-02 folder
    assert.ok(fs.existsSync(path.join(tmp, "2026-01-02", "night.log")));
    assert.ok(!fs.existsSync(path.join(tmp, "2026-01-03", "night.log")));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
