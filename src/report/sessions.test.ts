import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  collectSessions,
  parseDurationFromText,
  parseModelFromText,
  parseToolCallsFromText,
  renderLogPage,
} from "./sessions.js";
import { writeSite } from "./site.js";
import type { NightReport } from "./types.js";

const sampleError =
  "tirion: incomplete after 14m 06s, 22 tool calls, 3 failed, 1 file, cheaperinference/glyph-cluster, 374,859 input and 32,310 output tokens";

test("parseModelFromText finds model token from sample error text", () => {
  assert.equal(parseModelFromText(sampleError), "cheaperinference/glyph-cluster");
});

test("parseDurationFromText parses after and in forms inside tirion summary line only", () => {
  assert.equal(parseDurationFromText(sampleError), "14m 06s");
  assert.equal(parseDurationFromText("tirion: done in 26s, 1 tool calls, 0 failed, 0 files, acme/model-z, 1 input and 2 output tokens"), "26s");
  assert.equal(parseDurationFromText("done in 26s, 1 tool calls"), "-");
});

test("parseToolCallsFromText parses tool call count from sample error text", () => {
  assert.equal(parseToolCallsFromText(sampleError), "22");
});

test("parseModelFromText ignores unrelated slash tokens and uses the tirion summary line", () => {
  const noisy =
    'some log\n"url":"https://models.dev/api.json"\npath src/report/report.test.ts\n' +
    sampleError;
  assert.equal(parseModelFromText(noisy), "cheaperinference/glyph-cluster");
  assert.equal(parseDurationFromText(noisy), "14m 06s");
  assert.equal(parseToolCallsFromText(noisy), "22");
});

test("parse functions return dash when no tirion summary line is present", () => {
  const noSummary =
    'incomplete after 14m 06s, 22 tool calls, 3 failed, "url":"https://models.dev/api.json", src/report/report.test.ts';
  assert.equal(parseModelFromText(noSummary), "-");
  assert.equal(parseDurationFromText(noSummary), "-");
  assert.equal(parseToolCallsFromText(noSummary), "-");
});

