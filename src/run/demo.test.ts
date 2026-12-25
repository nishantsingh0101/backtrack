import { test } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { setupDemoWorkspace } from "./demo.js";

function mkTmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function repoRoot(): string {
  return path.resolve(import.meta.dirname, "..", "..");
}

function runCli(args: string[], cwd: string, env: NodeJS.ProcessEnv = {}): { status: number | null; stdout: string; stderr: string } {
  const root = repoRoot();
  const cliPath = path.resolve(root, "src", "cli.ts");
  const tsxImport = pathToFileURL(path.resolve(root, "node_modules", "tsx", "dist", "esm", "index.mjs")).href;
  const r = spawnSync(process.execPath, ["--import", tsxImport, cliPath, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
    timeout: 120_000,
  });
  return { status: r.status, stdout: String(r.stdout ?? ""), stderr: String(r.stderr ?? "") };
}

test("demo setup creates origin.git, target commit, and a config whose localPath exists; fetch origin succeeds", () => {
  const setup = setupDemoWorkspace("backtrack-demo-setup-");
  try {
    assert.ok(fs.existsSync(setup.originRepo), "origin.git should exist");
    assert.ok(fs.existsSync(setup.targetDir), "target dir should exist");
    assert.ok(fs.existsSync(path.join(setup.targetDir, "src", "target.ts")), "target.ts should exist");
    assert.ok(fs.existsSync(setup.configPath), "config should exist");

    const config = JSON.parse(fs.readFileSync(setup.configPath, "utf8"));
    assert.strictEqual(config.targets.length, 1);
    assert.strictEqual(config.targets[0].localPath, path.resolve(setup.targetDir));
    assert.ok(fs.existsSync(config.targets[0].localPath), "localPath should exist");

    // git fetch origin succeeds in the target clone
    const fetch = spawnSync("git", ["-C", setup.targetDir, "fetch", "origin"], { encoding: "utf8" });
    assert.strictEqual(fetch.status, 0, `git fetch origin should succeed: ${fetch.stderr ?? fetch.stdout}`);
  } finally {
    fs.rmSync(setup.tempDir, { recursive: true, force: true });
  }
});

test("backtrack demo runs end-to-end and prints DEMO PASSED + RESUMED (exit 0)", { timeout: 120_000 }, () => {
  const tmp = mkTmpDir("backtrack-demo-e2e-");
  try {
    const r = runCli(["demo"], tmp, { BACKTRACK_SIMULATE: "" });
    const out = `${r.stdout}\n${r.stderr}`;
    assert.strictEqual(r.status, 0, `demo should exit 0. output:\n${out}`);
    assert.match(r.stdout, /DEMO PASSED/);
    assert.match(r.stdout, /RESUMED/);
    assert.match(r.stdout, /night\.log/);
    assert.match(r.stdout, /events\.jsonl/);
    assert.match(r.stdout, /morning-report\.html/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("run --simulate with a config whose localPath is not a git repo exits non-zero and prints error to stderr", () => {
  const tmp = mkTmpDir("backtrack-badrepo-");
  try {
    // localPath exists but is NOT a git repo
    const notARepo = path.join(tmp, "not-a-repo");
    fs.mkdirSync(notARepo, { recursive: true });
    fs.writeFileSync(path.join(notARepo, "hello.txt"), "hi");

    const configPath = path.join(tmp, "backtrack.config.json");
    fs.writeFileSync(configPath, JSON.stringify({
      targets: [{ repo: "demo/target", branch: "main", sonarProjectKey: "demo", localPath: notARepo }],
      attackTimeoutMs: 2000,
      slowMs: 100,
      fixedMs: 10,
      fuzzCount: 20000,
    }));

    const r = runCli(["run", "--simulate", "--config", configPath], tmp, {});
    const out = `${r.stdout}\n${r.stderr}`;
    assert.notStrictEqual(r.status, 0, `run should exit non-zero. output:\n${out}`);
    // error should be visible on stderr (loud failure)
    assert.match(r.stderr, /not a git repository|git fetch origin failed|TARGET_READY|fatal|backtrack run:/i, `stderr should contain the error. stderr:\n${r.stderr}\nstdout:\n${r.stdout}`);
    // must not be silent success
    assert.doesNotMatch(r.stdout + r.stderr, /^$/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});