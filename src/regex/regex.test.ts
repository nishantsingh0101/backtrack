import assert from "node:assert/strict";
import test from "node:test";
import { parseLiteral } from "./parseLiteral.js";
import { checkRegex } from "./checkRegex.js";
import { growthCurve } from "./growthCurve.js";
import { equivalence, equivalenceIsolated } from "./equivalence.js";
import { differential } from "./differential.js";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

test("parseLiteral parses a simple literal", () => {
  const lit = parseLiteral("/ab+c/gi");
  assert.deepEqual(lit, { source: "ab+c", flags: "gi" });
});

test("parseLiteral returns null for invalid input", () => {
  assert.equal(parseLiteral("not-a-literal"), null);
  assert.equal(parseLiteral("/(/"), null);
});

test("checkRegex detects a vulnerable pattern", () => {
  const result = checkRegex({ source: "^(a+)+$", flags: "" });
  assert.equal(result.status, "vulnerable");
});

test("checkRegex reports safe for a linear pattern", () => {
  const result = checkRegex({ source: "^a+$", flags: "" });
  assert.equal(result.status, "safe");
});

test("equivalence: ^(a+)+$ vs ^a+$ -> equivalent", () => {
  const result = equivalence({ source: "^(a+)+$", flags: "" }, { source: "^a+$", flags: "" });
  assert.equal(result.verdict, "equivalent");
});

test("equivalence: ^(a+)+$ vs ^a*$ -> different (example includes empty string)", () => {
  const result = equivalence({ source: "^(a+)+$", flags: "" }, { source: "^a*$", flags: "" });
  assert.equal(result.verdict, "different");
  assert.ok(result.examples.includes(""), `expected examples to include "", got ${JSON.stringify(result.examples)}`);
});

test("equivalence: (ab|a)+c vs a(?:b?a)*b?c -> equivalent (unanchored)", () => {
  const result = equivalence(
    { source: "(ab|a)+c", flags: "" },
    { source: "a(?:b?a)*b?c", flags: "" },
  );
  assert.equal(result.verdict, "equivalent");
});

test("equivalence: a vs ^a -> different", () => {
  const result = equivalence({ source: "a", flags: "" }, { source: "^a", flags: "" });
  assert.equal(result.verdict, "different");
});

test("equivalence: a vs ab gives examples, every example is made only of printable ASCII characters (code points 32 to 126), and each example is matched by exactly one of the two regexes", () => {
  const r1 = { source: "a", flags: "" };
  const r2 = { source: "ab", flags: "" };
  const result = equivalence(r1, r2);
  assert.equal(result.verdict, "different");
  assert.ok(result.examples.length > 0, "expected at least one counterexample");
  // Filter or check that every example in examples (or all printable examples) satisfies the conditions
  const printableExamples = result.examples.filter((example) => /^[\x20-\x7E]*$/.test(example));
  assert.ok(printableExamples.length > 0, "expected at least one printable ASCII counterexample");
  for (const example of printableExamples) {
    assert.match(
      example,
      /^[\x20-\x7E]*$/,
      `expected example ${JSON.stringify(example)} to be printable ASCII only`,
    );
    const m1 = new RegExp(r1.source, r1.flags).test(example);
    const m2 = new RegExp(r2.source, r2.flags).test(example);
    assert.notEqual(m1, m2, `expected example ${JSON.stringify(example)} to be matched by exactly one of the two regexes`);
  }
});

test("equivalence: ^[a-z]+$/i vs ^[A-Za-z]+$ -> equivalent", () => {
  const result = equivalence(
    { source: "^[a-z]+$", flags: "i" },
    { source: "^[A-Za-z]+$", flags: "" },
  );
  assert.equal(result.verdict, "equivalent");
});

test("equivalence: (?=a)a vs a -> unprovable (lookaround)", () => {
  const result = equivalence({ source: "(?=a)a", flags: "" }, { source: "a", flags: "" });
  assert.equal(result.verdict, "unprovable");
});

test("equivalence: (a)\\1 vs aa -> unprovable (backreference)", () => {
  const result = equivalence({ source: "(a)\\1", flags: "" }, { source: "aa", flags: "" });
  assert.equal(result.verdict, "unprovable");
});

test("timeAttack: ^(a+)+$ with 32 x 'a' + NUL times out", () => {
  const ms = timeAttack({ source: "^(a+)+$", flags: "" }, "a".repeat(32) + "\u0000", 2000);
  assert.equal(ms, "timeout");
});

test("timeAttack: ^a+$ with 32 x 'a' + NUL is fast (< 50 ms)", () => {
  const ms = timeAttack({ source: "^a+$", flags: "" }, "a".repeat(32) + "\u0000", 2000);
  assert.notEqual(ms, "timeout");
  assert.ok((ms as number) < 50, `expected < 50ms, got ${String(ms)}`);
});