test("collectSessions reads tirion-result.json attempt records from a temp runs dir", async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "bt-sessions-"));
  try {
    const night = "2026-12-23";
    const caseA = path.join(tmp, night, "cases", "case-a");
    const caseB = path.join(tmp, night, "cases", "case-b");
    await fs.mkdir(caseA, { recursive: true });
    await fs.mkdir(caseB, { recursive: true });

    await fs.writeFile(
      path.join(caseA, "tirion-result.json"),
      JSON.stringify({
        caseId: "case-a",
        ok: false,
        outcome: "failed",
        exitCode: 1,
        sessionId: "sess_a",
        attempts: 1,
        attemptRecords: [
          {
            attempt: 1,
            ok: false,
            outcome: "failed",
            exitCode: 1,
            sessionId: "sess_a",
            changedFiles: [],
            newSource: null,
            error: sampleError,
          },
        ],
      }),
      "utf8",
    );

    await fs.writeFile(
      path.join(caseB, "tirion-result.json"),
      JSON.stringify({
        caseId: "case-b",
        ok: true,
        outcome: "ok",
        exitCode: 0,
        sessionId: "sess_b",
        attempts: 2,
        attemptRecords: [
          {
            attempt: 1,
            ok: false,
            outcome: "timeout",
            exitCode: 143,
            sessionId: "sess_b1",
            changedFiles: [],
            newSource: null,
            error: "timeout after 2m 00s, 5 tool calls, 1 failed, 0 files, other/model-x, 1 input and 2 output tokens",
          },
          {
            attempt: 2,
            ok: true,
            outcome: "ok",
            exitCode: 0,
            sessionId: "sess_b2",
            changedFiles: ["src/x.ts"],
            newSource: "fixed",
            error: null,
            model: "explicit/model-y",
          },
        ],
      }),
      "utf8",
    );

    const rows = await collectSessions(tmp);
    assert.equal(rows.length, 3);

    const first = rows.find((r) => r.caseId === "case-a");
    assert.ok(first);
    assert.equal(first.night, night);
    assert.equal(first.attempt, 1);
    assert.equal(first.model, "cheaperinference/glyph-cluster");
    assert.equal(first.duration, "14m 06s");
    assert.equal(first.toolCalls, "22");
    assert.equal(first.outcome, "failed");
    assert.equal(first.sessionId, "sess_a");

    const b2 = rows.find((r) => r.caseId === "case-b" && r.attempt === 2);
    assert.ok(b2);
    assert.equal(b2.model, "explicit/model-y");
    assert.equal(b2.outcome, "ok");
    assert.equal(b2.duration, "-");
    assert.equal(b2.toolCalls, "-");
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test("renderLogPage escapes HTML and contains every line", () => {
  const logText = "2026-12-23T00:00:00Z NIGHT_START night=2026-12-23\n<danger> & \"quoted\"\n2026-12-23T00:01:00Z NIGHT_END night=2026-12-23 status=ok\n";
  const html = renderLogPage("2026-12-23", logText, {
    css: "body{}",
    verify: { status: "ok (2 chained lines, 0 unchained)" },
  });

  assert.match(html, /NIGHT_START night=2026-12-23/);
  assert.match(html, /NIGHT_END night=2026-12-23 status=ok/);
  assert.match(html, /&lt;danger&gt; &amp; &quot;quoted&quot;/);
  assert.doesNotMatch(html, /<danger>/);
  assert.match(html, /Hash-chain status/);
  // every original line is present (escaped form for the dangerous one)
  assert.match(html, /data-line="2026-12-23t00:00:00z night_start night=2026-12-23"/);
});

test("writeSite writes tirion-omega.html and night log page", async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "bt-site-"));
  const runsDir = path.join(tmp, "runs");
  const outDir = path.join(tmp, "site");
  try {
    const night = "2026-12-23";
    const nightDir = path.join(runsDir, night);
    await fs.mkdir(path.join(nightDir, "cases", "case-a"), { recursive: true });
    await fs.mkdir(path.join(nightDir, "journal"), { recursive: true });

    const report: NightReport = {
      night,
      status: "error",
      startedAt: "2026-12-23T12:00:00.000Z",
      endedAt: "2026-12-23T18:26:31.000Z",
      shiftHours: 6.5,
      targets: [{ repo: "nishantsingh0101/backtrack", sonarProjectKey: "nishantsingh0101_backtrack" }],
      counts: { found: 1, confirmed: 1, merged: 0, needsYou: 0, notReproduced: 0, failed: 1 },
      cases: [],
      events: [],
      costUsd: 0,
    };
    await fs.writeFile(path.join(nightDir, "report.json"), JSON.stringify(report), "utf8");
    await fs.writeFile(
      path.join(nightDir, "cases", "case-a", "tirion-result.json"),
      JSON.stringify({
        caseId: "case-a",
        ok: false,
        outcome: "failed",
        exitCode: 1,
        sessionId: "sess_a",
        attempts: 1,
        attemptRecords: [
          { attempt: 1, ok: false, outcome: "failed", exitCode: 1, sessionId: "sess_a", changedFiles: [], newSource: null, error: sampleError },
        ],
      }),
      "utf8",
    );
    await fs.writeFile(
      path.join(nightDir, "events.jsonl"),
      '{"timestamp":"2026-12-23T15:07:34.549Z","event":"RESUMED","caseId":"case-a","atStep":"prosecute","skipped":6}\n',
      "utf8",
    );
    await fs.writeFile(
      path.join(nightDir, "journal", "case-a.jsonl"),
      '{"stepId":"prosecute","status":"completed"}\n{"stepId":"fix","status":"failed"}\n',
      "utf8",
    );
    await fs.writeFile(path.join(nightDir, "night.log"), "2026-12-23T12:00:00.000Z NIGHT_START night=2026-12-23\n", "utf8");

    const result = await writeSite(runsDir, outDir);
    assert.deepEqual(result.nights, [night]);

    const omegaHtml = await fs.readFile(path.join(outDir, "tirion-omega.html"), "utf8");
    assert.match(omegaHtml, /Tirion and Omega/);
    assert.match(omegaHtml, /cheaperinference\/glyph-cluster/);
    assert.match(omegaHtml, /case-a/);
    assert.match(omegaHtml, /RESUMED|resumed/);

    const logHtml = await fs.readFile(path.join(outDir, "nights", `${night}-log.html`), "utf8");
    assert.match(logHtml, /NIGHT_START/);
    assert.match(logHtml, /Full log|Night log/);

    const nightHtml = await fs.readFile(path.join(outDir, "nights", `${night}.html`), "utf8");
    assert.match(nightHtml, /Tirion and Omega/);
    assert.match(nightHtml, /Full log/);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});
