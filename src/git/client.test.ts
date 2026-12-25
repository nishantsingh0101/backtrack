import test from "node:test";
import assert from "node:assert";
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { GitClient, HookBlockedError } from "./client.js";

test("GitClient openPr is idempotent when PR already exists", () => {
  const calls: Array<{ cmd: string; args: string[] }> = [];
  const fakeExec = (cmd: string, args: string[]) => {
    calls.push({ cmd, args });
    if (args[0] === "pr" && args[1] === "list") {
      return {
        status: 0,
        stdout: JSON.stringify([
          { number: 123, url: "https://github.com/org/repo/pull/123", headRefName: "backtrack/test-case", title: "Fix regex" },
        ]),
        stderr: "",
      };
    }
    return { status: 0, stdout: "", stderr: "" };
  };

  const client = new GitClient({ execFn: fakeExec as any });
  const pr = client.openPr("backtrack/test-case", "Fix regex", "Details");

  assert.strictEqual(pr.number, 123);
  assert.strictEqual(pr.url, "https://github.com/org/repo/pull/123");
  // Should have checked `gh pr list`, but not `gh pr create`
  const createCalls = calls.filter((c) => c.args[1] === "create");
  assert.strictEqual(createCalls.length, 0);
});

test("GitClient comment is idempotent by marker", () => {
  const calls: Array<{ cmd: string; args: string[] }> = [];
  const fakeExec = (cmd: string, args: string[]) => {
    calls.push({ cmd, args });
    if (args[0] === "pr" && args[1] === "view") {
      return {
        status: 0,
        stdout: JSON.stringify({
          comments: [
            { body: "Previous evidence <!-- backtrack:case-123 -->" },
          ],
        }),
        stderr: "",
      };
    }
    return { status: 0, stdout: "", stderr: "" };
  };

  const client = new GitClient({ execFn: fakeExec as any });
  client.comment(456, "Evidence body", "case-123");

  // Should have viewed comments, but not added a new comment
  const commentCalls = calls.filter((c) => c.args[1] === "comment");
  assert.strictEqual(commentCalls.length, 0);
});

test("GitClient comment adds comment when marker does not exist", () => {
  const calls: Array<{ cmd: string; args: string[] }> = [];
  let commentBody = "";
  const fakeExec = (cmd: string, args: string[]) => {
    calls.push({ cmd, args });
    if (args.includes("view")) {
      return {
        status: 0,
        stdout: JSON.stringify({
          comments: [
            { body: "Other comment" },
          ],
        }),
        stderr: "",
      };
    }
    if (args.includes("comment")) {
      const bodyFileIdx = args.indexOf("--body-file");
      if (bodyFileIdx !== -1) {
        commentBody = readFileSync(args[bodyFileIdx + 1], "utf8");
      }
    }
    return { status: 0, stdout: "", stderr: "" };
  };

  const client = new GitClient({ execFn: fakeExec as any });
  client.comment(456, "Evidence body", "case-123");

  const commentCalls = calls.filter((c) => c.args.includes("comment"));
  assert.strictEqual(commentCalls.length, 1);
  assert.ok(commentCalls[0].args.includes("--body-file"));
  assert.ok(commentBody.includes("<!-- backtrack:case-123 -->"));
  assert.ok(commentBody.includes("Evidence body"));
});

test("GitClient commit throws HookBlockedError when a hook blocks commit", () => {
  const fakeExec = (cmd: string, args: string[]) => {
    if (cmd === "git" && args[0] === "add") {
      return { status: 0, stdout: "", stderr: "" };
    }
    if (cmd === "git" && args[0] === "commit") {
      return {
        status: 1,
        stdout: "",
        stderr: "husky - pre-commit hook exited with code 1\n'.' is not recognized as an internal or external command",
      };
    }
    if (cmd === "git" && args[0] === "rev-parse" && args[1] === "--git-path") {
      return { status: 0, stdout: ".git/hooks", stderr: "" };
    }
    if (cmd === "git" && args[0] === "config" && args[1] === "--get" && args[2] === "core.hooksPath") {
      return { status: 1, stdout: "", stderr: "" };
    }
    return { status: 0, stdout: "", stderr: "" };
  };

  const client = new GitClient({ execFn: fakeExec as any, cwd: process.cwd() });
  assert.throws(
    () => client.commit(["src/a.ts"], "fix"),
    (err: unknown) => {
      assert.ok(err instanceof HookBlockedError);
      assert.strictEqual(err.hookName, "pre-commit");
      assert.match(err.outputTail, /not recognized as an internal or external command/);
      assert.match(err.message, /blocked by pre-commit hook/);
      return true;
    },
  );
});

test("GitClient commit throws plain Error when commit fails without hook evidence", () => {
  const fakeExec = (cmd: string, args: string[]) => {
    if (cmd === "git" && args[0] === "add") {
      return { status: 0, stdout: "", stderr: "" };
    }
    if (cmd === "git" && args[0] === "commit") {
      return { status: 1, stdout: "", stderr: "fatal: unable to write tree" };
    }
    if (cmd === "git" && args[0] === "rev-parse" && args[1] === "--git-path") {
      // hooks dir exists in real repo, but we simulate "no hook files" by pointing to a nonexistent path
      return { status: 0, stdout: "D:/definitely-no-hooks-here-12345/hooks", stderr: "" };
    }
    if (cmd === "git" && args[0] === "config" && args[1] === "--get" && args[2] === "core.hooksPath") {
      return { status: 1, stdout: "", stderr: "" };
    }
    return { status: 0, stdout: "", stderr: "" };
  };

  const client = new GitClient({ execFn: fakeExec as any, cwd: process.cwd() });
  assert.throws(
    () => client.commit(["src/a.ts"], "fix"),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.strictEqual(err.name, "Error");
      assert.ok(!(err instanceof HookBlockedError));
      assert.match(err.message, /git commit failed/);
      return true;
    },
  );
});

test("GitClient commit throws HookBlockedError when a real pre-commit hook exits 1", () => {
  const dir = mkdtempSync(join(tmpdir(), "backtrack-hook-"));
  const git = (args: string[]) => {
    const res = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
    assert.strictEqual(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr || res.stdout}`);
    return res;
  };
  try {
    git(["init"]);
    git(["config", "user.email", "test@example.com"]);
    git(["config", "user.name", "Test User"]);
    writeFileSync(join(dir, "a.txt"), "hello\n", "utf8");
    git(["add", "a.txt"]);
    git(["commit", "-m", "init"]);

    const hookPath = join(dir, ".git", "hooks", "pre-commit");
    writeFileSync(hookPath, "#!/bin/sh\nprintf '%s\\n' \"pre-commit failed on purpose\" 1>&2\nexit 1\n", "utf8");
    try {
      chmodSync(hookPath, 0o755);
    } catch {
      // Windows may ignore POSIX mode bits; git will still execute via sh if configured.
    }

    writeFileSync(join(dir, "a.txt"), "hello again\n", "utf8");
    const client = new GitClient({ cwd: dir });
    assert.throws(
      () => client.commit(["a.txt"], "change"),
      (err: unknown) => {
        assert.ok(err instanceof HookBlockedError);
        assert.strictEqual(err.hookName, "pre-commit");
        assert.match(err.message, /blocked by pre-commit hook/);
        return true;
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
