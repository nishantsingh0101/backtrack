import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { runStatus } from "./status.js";

function mkTmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "backtrack-status-"));
}

test("status reads a sample runs/<night>/ folder and prints counts and the in-progress case", () => {
  const tmp = mkTmp();
  try {
    const night = "2026-01-02";
    const nightDir = path.join(tmp, night);
    const caseDir = path.join(nightDir, "cases", "caseA");
    fs.mkdirSync(caseDir, { recursive: true });

    const report = {
      night,
      status: "in_progress",
      startedAt: "2026-01-02T00:00:00.000Z",
      shiftHours: 0,
      targets: [{ repo: "owner/repo", sonarProjectKey: "owner_repo" }],
      counts: { found: 2, confirmed: 1, merged: 0, needsYou: 0, notReproduced: 0, failed: 0 },
      cases: [
        {
          id: "caseA",
          repo: "owner/repo",
          file: "src/a.ts",
          line: 10,
          sonarRule: "javascript:S5852",
          sonarIssueKey: "X",
          before: "(a+)+$",
          after: "(a+)+$",
          attackLength: 100,
          beforeMs: 1200,
          afterMs: 0,
          growth: [],
          reachability: { label: "unknown", reason: "n/a" },
          equivalence: { verdict: "unprovable", examples: [], reason: "n/a" },
          tests: "skipped",
          gate: "NONE",
          decision: "pending",
          reasons: [],
          tirionSessionId: "",
          tirionAttempts: 0,
          evidenceDir: "runs/2026-01-02/cases/caseA",
        },
        {
          id: "caseB",
          repo: "owner/repo",
          file: "src/b.ts",
          line: 20,
          sonarRule: "javascript:S5852",
          sonarIssueKey: "Y",
          before: "(b+)+$",
          after: "(b+)+$",
          attackLength: 0,
          beforeMs: 0,
          afterMs: 0,
          growth: [],
          reachability: { label: "unknown", reason: "n/a" },
          equivalence: { verdict: "unprovable", examples: [], reason: "n/a" },
          tests: "skipped",
          gate: "NONE",
          decision: "not-reproduced",
          reasons: ["attack not reproduced"],
          tirionSessionId: "",
          tirionAttempts: 0,
          evidenceDir: "runs/2026-01-02/cases/caseB",
        },
      ],
      events: [],
      costUsd: 0,
    };
    fs.writeFileSync(path.join(nightDir, "report.json"), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(nightDir, "night.log"), [
      "2026-01-02T00:00:00.000Z NIGHT_START night=2026-01-02",
      "2026-01-02T00:00:01.000Z SCOUT_START",
      "2026-01-02T00:00:02.000Z PROSECUTE_START case=caseA",
      "2026-01-02T00:00:03.000Z FIX_START case=caseA",
      "2026-01-02T00:00:04.000Z WITNESS_START case=caseA",
    ].join("\n") + "\n");
    // pid file pointing to a definitely-not-running pid
    fs.writeFileSync(path.join(nightDir, "run.pid"), "999999999");

    const out = runStatus({ runsDir: tmp, night: "2026-01-02" });

    assert.match(out, /night: 2026-01-02/);
    assert.match(out, /started at: 2026-01-02T00:00:00.000Z/);
    assert.match(out, /run process alive: no/);
    assert.match(out, /counts: .*found=2/);
    assert.match(out, /confirmed=1/);
    assert.match(out, /failed=0/);
    assert.match(out, /needs you=0/);
    assert.match(out, /in progress: caseA/);
    assert.match(out, /step=witness/);
    assert.match(out, /last 5 log lines:/);
    assert.match(out, /WITNESS_START case=caseA/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("status defaults to newest night folder", () => {
  const tmp = mkTmp();
  try {
    const older = path.join(tmp, "2026-01-01");
    const newer = path.join(tmp, "2026-01-03");
    fs.mkdirSync(older, { recursive: true });
    fs.mkdirSync(newer, { recursive: true });
    const baseReport = {
      status: "success",
      startedAt: "2026-01-01T00:00:00.000Z",
      shiftHours: 1,
      targets: [],
      counts: { found: 0, confirmed: 0, merged: 0, needsYou: 0, notReproduced: 0, failed: 0 },
      cases: [],
      events: [],
      costUsd: 0,
    };
    fs.writeFileSync(path.join(older, "report.json"), JSON.stringify({ ...baseReport, night: "2026-01-01" }));
    fs.writeFileSync(path.join(newer, "report.json"), JSON.stringify({ ...baseReport, night: "2026-01-03", startedAt: "2026-01-03T00:00:00.000Z" }));
    fs.writeFileSync(path.join(newer, "night.log"), "2026-01-03T00:00:00.000Z NIGHT_START\n");

    const out = runStatus({ runsDir: tmp });
    assert.match(out, /night: 2026-01-03/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("status defaults to newest night folder that contains report.json", () => {
  const tmp = mkTmp();
  try {
    const older = path.join(tmp, "2026-01-01");
    const newerNoReport = path.join(tmp, "2026-01-03");
    const newerWithReport = path.join(tmp, "2026-01-02");
    fs.mkdirSync(older, { recursive: true });
    fs.mkdirSync(newerNoReport, { recursive: true });
    fs.mkdirSync(newerWithReport, { recursive: true });

    const baseReport = {
      status: "success",
      startedAt: "2026-01-01T00:00:00.000Z",
      shiftHours: 1,
      targets: [],
      counts: { found: 0, confirmed: 0, merged: 0, needsYou: 0, notReproduced: 0, failed: 0 },
      cases: [],
      events: [],
      costUsd: 0,
    };
    fs.writeFileSync(path.join(older, "report.json"), JSON.stringify({ ...baseReport, night: "2026-01-01" }));
    fs.writeFileSync(path.join(newerWithReport, "report.json"), JSON.stringify({ ...baseReport, night: "2026-01-02", startedAt: "2026-01-02T00:00:00.000Z" }));
    // 2026-01-03 exists but has no report.json, so it must be ignored

    const out = runStatus({ runsDir: tmp });
    assert.match(out, /night: 2026-01-02/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
