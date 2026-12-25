import assert from "node:assert/strict";
import test from "node:test";

import { getCommandOutcome, usage } from "./cli.js";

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

test("getCommandOutcome returns run for run command", () => {
  const outcome = getCommandOutcome(["node", "backtrack", "run"]);
  assert.deepEqual(outcome, { kind: "run", exitCode: 0 });
});

test("getCommandOutcome returns night for night command", () => {
  const outcome = getCommandOutcome(["node", "backtrack", "night"]);
  assert.deepEqual(outcome, { kind: "night", exitCode: 0 });
});

test("getCommandOutcome returns status for status command", () => {
  const outcome = getCommandOutcome(["node", "backtrack", "status"]);
  assert.deepEqual(outcome, { kind: "status", exitCode: 0 });
});

test("getCommandOutcome returns doctor for doctor command", () => {
  const outcome = getCommandOutcome(["node", "backtrack", "doctor"]);
  assert.deepEqual(outcome, { kind: "doctor", exitCode: 0 });
});

test("getCommandOutcome returns drill for drill command", () => {
  const outcome = getCommandOutcome(["node", "backtrack", "drill"]);
  assert.deepEqual(outcome, { kind: "drill", exitCode: 0 });
});

test("getCommandOutcome returns unknown for bad command", () => {
  const outcome = getCommandOutcome(["node", "backtrack", "nope"]);
  assert.equal(outcome.kind, "unknown");
  assert.equal(outcome.exitCode, 1);
});

test("usage includes night and status commands", () => {
  const text = usage();
  assert.match(text, /\bnight --until HH:MM/);
  assert.match(text, /\bstatus \[--night YYYY-MM-DD\]/);
});
