import test from "node:test";
import assert from "node:assert";
import { SonarClient } from "./client.js";

test("SonarClient requests issues with correct query params and handles pagination", async () => {
  let requestCount = 0;
  const mockFetch: typeof globalThis.fetch = async (urlStr) => {
    requestCount++;
    const url = new URL(urlStr as string);
    assert.strictEqual(url.pathname, "/api/issues/search");
    assert.strictEqual(url.searchParams.get("projectKeys"), "test-project");
    assert.strictEqual(url.searchParams.get("statuses"), "OPEN,CONFIRMED,REOPENED");

    const page = url.searchParams.get("p");
    if (page === "1" || !page || page === "undefined") {
      return new Response(
        JSON.stringify({
          issues: [
            { key: "ISSUE-1", rule: "javascript:S5852", severity: "CRITICAL", status: "OPEN", message: "Fix regex", component: "src/index.ts", line: 10 },
          ],
          paging: { total: 2, pageIndex: 1, pageSize: 1 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } else {
      return new Response(
        JSON.stringify({
          issues: [
            { key: "ISSUE-2", rule: "javascript:S8786", severity: "MAJOR", status: "OPEN", message: "Fix regex 2", component: "src/util.ts", line: 20 },
          ],
          paging: { total: 2, pageIndex: 2, pageSize: 1 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
  };

  const client = new SonarClient({ token: "test-token", fetchFn: mockFetch });
  const issues = await client.issues("test-project", ["javascript:S5852"]);

  assert.strictEqual(requestCount, 2);
  assert.strictEqual(issues.length, 2);
  assert.strictEqual(issues[0].key, "ISSUE-1");
  assert.strictEqual(issues[1].key, "ISSUE-2");
});

test("SonarClient retrieves quality gate status", async () => {
  const mockFetch: typeof globalThis.fetch = async (urlStr) => {
    const url = new URL(urlStr as string);
    assert.strictEqual(url.pathname, "/api/qualitygates/project_status");
    assert.strictEqual(url.searchParams.get("projectKey"), "test-project");
    assert.strictEqual(url.searchParams.get("pullRequest"), "42");

    return new Response(
      JSON.stringify({
        projectStatus: {
          status: "OK",
          conditions: [],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const client = new SonarClient({ token: "test-token", fetchFn: mockFetch });
  const status = await client.gate("test-project", { pullRequest: "42" });
  assert.strictEqual(status, "OK");
});
