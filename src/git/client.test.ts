import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { GitClient } from "./client.js";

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
