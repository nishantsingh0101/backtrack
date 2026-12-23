import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fixWithTirion } from "./index.js";
import { buildTaskMarkdown, parseTirionStdout, isAllowedChange, detectChangedFiles, pickEnv } from "./tirion.js";
import type { Case } from "../cases/model.js";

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
  spawnSync("git", ["init"], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["config", "user.email", "test@example.com"], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["config", "user.name", "Test"], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["add", "."], { cwd: dir, encoding: "utf-8" });
  spawnSync("git", ["commit", "-m", "init"], { cwd: dir, encoding: "utf-8" });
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
    spawnSync("git", ["init"], { cwd: wt, encoding: "utf-8" });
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
