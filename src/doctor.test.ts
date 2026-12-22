import assert from "node:assert/strict";
import test from "node:test";

import {
  checkNodeVersion,
  checkSonarToken,
  formatDoctorTable,
  type DoctorCheck,
} from "./doctor.js";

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
