import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fixWithTirion } from "./index.js";
import { buildTaskMarkdown, parseTirionStdout, isAllowedChange, detectChangedFiles, pickEnv } from "./tirion.js";
import type { Case } from "../cases/model.js";
import { resolveBin } from "../util/bin.js";
import { ModelRotation } from "./models.js";

function makeCase(): Case {
  return {
    id: "abc123def456",
    repo: "owner/repo",
    file: "src/target.ts",
    line: 2,
    pattern: "(a+)+$",
    flags: "",
    source: "scan",
  };
}

function makeWorktree(): { dir: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fixer-"));
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  const target = path.join(dir, "src", "target.ts");
  fs.writeFileSync(
    target,
    [
      "export function check(input: string): boolean {",
      "  const re = /(a+)+$/;",
      "  return re.test(input);",
      "}",
      "",
    ].join("\n"),
    "utf-8",
  );
  const git = resolveBin("git");
  spawnSync(git, ["init"], { cwd: dir, encoding: "utf-8" });
  spawnSync(git, ["config", "user.email", "test@example.com"], { cwd: dir, encoding: "utf-8" });
  spawnSync(git, ["config", "user.name", "Test"], { cwd: dir, encoding: "utf-8" });
  spawnSync(git, ["add", "."], { cwd: dir, encoding: "utf-8" });
  spawnSync(git, ["commit", "-m", "init"], { cwd: dir, encoding: "utf-8" });
  return {
    dir,
    cleanup: () => {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

function writeFakeTirion(dir: string, name: string, script: string): string {
  const file = path.join(dir, name);
  fs.writeFileSync(file, script, "utf-8");
  return file;
}

test("buildTaskMarkdown includes case, attack, constraints, and memory hints", () => {
  const md = buildTaskMarkdown({
    caseRecord: makeCase(),
    worktree: "/tmp/wt",
    attackPreview: "aaaaaaaaaaaaaaaaaaaa!",
    attackLength: 50000,
    growth: [
      { len: 1000, ms: 5 },
      { len: 5000, ms: 200 },
    ],
    memoryHints: ["use a negated character class", "avoid nested quantifiers"],
    caseDir: "/tmp/case",
  });
  assert.match(md, /caseId: abc123def456/);
  assert.match(md, /file: src\/target\.ts/);
  assert.match(md, /line: 2/);
  assert.match(md, /attack string length: 50000/);
  assert.match(md, /len=1000 ms=5/);
  assert.match(md, /Rewrite ONLY this regex/);
  assert.match(md, /use a negated character class/);
  assert.match(md, /avoid nested quantifiers/);
  assert.match(md, /Do not touch other code/);
});

test("buildTaskMarkdown includes retry facts when provided", () => {
  const md = buildTaskMarkdown({
    caseRecord: makeCase(),
    worktree: "/tmp/wt",
    attackPreview: "aaa",
    attackLength: 10,
    growth: [],
    memoryHints: [],
    retryFacts: "previous attempt still slow on 50k input",
    caseDir: "/tmp/case",
  });
  assert.match(md, /Retry facts/);
  assert.match(md, /previous attempt still slow/);
});

test("parseTirionStdout parses last JSON line", () => {
  const stdout = [
    "some log line",
    '{"final_text":"done","outcome":"ok","session_id":"sess_123","usage":{"tokens":10}}',
  ].join("\n");
  const parsed = parseTirionStdout(stdout);
  assert.ok(parsed);
  assert.equal(parsed?.outcome, "ok");
  assert.equal(parsed?.session_id, "sess_123");
});

test("parseTirionStdout returns null when no JSON", () => {
  assert.equal(parseTirionStdout("no json here"), null);
});

test("isAllowedChange rejects edits to other files", () => {
  const res = isAllowedChange(["src/other.ts"], "src/target.ts");
  assert.equal(res.ok, false);
  assert.match(String(res.reason), /disallowed file/);
});

test("isAllowedChange accepts the flagged file only", () => {
  const res = isAllowedChange(["src/target.ts"], "src/target.ts");
  assert.equal(res.ok, true);
});

test("detectChangedFiles returns no changes when git status is clean", () => {
  const wt = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fixer-detect-"));
  try {
    spawnSync(resolveBin("git"), ["init"], { cwd: wt, encoding: "utf-8" });
    const files = detectChangedFiles(wt, "src/target.ts", "no changes");
    assert.deepEqual(files, []);
  } finally {
    fs.rmSync(wt, { recursive: true, force: true });
  }
});

test("fixWithTirion runs a fake tirion that edits the flagged file", async () => {
  const wt = makeWorktree();
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fake-tirion-"));
  const prev = process.env.TIRION_BIN;
  try {
    const fake = writeFakeTirion(
      fakeDir,
      "fake-tirion.js",
      [
        "const fs = require('fs');",
        "const path = require('path');",
        "const args = process.argv.slice(2);",
        "const cdIdx = args.indexOf('--cd');",
        "const cwd = cdIdx >= 0 ? args[cdIdx + 1] : process.cwd();",
        "const target = path.join(cwd, 'src', 'target.ts');",
        "const content = fs.readFileSync(target, 'utf-8');",
        "const updated = content.replace('/(a+)+$/', '/(a+)$/');",
        "fs.writeFileSync(target, updated, 'utf-8');",
        "console.log(JSON.stringify({ final_text: 'fixed', outcome: 'ok', session_id: 'sess_fake_1' }));",
        "process.exit(0);",
      ].join("\n") + "\n",
    );
    process.env.TIRION_BIN = fake;

    const result = await fixWithTirion({
      caseRecord: makeCase(),
      worktree: wt.dir,
      attackPreview: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaa!",
      attackLength: 50000,
      growth: [
        { len: 1000, ms: 2 },
        { len: 5000, ms: 50 },
        { len: 20000, ms: "timeout" },
      ],
      memoryHints: ["avoid nested quantifiers"],
    });

    assert.equal(result.ok, true);
    assert.equal(result.outcome, "ok");
    assert.equal(result.exitCode, 0);
    assert.equal(result.newSource, "(a+)$");
    assert.equal(result.newFlags, "");
    assert.equal(result.attempts, 1);
    assert.deepEqual(result.changedFiles, ["src/target.ts"]);

    const resultPath = path.join(wt.dir, ".backtrack", "cases", "abc123def456", "tirion-result.json");
    assert.equal(fs.existsSync(resultPath), true);
    const saved = JSON.parse(fs.readFileSync(resultPath, "utf-8")) as { ok: boolean; caseId: string };
    assert.equal(saved.ok, true);
    assert.equal(saved.caseId, "abc123def456");

    const taskPath = path.join(wt.dir, ".backtrack", "cases", "abc123def456", "attempt-1", "tirion-task.md");
    assert.equal(fs.existsSync(taskPath), true);
    const task = fs.readFileSync(taskPath, "utf-8");
    assert.match(task, /Rewrite ONLY this regex/);
    assert.match(task, /avoid nested quantifiers/);
  } finally {
    if (prev === undefined) {
      delete process.env.TIRION_BIN;
    } else {
      process.env.TIRION_BIN = prev;
    }
    wt.cleanup();
    fs.rmSync(fakeDir, { recursive: true, force: true });
  }
});

test("fixWithTirion rejects when fake tirion touches a disallowed file", async () => {
  const wt = makeWorktree();
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fake-tirion-bad-"));
  const prev = process.env.TIRION_BIN;
  try {
    const fake = writeFakeTirion(
      fakeDir,
      "fake-tirion-bad.js",
      [
        "const fs = require('fs');",
        "const path = require('path');",
        "const args = process.argv.slice(2);",
        "const cdIdx = args.indexOf('--cd');",
        "const cwd = cdIdx >= 0 ? args[cdIdx + 1] : process.cwd();",
        "fs.writeFileSync(path.join(cwd, 'src', 'other.ts'), 'export const x = 1;\\n', 'utf-8');",
        "console.log(JSON.stringify({ final_text: 'oops', outcome: 'ok', session_id: 'sess_bad_1' }));",
        "process.exit(0);",
      ].join("\n") + "\n",
    );
    process.env.TIRION_BIN = fake;

    const result = await fixWithTirion({
      caseRecord: makeCase(),
      worktree: wt.dir,
      attackPreview: "aaa!",
      attackLength: 10,
      growth: [],
      memoryHints: [],
    });

    assert.equal(result.ok, false);
    assert.equal(result.exitCode, 0);
    assert.match(String(result.error), /disallowed/i);
  } finally {
    if (prev === undefined) {
      delete process.env.TIRION_BIN;
    } else {
      process.env.TIRION_BIN = prev;
    }
    wt.cleanup();
    fs.rmSync(fakeDir, { recursive: true, force: true });
  }
});

test("fixWithTirion retries once when first attempt fails with retryable exit code", async () => {
  const wt = makeWorktree();
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fake-tirion-retry-"));
  const prev = process.env.TIRION_BIN;
  try {
    const counterPath = path.join(fakeDir, "count.txt");
    fs.writeFileSync(counterPath, "0", "utf-8");
    const fake = writeFakeTirion(
      fakeDir,
      "fake-tirion-retry.js",
      [
        "const fs = require('fs');",
        "const path = require('path');",
        "const args = process.argv.slice(2);",
        "const cdIdx = args.indexOf('--cd');",
        "const cwd = cdIdx >= 0 ? args[cdIdx + 1] : process.cwd();",
        "const counter = process.argv[1].replace(/[^\\\\/]+$/, 'count.txt');",
        "const n = parseInt(fs.readFileSync(counter, 'utf-8'), 10) || 0;",
        "fs.writeFileSync(counter, String(n + 1), 'utf-8');",
        "if (n === 0) {",
        "  console.log(JSON.stringify({ final_text: 'needs retry', outcome: 'retry', session_id: 'sess_retry_1' }));",
        "  process.exit(75);",
        "}",
        "const target = path.join(cwd, 'src', 'target.ts');",
        "const content = fs.readFileSync(target, 'utf-8');",
        "fs.writeFileSync(target, content.replace('/(a+)+$/', '/(a+)$/'), 'utf-8');",
        "console.log(JSON.stringify({ final_text: 'fixed on retry', outcome: 'ok', session_id: 'sess_retry_2' }));",
        "process.exit(0);",
      ].join("\n") + "\n",
    );
    process.env.TIRION_BIN = fake;

    const result = await fixWithTirion({
      caseRecord: makeCase(),
      worktree: wt.dir,
      attackPreview: "aaa!",
      attackLength: 10,
      growth: [],
      memoryHints: [],
    });

    assert.equal(result.ok, true);
    assert.equal(result.attempts, 2);
    assert.equal(result.newSource, "(a+)$");
  } finally {
    if (prev === undefined) {
      delete process.env.TIRION_BIN;
    } else {
      process.env.TIRION_BIN = prev;
    }
    wt.cleanup();
    fs.rmSync(fakeDir, { recursive: true, force: true });
  }
});

test("fixWithTirion invokes tirion with allow-and-record permission mode and workspace access", async () => {
  const wt = makeWorktree();
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fake-tirion-args-"));
  const prev = process.env.TIRION_BIN;
  try {
    const argsPath = path.join(fakeDir, "args.json");
    const fake = writeFakeTirion(
      fakeDir,
      "fake-tirion-args.js",
      [
        "const fs = require('fs');",
        "const path = require('path');",
        "const args = process.argv.slice(2);",
        `fs.writeFileSync(${JSON.stringify(argsPath.replace(/\\/g, "/"))}, JSON.stringify(args), 'utf-8');`,
        "const cdIdx = args.indexOf('--cd');",
        "const cwd = cdIdx >= 0 ? args[cdIdx + 1] : process.cwd();",
        "const target = path.join(cwd, 'src', 'target.ts');",
        "const content = fs.readFileSync(target, 'utf-8');",
        "fs.writeFileSync(target, content.replace('/(a+)+$/', '/(a+)$/'), 'utf-8');",
        "console.log(JSON.stringify({ final_text: 'fixed', outcome: 'ok', session_id: 'sess_args_1' }));",
        "process.exit(0);",
      ].join("\n") + "\n",
    );
    process.env.TIRION_BIN = fake;

    const result = await fixWithTirion({
      caseRecord: makeCase(),
      worktree: wt.dir,
      attackPreview: "aaa!",
      attackLength: 10,
      growth: [],
      memoryHints: [],
    });

    assert.equal(result.ok, true);
    const seen = JSON.parse(fs.readFileSync(argsPath, "utf-8")) as string[];
    const modeIdx = seen.indexOf("--prompt-permission-mode");
    assert.notEqual(modeIdx, -1);
    assert.equal(seen[modeIdx + 1], "allow-and-record");
    const accessIdx = seen.indexOf("--access");
    assert.notEqual(accessIdx, -1);
    assert.equal(seen[accessIdx + 1], "workspace");
  } finally {
    if (prev === undefined) {
      delete process.env.TIRION_BIN;
    } else {
      process.env.TIRION_BIN = prev;
    }
    wt.cleanup();
    fs.rmSync(fakeDir, { recursive: true, force: true });
  }
});

test("fixWithTirion after two failed attempts reports real Tirion reason and attempt count", async () => {
  const wt = makeWorktree();
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fake-tirion-fail2-"));
  const prev = process.env.TIRION_BIN;
  try {
    const fake = writeFakeTirion(
      fakeDir,
      "fake-tirion-fail2.js",
      [
        "console.log(JSON.stringify({ final_text: 'denied', outcome: 'cancelled', session_id: 'sess_fail' }));",
        "console.error('permission request denied by mode');",
        "process.exit(1);",
      ].join("\n") + "\n",
    );
    process.env.TIRION_BIN = fake;

    const result = await fixWithTirion({
      caseRecord: makeCase(),
      worktree: wt.dir,
      attackPreview: "aaa!",
      attackLength: 10,
      growth: [],
      memoryHints: [],
    });

    assert.equal(result.ok, false);
    assert.equal(result.attempts, 2);
    assert.equal(result.outcome, "cancelled");
    assert.match(String(result.error ?? ""), /permission|denied|cancel/i);

    const stable = JSON.parse(
      fs.readFileSync(path.join(wt.dir, ".backtrack", "cases", "abc123def456", "tirion-result.json"), "utf-8"),
    ) as { attempts: number; attemptRecords: Array<{ attempt: number; outcome: string; stdout: string; stderr: string; exitCode: number }> };
    assert.equal(stable.attempts, 2);
    assert.equal(stable.attemptRecords.length, 2);
    assert.equal(stable.attemptRecords[0].attempt, 1);
    assert.equal(stable.attemptRecords[1].attempt, 2);
    assert.match(stable.attemptRecords[0].stderr, /permission request denied/);
  } finally {
    if (prev === undefined) {
      delete process.env.TIRION_BIN;
    } else {
      process.env.TIRION_BIN = prev;
    }
    wt.cleanup();
    fs.rmSync(fakeDir, { recursive: true, force: true });
  }
});

test("fixWithTirion reports model and switches rotation on timeout-text failures", async () => {
const wt = makeWorktree();
const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fake-tirion-timeout-"));
const prev = process.env.TIRION_BIN;
try {
  const fake = writeFakeTirion(
    fakeDir,
    "fake-tirion-timeout.js",
    [
      "console.log(JSON.stringify({ final_text: 'timed out', outcome: 'failed', session_id: 'sess_timeout' }));",
      "console.error('warning: --timeout elapsed; cancelling the run ... cancelled after 15m 01s');",
      "process.exit(1);",
    ].join("\n") + "\n",
  );
  process.env.TIRION_BIN = fake;

  const rotation = new ModelRotation([
    { profile: "p1", model: "m1" },
    { profile: "p2", model: "m2" },
  ]);
  const switches: Array<{ from: string; to: string; reason: "quota" | "timeouts" }> = [];

  const result = await fixWithTirion({
    caseRecord: makeCase(),
    worktree: wt.dir,
    attackPreview: "aaa!",
    attackLength: 10,
    growth: [],
    memoryHints: [],
    rotation,
    onModelSwitch: (info) => {
      switches.push({
        from: `${info.from.profile}/${info.from.model}`,
        to: `${info.to.profile}/${info.to.model}`,
        reason: info.reason,
      });
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.attempts, 2);
  assert.equal(result.model, "p1/m1");
  assert.equal(rotation.current().model, "m2");
  assert.deepEqual(switches, [{ from: "p1/m1", to: "p2/m2", reason: "timeouts" }]);

  const stable = JSON.parse(
    fs.readFileSync(path.join(wt.dir, ".backtrack", "cases", "abc123def456", "tirion-result.json"), "utf-8"),
  ) as { attemptRecords: Array<{ attempt: number; error: string | null; stderr: string }> };
  assert.equal(stable.attemptRecords.length, 2);
  assert.match(stable.attemptRecords[0].stderr, /--timeout elapsed/);
} finally {
  if (prev === undefined) {
    delete process.env.TIRION_BIN;
  } else {
    process.env.TIRION_BIN = prev;
  }
  wt.cleanup();
  fs.rmSync(fakeDir, { recursive: true, force: true });
}
});

test("buildTaskMarkdown includes Tools section with required guidance", () => {
  const md = buildTaskMarkdown({
    caseRecord: makeCase(),
    worktree: "/tmp/wt",
    attackPreview: "aaaaaaaaaaaaaaaaaaaa!",
    attackLength: 50000,
    growth: [{ len: 1000, ms: 5 }],
    memoryHints: [],
    caseDir: "/tmp/case",
  });
  assert.match(md, /## Tools/);
  assert.match(md, /Never run the original regex on the attack string or on any input longer than 30 characters/);
  assert.match(md, /Do not time anything/);
  assert.match(md, /Make the edit first/);
  assert.match(md, /Aim to finish in under 5 minutes/);
  assert.doesNotMatch(md, /time the old and new regex on the attack string/);
  assert.match(md, /must not run `npm install`/);
  assert.match(md, /must not use the network/);
  assert.match(md, /must not commit/);
  assert.match(md, /one-line summary/);
});

test("fixWithTirion salvages a timeout after editing the flagged regex (no second attempt)", async () => {
  const wt = makeWorktree();
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fake-tirion-timeout-edit-"));
  const prev = process.env.TIRION_BIN;
  try {
    const counterPath = path.join(fakeDir, "count.txt");
    fs.writeFileSync(counterPath, "0", "utf-8");
    const fake = writeFakeTirion(
      fakeDir,
      "fake-tirion-timeout-edit.js",
      [
        "const fs = require('fs');",
        "const path = require('path');",
        "const args = process.argv.slice(2);",
        "const cdIdx = args.indexOf('--cd');",
        "const cwd = cdIdx >= 0 ? args[cdIdx + 1] : process.cwd();",
        "const counter = process.argv[1].replace(/[^\\\\/]+$/, 'count.txt');",
        "const n = parseInt(fs.readFileSync(counter, 'utf-8'), 10) || 0;",
        "fs.writeFileSync(counter, String(n + 1), 'utf-8');",
        "const target = path.join(cwd, 'src', 'target.ts');",
        "const content = fs.readFileSync(target, 'utf-8');",
        "fs.writeFileSync(target, content.replace('/(a+)+$/', '/(a+)$/'), 'utf-8');",
        "console.log(JSON.stringify({ final_text: 'edited but timed out', outcome: 'timeout', session_id: 'sess_timeout_edit' }));",
        "console.error('warning: --timeout elapsed; cancelling the run ... cancelled after 15m 01s');",
        "process.exit(1);",
      ].join("\n") + "\n",
    );
    process.env.TIRION_BIN = fake;

    const result = await fixWithTirion({
      caseRecord: makeCase(),
      worktree: wt.dir,
      attackPreview: "aaa!",
      attackLength: 10,
      growth: [],
      memoryHints: [],
    });

    assert.equal(result.ok, true);
    assert.equal(result.outcome, "timeout-with-edit");
    assert.equal(result.newSource, "(a+)$");
    assert.equal(result.newFlags, "");
    assert.equal(result.attempts, 1);
    assert.deepEqual(result.changedFiles, ["src/target.ts"]);
    assert.equal(result.error, undefined);

    // No second attempt was made.
    assert.equal(fs.readFileSync(counterPath, "utf-8"), "1");

    // The edit is preserved in the worktree (not reset).
    const current = fs.readFileSync(path.join(wt.dir, "src", "target.ts"), "utf-8");
    assert.match(current, /\/\(a\+\)\$\//);
  } finally {
    if (prev === undefined) {
      delete process.env.TIRION_BIN;
    } else {
      process.env.TIRION_BIN = prev;
    }
    wt.cleanup();
    fs.rmSync(fakeDir, { recursive: true, force: true });
  }
});

test("fixWithTirion resets and retries on timeout with no change (today's behaviour)", async () => {
  const wt = makeWorktree();
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fake-tirion-timeout-nochange-"));
  const prev = process.env.TIRION_BIN;
  try {
    const counterPath = path.join(fakeDir, "count.txt");
    fs.writeFileSync(counterPath, "0", "utf-8");
    const fake = writeFakeTirion(
      fakeDir,
      "fake-tirion-timeout-nochange.js",
      [
        "const fs = require('fs');",
        "const path = require('path');",
        "const args = process.argv.slice(2);",
        "const cdIdx = args.indexOf('--cd');",
        "const cwd = cdIdx >= 0 ? args[cdIdx + 1] : process.cwd();",
        "const counter = process.argv[1].replace(/[^\\\\/]+$/, 'count.txt');",
        "const n = parseInt(fs.readFileSync(counter, 'utf-8'), 10) || 0;",
        "fs.writeFileSync(counter, String(n + 1), 'utf-8');",
        "if (n === 0) {",
        "  console.log(JSON.stringify({ final_text: 'timed out', outcome: 'timeout', session_id: 'sess_timeout_nc_1' }));",
        "  console.error('warning: --timeout elapsed; cancelling the run ... cancelled after 15m 01s');",
        "  process.exit(1);",
        "}",
        "const target = path.join(cwd, 'src', 'target.ts');",
        "const content = fs.readFileSync(target, 'utf-8');",
        "fs.writeFileSync(target, content.replace('/(a+)+$/', '/(a+)$/'), 'utf-8');",
        "console.log(JSON.stringify({ final_text: 'fixed on retry', outcome: 'ok', session_id: 'sess_timeout_nc_2' }));",
        "process.exit(0);",
      ].join("\n") + "\n",
    );
    process.env.TIRION_BIN = fake;

    const result = await fixWithTirion({
      caseRecord: makeCase(),
      worktree: wt.dir,
      attackPreview: "aaa!",
      attackLength: 10,
      growth: [],
      memoryHints: [],
    });

    assert.equal(result.ok, true);
    assert.equal(result.attempts, 2);
    assert.equal(result.newSource, "(a+)$");
    assert.equal(result.outcome, "ok");
  } finally {
    if (prev === undefined) {
      delete process.env.TIRION_BIN;
    } else {
      process.env.TIRION_BIN = prev;
    }
    wt.cleanup();
    fs.rmSync(fakeDir, { recursive: true, force: true });
  }
});

test("fixWithTirion does not salvage timeout edit when another file was also changed", async () => {
  const wt = makeWorktree();
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-fake-tirion-timeout-other-"));
  const prev = process.env.TIRION_BIN;
  try {
    const counterPath = path.join(fakeDir, "count.txt");
    fs.writeFileSync(counterPath, "0", "utf-8");
    const fake = writeFakeTirion(
      fakeDir,
      "fake-tirion-timeout-other.js",
      [
        "const fs = require('fs');",
        "const path = require('path');",
        "const args = process.argv.slice(2);",
        "const cdIdx = args.indexOf('--cd');",
        "const cwd = cdIdx >= 0 ? args[cdIdx + 1] : process.cwd();",
        "const counter = process.argv[1].replace(/[^\\\\/]+$/, 'count.txt');",
        "const n = parseInt(fs.readFileSync(counter, 'utf-8'), 10) || 0;",
        "fs.writeFileSync(counter, String(n + 1), 'utf-8');",
        "if (n === 0) {",
        "  const target = path.join(cwd, 'src', 'target.ts');",
        "  const content = fs.readFileSync(target, 'utf-8');",
        "  fs.writeFileSync(target, content.replace('/(a+)+$/', '/(a+)$/'), 'utf-8');",
        "  fs.writeFileSync(path.join(cwd, 'src', 'other.ts'), 'export const x = 1;\\n', 'utf-8');",
        "  console.log(JSON.stringify({ final_text: 'edited but also touched other', outcome: 'timeout', session_id: 'sess_timeout_other_1' }));",
        "  console.error('--timeout elapsed');",
        "  process.exit(1);",
        "}",
        "// second attempt: no changes, fail cleanly",
        "console.log(JSON.stringify({ final_text: 'gave up', outcome: 'failed', session_id: 'sess_timeout_other_2' }));",
        "process.exit(1);",
      ].join("\n") + "\n",
    );
    process.env.TIRION_BIN = fake;

    const result = await fixWithTirion({
      caseRecord: makeCase(),
      worktree: wt.dir,
      attackPreview: "aaa!",
      attackLength: 10,
      growth: [],
      memoryHints: [],
    });

    // Not accepted as salvage. Disallowed-file changes are not retryable (today's behaviour),
    // so the result fails without a second attempt and without accepting the edit.
    assert.equal(result.ok, false);
    assert.equal(result.attempts, 1);
    assert.notEqual(result.outcome, "timeout-with-edit");
    assert.match(String(result.error), /disallowed/i);

    // The edit was not accepted as a candidate fix (outcome is not timeout-with-edit).
    // Because the change touched a disallowed file, the fixer follows the existing
    // disallowed-file safety path (no reset/retry).
  } finally {
    if (prev === undefined) {
      delete process.env.TIRION_BIN;
    } else {
      process.env.TIRION_BIN = prev;
    }
    wt.cleanup();
    fs.rmSync(fakeDir, { recursive: true, force: true });
  }
});