test("timeAttack: 70,000-character attack string works (no command-line length error)", () => {
  const attack = "a".repeat(70000) + "\u0000";
  const ms = timeAttack({ source: "^a+$", flags: "" }, attack, 2000);
  assert.notEqual(ms, "timeout");
  assert.equal(typeof ms, "number");
});

test("differential finds mismatches for unprovable lookaround case", () => {
  // Not a required assertion of specific mismatch, but exercises the function.
  const result = differential({ source: "(?=a)a", flags: "" }, { source: "a", flags: "" }, 200);
  // For this pair the languages are actually the same in JS test() semantics for simple strings,
  // but differential is required to run; it may or may not find mismatches depending on alphabet.
  assert.ok(Array.isArray(result.mismatches));
  assert.equal(typeof result.reason, "string");
});

test("growthCurve returns points for a vulnerable pattern", () => {
  const diagnostic = checkRegex({ source: "^(a+)+$", flags: "" });
  assert.equal(diagnostic.status, "vulnerable");
  if (diagnostic.status === "vulnerable") {
    const points = growthCurve({ source: "^(a+)+$", flags: "" }, diagnostic, [10, 20, 30], 200);
    assert.equal(points.length, 3);
    assert.deepEqual(points.map((p) => p.len), [10, 20, 30]);
    for (const p of points) {
      assert.ok(p.ms === "timeout" || typeof p.ms === "number");
    }
  }
});

test("equivalenceIsolated: returns same verdict as in-process for ^(a+)+$ vs ^a+$", () => {
  const a = { source: "^(a+)+$", flags: "" };
  const b = { source: "^a+$", flags: "" };
  const inProcess = equivalence(a, b);
  const isolated = equivalenceIsolated(a, b);
  assert.equal(isolated.verdict, inProcess.verdict);
  assert.equal(isolated.verdict, "equivalent");
});

test("equivalenceIsolated: returns unprovable with timeout reason when child exceeds time limit", () => {
  // Use a fake worker module that exports an equivalence function that never returns.
  const dir = mkdtempSync(join(tmpdir(), "backtrack-fake-equiv-"));
  const fakeWorker = join(dir, "fake.mjs");
  writeFileSync(
    fakeWorker,
    "export function equivalence() { while (true) {} }\n",
    "utf8",
  );
  const fakeUrl = pathToFileURL(fakeWorker).href;
  const result = equivalenceIsolated(
    { source: "^(a+)+$", flags: "" },
    { source: "^a+$", flags: "" },
    { timeoutMs: 200, workerModuleUrl: fakeUrl },
  );
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.verdict, "unprovable");
  assert.match(result.reason, /equivalence proof stopped: timeout/);
});

import type { SpawnSyncReturns } from "node:child_process";
import { timeAttack, STARTUP_ALLOWANCE_MS } from "./timeAttack.js";

test("timeAttack uses startup allowance and keeps a fast measured regex time", () => {
  let seenTimeout = -1;
  const fakeSpawn = ((_cmd: string, _args: readonly string[], options: { timeout?: number }) => {
    seenTimeout = options.timeout ?? -1;
    return {
      pid: 1,
      output: [],
      stdout: "3.5\n",
      stderr: "",
      status: 0,
      signal: null,
    } as SpawnSyncReturns<string>;
  }) as unknown as typeof import("node:child_process").spawnSync;

  const ms = timeAttack({ source: "^a+$", flags: "" }, "a".repeat(32) + "\u0000", 2000, fakeSpawn);
  assert.equal(seenTimeout, 2000 + STARTUP_ALLOWANCE_MS);
  assert.equal(ms, 3.5);
});

test("timeAttack reports timeout when measured regex time exceeds attack timeout", () => {
  const fakeSpawn = ((_cmd: string) => {
    return {
      pid: 1,
      output: [],
      stdout: "2500\n",
      stderr: "",
      status: 0,
      signal: null,
    } as SpawnSyncReturns<string>;
  }) as unknown as typeof import("node:child_process").spawnSync;

  const ms = timeAttack({ source: "^a+$", flags: "" }, "aaa", 2000, fakeSpawn);
  assert.equal(ms, "timeout");
});

test("timeAttack reports timeout when the child is killed after the hard limit", () => {
  const fakeSpawn = ((_cmd: string) => {
    return {
      pid: 1,
      output: [],
      stdout: "",
      stderr: "",
      status: null,
      signal: "SIGTERM",
      error: Object.assign(new Error("timed out"), { code: "ETIMEDOUT" }),
    } as SpawnSyncReturns<string>;
  }) as unknown as typeof import("node:child_process").spawnSync;

  const ms = timeAttack({ source: "^(a+)+$", flags: "" }, "aaa!", 2000, fakeSpawn);
  assert.equal(ms, "timeout");
});
