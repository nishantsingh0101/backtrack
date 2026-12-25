import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  checkNodeVersion,
  checkSonarToken,
  checkTirionBinary,
  formatDoctorTable,
  loadDotEnvIfPresent,
  type DoctorCheck,
} from "./doctor.js";

// Platform-neutral absolute path for testing
const fakeBin = path.join(os.tmpdir(), "tools", process.platform === "win32" ? "tirion.exe" : "tirion");

test("checkNodeVersion accepts Node 22.18.0", () => {
  const result = checkNodeVersion("v22.18.0");
  assert.equal(result.status, "ok");
  assert.equal(result.name, "node");
  assert.match(result.detail, /22\.18\.0/);
});

test("checkNodeVersion rejects older Node versions", () => {
  const result = checkNodeVersion("v20.11.0");
  assert.equal(result.status, "fail");
  assert.match(result.detail, />= 22\.18/);
});

test("checkSonarToken warns when missing", () => {
  const result = checkSonarToken({});
  assert.equal(result.status, "warn");
  assert.match(result.detail, /not set/);
});

test("checkSonarToken reports masked token when present", () => {
  const result = checkSonarToken({ SONAR_TOKEN: "abcdefghijklmnop" });
  assert.equal(result.status, "ok");
  assert.match(result.detail, /set \(abcd\.\.\.mnop\)/);
});

test("formatDoctorTable renders a stable table", () => {
  const checks: DoctorCheck[] = [
    { name: "node", status: "ok", detail: "v22.18.0 (>= 22.18)" },
    { name: "tirion", status: "fail", detail: "tirion not found on PATH" },
  ];

  const table = formatDoctorTable(checks);
  const lines = table.split("\n");

  assert.equal(lines.length, 4);
  assert.match(lines[0], /^Check\s+\|\s+Status\s+\|\s+Detail$/);
  assert.match(lines[1], /^-+\+-+\+-+$/);
  assert.match(lines[2], /node\s+\|\s+OK\s+\|\s+v22\.18\.0/);
  assert.match(lines[3], /tirion\s+\|\s+FAIL\s+\|\s+tirion not found on PATH/);
});

test("checkTirionBinary uses TIRION_BIN absolute path when it exists", () => {
  const result = checkTirionBinary(
    { TIRION_BIN: fakeBin },
    () => {
      throw new Error("runner should not be called for existing absolute TIRION_BIN");
    },
    (p) => p === fakeBin,
  );
  assert.deepEqual(result, {
    name: "tirion",
    status: "ok",
    detail: fakeBin,
  });
});

test("checkTirionBinary fails when absolute TIRION_BIN is missing", () => {
  const result = checkTirionBinary(
    { TIRION_BIN: fakeBin },
    () => {
      throw new Error("runner should not be called for absolute TIRION_BIN");
    },
    () => false,
  );
  assert.equal(result.status, "fail");
  assert.match(result.detail, /TIRION_BIN/);
  assert.match(result.detail, /not found/);
});

test("checkTirionBinary uses TIRION_BIN name before PATH fallback", () => {
  const calls: string[][] = [];
  const result = checkTirionBinary(
    { TIRION_BIN: "tirion-local" },
    (_command, args) => {
      calls.push(args);
      return { status: 0, stdout: "/usr/bin/tirion-local", stderr: "" };
    },
    () => false,
  );
  assert.equal(result.status, "ok");
  assert.deepEqual(calls, [["tirion-local"]]);
});

test("checkTirionBinary falls back to PATH when TIRION_BIN is unset", () => {
  const calls: string[][] = [];
  const result = checkTirionBinary(
    {},
    (_command, args) => {
      calls.push(args);
      return { status: 1, stdout: "", stderr: "not found" };
    },
    () => false,
  );
  assert.equal(result.status, "fail");
  assert.deepEqual(calls, [["tirion"]]);
});

test("loadDotEnvIfPresent loads .env when it exists", () => {
  const calls: string[] = [];
  const loaded = loadDotEnvIfPresent(
    ".env",
    (path) => path === ".env",
    (path) => {
      calls.push(path ?? "");
    },
  );
  assert.equal(loaded, true);
  assert.deepEqual(calls, [".env"]);
});

test("loadDotEnvIfPresent skips missing .env without error", () => {
  let called = false;
  const loaded = loadDotEnvIfPresent(
    ".env",
    () => false,
    () => {
      called = true;
    },
  );
  assert.equal(loaded, false);
  assert.equal(called, false);
});
