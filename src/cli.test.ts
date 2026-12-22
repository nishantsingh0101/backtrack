import assert from "node:assert/strict";
import test from "node:test";

import { getCommandOutcome } from "./cli.js";

test("getCommandOutcome returns usage for missing command", () => {
  const outcome = getCommandOutcome([]);
  assert.equal(outcome.kind, "usage");
  assert.equal(outcome.exitCode, 1);
});

test("getCommandOutcome returns help for --help", () => {
  const outcome = getCommandOutcome(["node", "backtrack", "--help"]);
  assert.equal(outcome.kind, "usage");
  assert.equal(outcome.exitCode, 0);
});

test("getCommandOutcome returns not-yet for run", () => {
  const outcome = getCommandOutcome(["node", "backtrack", "run"]);
  assert.deepEqual(outcome, {
    kind: "not-yet",
    command: "run",
    exitCode: 0,
  });
});

test("getCommandOutcome returns doctor for doctor command", () => {
  const outcome = getCommandOutcome(["node", "backtrack", "doctor"]);
  assert.deepEqual(outcome, { kind: "doctor", exitCode: 0 });
});

test("getCommandOutcome returns unknown for bad command", () => {
  const outcome = getCommandOutcome(["node", "backtrack", "nope"]);
  assert.equal(outcome.kind, "unknown");
  assert.equal(outcome.exitCode, 1);
});
