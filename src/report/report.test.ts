import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { renderFreezeMeter } from "./freeze-meter.js";
import { renderGrowthCurve } from "./growth-curve.js";
import {
  renderAboutHtml,
  renderCasePageHtml,
  renderIndexHtml,
  renderNightReportHtml,
  renderNightsIndexHtml,
  renderReason,
  renderReportMarkdown,
} from "./render.js";
import { writeMorningReport, writeSite } from "./site.js";
import { nightLabel, readJournalSteps, renderPipelineStrip } from "./pipeline.js";
import type { NightReport } from "./types.js";

async function loadFixture(name: string): Promise<NightReport> {
  const file = path.join(import.meta.dirname, "fixtures", `${name}.json`);
  const raw = await fs.readFile(file, "utf8");
  return JSON.parse(raw) as NightReport;
}

test("freeze meter renders inline SVG with ticks and case rows", () => {
  const svg = renderFreezeMeter([
    {
      id: "case1",
      repo: "nishantsingh0101/marked",
      file: "src/rules.ts",
      line: 599,
      sonarRule: "typescript:S5852",
      sonarIssueKey: "X",
      before: "/a+$/",
      after: "/a$/",
      attackLength: 50000,
      beforeMs: 41000,
      afterMs: 0.2,
      growth: [],
      reachability: { label: "user-input", reason: "test" },
      equivalence: { verdict: "equivalent", examples: [], reason: "" },
      tests: "pass",
      gate: "OK",
      decision: "merged",
      reasons: [],
      tirionSessionId: "s1",
      tirionAttempts: 1,
      evidenceDir: "runs/2026-12-23/cases/case1/",
    },
  ]);

  assert.match(svg, /<svg[^>]*class="freeze-meter"/);
  assert.match(svg, /Freeze Meter/);
  assert.match(svg, /0\.01 ms/);
  assert.match(svg, /10 s/);
  assert.match(svg, /rules\.ts:599/);
  assert.match(svg, /var\(--froze/);
  assert.match(svg, /var\(--proven/);
  assert.match(svg, /Before:/);
  assert.match(svg, /After:/);
});

test("growth curve renders inline SVG with points and axes", () => {
  const svg = renderGrowthCurve([
    { len: 1000, ms: 3 },
    { len: 5000, ms: 85 },
    { len: 20000, ms: 4200 },
  ], { title: "Growth curve for case" });

  assert.match(svg, /<svg[^>]*class="growth-curve"/);
  assert.match(svg, /Growth curve for case/);
  assert.match(svg, /Input length/);
  assert.match(svg, /Time \(log scale\)/);
  assert.match(svg, /<circle/);
  assert.match(svg, /<path/);
});

test("renders success report with key sections and data", async () => {
  const report = await loadFixture("success");
  const html = renderNightReportHtml(report, { rootPath: ".", css: "/* css */" });

  assert.match(html, /Last night: 8 regexes found, 4 merged with proof, 2 need you\./);
  assert.match(html, /Tonight&#39;s slowest regex took 41 s to say no\./);
  assert.match(html, /Needs you/);
  assert.match(html, /Merged with proof/);
  assert.match(html, /The night[\u0027&#39;]s worst regex/);
  assert.match(html, /What went wrong/);
  assert.match(html, /Crash and resume/);
  assert.match(html, /Numbers/);
  assert.match(html, /RESUMED case=b10c88ef2201 at step=witness skipped=4 completed steps/);
  assert.match(html, /src\/rules\.ts:599/);
  assert.match(html, /src\/plugin\/customParseFormat\/index\.js:84/);
  assert.match(html, /PR #12/);
  assert.match(html, /equivalence verdict is different/);
  assert.match(html, /example-chip/);
  assert.match(html, /\[Y/);
  assert.match(html, /class="freeze-meter"/);
  // Layout v2: KPI band
  assert.match(html, /class="kpi-band"/);
  assert.match(html, /class="kpi-value">8</);
  assert.match(html, /class="kpi-value">4</);
  assert.match(html, /class="kpi-value">2</);
  assert.match(html, /class="kpi-label">Found</);
  assert.match(html, /class="kpi-label">Merged with proof</);
  assert.match(html, /class="kpi-label">Need you</);
  assert.match(html, /class="kpi-label">Worst freeze</);
  assert.match(html, /class="kpi-delta">-&gt; 0\.2 ms/);
  // Layout v2: case card structure
  assert.match(html, /class="case-card"/);
  assert.match(html, /class="case-card-head"/);
  assert.match(html, /class="fact-grid"/);
  assert.match(html, /class="case-why"/);
  assert.match(html, /Why it needs you/);
  assert.match(html, /<details class="evidence">/);
  assert.match(html, /<summary>Evidence<\/summary>/);
});

test("renders empty state", async () => {
  const report = await loadFixture("empty");
  const html = renderNightReportHtml(report, { rootPath: ".", css: "" });

  assert.match(html, /Quiet night\. SonarQube flagged no new regexes on nishantsingh0101\/marked, nishantsingh0101\/dayjs\./);
  assert.match(html, /next shift runs/);
  assert.match(html, /No S5852 or S8786 findings needed action/);
});

test("renders in-progress state", async () => {
  const report = await loadFixture("in_progress");
  const html = renderNightReportHtml(report, { rootPath: ".", css: "" });

  assert.match(html, /IN PROGRESS/);
  assert.match(html, /IN PROGRESS since/);
  assert.match(html, /Night shift in progress:/);
  assert.match(html, /pending: prosecutor has not finished/);
});

test("renders error state with resume command", async () => {
  const report = await loadFixture("error");
  const html = renderNightReportHtml(report, { rootPath: ".", css: "" });

  assert.match(html, /The night stopped early/);
  assert.match(html, /gatekeeper/);
  assert.match(html, /SonarQube quality gate request timed out after 120 seconds\./);
  assert.match(html, /backtrack run --until 07:00/);
  assert.match(html, /Last event/);
});

test("renders permission state with missing variable and fix", async () => {
  const report = await loadFixture("permission");
  const html = renderNightReportHtml(report, { rootPath: ".", css: "" });

  assert.match(html, /Backtrack could not start this step/);
  assert.match(html, /scout/);
  assert.match(html, /SONAR_TOKEN/);
  assert.match(html, /add SONAR_TOKEN to \.env/);
});

test("renders case page and about page", async () => {
  const report = await loadFixture("success");
  const reportCase = report.cases.find((c) => c.id === "3f9a1c2b7d10");
  assert.ok(reportCase);
  const caseHtml = renderCasePageHtml(report, reportCase, { rootPath: "..", css: "" });
  assert.match(caseHtml, /Case file/);
  assert.match(caseHtml, /src\/rules\.ts:599/);
  assert.match(caseHtml, /Growth curve/);
  assert.match(caseHtml, /class="growth-curve"/);
  assert.match(caseHtml, /Equivalence verdict/);
  assert.match(caseHtml, /sess_01JMARKED001/);

  const aboutHtml = renderAboutHtml({ rootPath: ".", css: "" });
  assert.match(aboutHtml, /A security night shift for dangerous regexes/);
  assert.match(aboutHtml, /Cloudflare/);
  assert.match(aboutHtml, /Stack Overflow/);
  assert.match(aboutHtml, /Crash and resume/);
});

test("renders markdown report", async () => {
  const report = await loadFixture("success");
  const md = renderReportMarkdown(report);
  assert.match(md, /# Regex Autopsy: 2026-12-23/);
  assert.match(md, /Last night: 8 regexes found, 4 merged with proof, 2 need you\./);
  assert.match(md, /## Needs you/);
  assert.match(md, /## Merged with proof/);
  assert.match(md, /## What went wrong/);
  assert.doesNotMatch(md, /Night shift started for 3 targets\./);
  assert.match(md, /Tirion attempt 1 failed witness/);
  assert.match(md, /## Crash and resume/);
  assert.match(md, /RESUMED case=b10c88ef2201/);

  const wrongSection = md.split("## What went wrong")[1]?.split("## Crash and resume")[0] ?? "";
  const crashSection = md.split("## Crash and resume")[1]?.split("## Numbers")[0] ?? "";
  assert.match(wrongSection, /retry/);
  assert.match(wrongSection, /failure/);
  assert.doesNotMatch(wrongSection, /Worker process exited unexpectedly/);
  assert.doesNotMatch(wrongSection, /RESUMED case=/);
  assert.doesNotMatch(wrongSection, /Night shift started/);
  assert.match(crashSection, /crash/);
  assert.match(crashSection, /resumed/);
  assert.doesNotMatch(crashSection, /Tirion attempt 1 failed witness/);
  assert.doesNotMatch(crashSection, /Equivalence proof unprovable, parked for human review\./);
});

test("renders index and nights archive", async () => {
  const report = await loadFixture("success");
  const index = renderIndexHtml(report, { rootPath: ".", css: "" });
  assert.match(index, /One 33-character email froze a server for 6 seconds \(zod, CVE-2023-4316\)\. Backtrack fixes regexes like it overnight\./);
  assert.match(index, /One input should never freeze your server\./);
  assert.match(index, /Read last night/);

  const nights = renderNightsIndexHtml([
    { night: "2026-12-23", status: "success", headline: "Last night: 8 regexes found, 4 merged with proof, 2 need you." },
  ], { rootPath: "..", css: "" });
  assert.match(nights, /Night reports/);
  assert.match(nights, /2026-12-23/);
});

test("index page links to Tirion and Omega page", async () => {
  const sampleReport = await loadFixture("success");
  const html = renderIndexHtml(sampleReport, { rootPath: ".", css: "" });
  assert.ok(html.includes('href="./tirion-omega.html"'));
});

test("event sections split failure/retry from crash/resume and keep note out", async () => {
  const report = await loadFixture("success");
  const html = renderNightReportHtml(report, { rootPath: ".", css: "" });

  const wrong = html.match(/id="what-went-wrong">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>/);
  const crash = html.match(/id="crash-resume">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>/);
  assert.ok(wrong);
  assert.ok(crash);

  assert.match(wrong[1], /event-kind">retry</);
  assert.match(wrong[1], /event-kind">failure</);
  assert.doesNotMatch(wrong[1], /event-kind">note</);
  assert.doesNotMatch(wrong[1], /event-kind">crash</);
  assert.doesNotMatch(wrong[1], /event-kind">resumed</);

  assert.match(crash[1], /event-kind">crash</);
  assert.match(crash[1], /event-kind">resumed</);
  assert.doesNotMatch(crash[1], /event-kind">note</);
  assert.doesNotMatch(crash[1], /event-kind">retry</);
  assert.doesNotMatch(crash[1], /event-kind">failure</);

  assert.match(html, /log-row[\s\S]*?log-time[\s\S]*?log-kind-wrap[\s\S]*?log-body/);
});

test("Needs you section lists only needs-human cases and count matches headline", async () => {
  const report = await loadFixture("success");
  const html = renderNightReportHtml(report, { rootPath: ".", css: "" });

  const needsSection = html.match(/id="needs-you">([\s\S]*?)<div class="section[^"]*" id="failed">/);
  assert.ok(needsSection);
  const needsCards = needsSection[1].match(/class="case-card"/g) ?? [];
  assert.equal(needsCards.length, report.counts.needsYou);
  assert.match(html, /Last night: 8 regexes found, 4 merged with proof, 2 need you\./);
  assert.match(needsSection[1], /id="case-7ab22d91ce44"/);
  assert.match(needsSection[1], /id="case-d55e22bb00a1"/);
  assert.doesNotMatch(needsSection[1], /id="case-f00aa11bb22c"/);

  const failedSection = html.match(/id="failed">([\s\S]*?)<div class="section[^"]*" id="worst-freeze">/);
  assert.ok(failedSection);
  const failedCards = failedSection[1].match(/class="case-card"/g) ?? [];
  assert.equal(failedCards.length, report.counts.failed);
  const failedCase = report.cases.find((c) => c.decision === "failed");
  assert.ok(failedCase);
  assert.match(failedSection[1], new RegExp(`id="case-${failedCase.id}"`));
  assert.match(failedSection[1], /Why it failed/);

  const nav = html.match(/class="rail-nav">([\s\S]*?)<\/ul>/);
  assert.ok(nav);
  assert.match(nav[1], /href="#failed">Failed<\/a>/);
});

test("rendered pages do not contain double-escaped arrow text", async () => {
  const report = await loadFixture("success");
  const reportCase = report.cases.find((c) => c.id === "3f9a1c2b7d10");
  assert.ok(reportCase);
  const pages = [
    renderNightReportHtml(report, { rootPath: ".", css: "" }),
    renderIndexHtml(report, { rootPath: ".", css: "" }),
    renderAboutHtml({ rootPath: ".", css: "" }),
    renderCasePageHtml(report, reportCase, { rootPath: "..", css: "" }),
  ];
  for (const html of pages) {
    assert.doesNotMatch(html, /&amp;gt;/);
  }
});

test("pull-the-plug terminal uses real event times and has no invented log lines", async () => {
  const report = await loadFixture("success");
  const html = renderIndexHtml(report, { rootPath: ".", css: "" });

  // The old hard-coded strings must never appear.
  assert.doesNotMatch(html, /01:12:04/);
  assert.doesNotMatch(html, /01:31:09/);
  assert.doesNotMatch(html, /worker exited unexpectedly/);
  assert.doesNotMatch(html, /no step repeated, no PR opened twice/);

  // Terminal shows real command and real event lines around the resume.
  assert.match(html, /<span class="terminal-cmd">backtrack run<\/span>/);
  // Crash event (real IST time from fixture 2026-12-22T21:10:45Z = 02:40:45 IST next day)
  assert.match(html, /\[02:40:45\] Worker process exited unexpectedly during witness step\./);
  // Resumed event
  assert.match(html, /\[02:40:52\] RESUMED case=b10c88ef2201 at step=witness skipped=4 completed steps/);
  // Next event after resumed (failure at 22:41:03Z = 04:11:03 IST)
  assert.match(html, /\[04:11:03\] Equivalence proof unprovable, parked for human review\./);

  // Every terminal content line (dim/resumed) must come from report.events text.
  const terminalMatch = html.match(/<div class="terminal"[\s\S]*?<\/div>\s*<\/section>/);
  assert.ok(terminalMatch, "terminal block present");
  const terminalBlock = terminalMatch[0];
  const lineTexts = [...terminalBlock.matchAll(/<p class="terminal-line[^"]*">(?:<span[^>]*>.*?<\/span>\s*)*(?:\[([0-9:]+)\]\s*)?([^<]*)<\/p>/g)].map((m) => m[2].trim());
  // Filter out the command line (it has the prompt/cmd spans, captured differently)
  const contentLines = [...terminalBlock.matchAll(/<p class="(terminal-line terminal-dim|terminal-line terminal-resumed)">\[([0-9:]+)\] ([^<]*)<\/p>/g)].map((m) => ({ time: m[2], text: m[3] }));
  assert.ok(contentLines.length > 0, "has event lines");
  const formatIstClock = (iso: string): string => {
    const d = new Date(iso);
    const ist = new Date(d.getTime() + (5 * 60 + 30) * 60 * 1000);
    const pad = (n: number): string => String(n).padStart(2, "0");
    return `${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:${pad(ist.getUTCSeconds())}`;
  };
  for (const line of contentLines) {
    const matchesEvent = report.events.some((e) => {
      const t = formatIstClock(e.at);
      return t === line.time && e.text === line.text;
    });
    assert.ok(matchesEvent, `terminal line not from events: [${line.time}] ${line.text}`);
  }
});

test("pull-the-plug shows no-crash message when night has no resumed event", async () => {
  const report = await loadFixture("empty");
  const html = renderIndexHtml(report, { rootPath: ".", css: "" });

  assert.match(html, /No crash this night\. Run backtrack drill to pull the plug yourself\./);
  assert.doesNotMatch(html, /RESUMED/);
  assert.doesNotMatch(html, /01:12:04/);
  assert.doesNotMatch(html, /01:31:09/);
  assert.match(html, /<span class="terminal-cmd">backtrack run<\/span>/);
});

test("theme.css has a 560px media rule for .timeline-item", async () => {
  const css = await fs.readFile(path.join(import.meta.dirname, "theme.css"), "utf8");
  assert.match(css, /@media\s*\(max-width:\s*560px\)\s*\{[\s\S]*?\.timeline-item\s*\{/);
  assert.match(css, /\.timeline-item\s*\{[^}]*grid-template-columns:\s*48px\s+12px\s+minmax\(0,\s*1fr\)/);
  assert.match(css, /\.t-time\s*\{[^}]*grid-row:\s*1;[^}]*grid-column:\s*1;[^}]*overflow-wrap:\s*break-word/);
  assert.match(css, /\.t-dot\s*\{[^}]*grid-row:\s*1;[^}]*grid-column:\s*2/);
  assert.match(css, /\.t-text\s*\{[^}]*grid-row:\s*1;[^}]*grid-column:\s*3;[^}]*overflow-wrap:\s*break-word/);
  assert.match(css, /\.t-fact\s*\{[^}]*grid-row:\s*2;[^}]*grid-column:\s*3;[^}]*text-align:\s*left;[^}]*white-space:\s*normal/);
});

test("home page contains Freeze Dial SVG, six tabs, and fonts @font-face", async () => {
  const report = await loadFixture("success");
  const html = renderIndexHtml(report, { rootPath: ".", css: "/* css */" });

  assert.match(html, /@font-face\{font-family:"Source Serif 4"/);
  assert.match(html, /@font-face\{font-family:"Geist Mono"/);
  assert.match(html, /freeze-dial/);
  assert.match(html, /<svg[^>]*class="dial-svg freeze-dial"/);
  assert.match(html, /id="freeze-dial-needle"/);

  for (let i = 0; i < 6; i += 1) {
    assert.match(html, new RegExp(`id="agent-tab-${i}"`));
    assert.match(html, new RegExp(`for="agent-tab-${i}"`));
  }
  assert.match(html, /01/);
  assert.match(html, /Scout/);
  assert.match(html, /Prosecutor/);
  assert.match(html, /Tirion fixer/);
  assert.match(html, /Witness/);
  assert.match(html, /Gatekeeper/);
  assert.match(html, /Reporter/);

  assert.match(html, /41 s/);
  assert.match(html, /0\.2 ms/);
  assert.doesNotMatch(html, /[\u2014]/);
  assert.doesNotMatch(html, /[\u{1F300}-\u{1FAFF}]/u);
});

test("readJournalSteps reads last status per step and ignores unparsable lines", async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "backtrack-journal-"));
  const journalPath = path.join(tmp, "case.jsonl");
  const lines = [
    JSON.stringify({ stepId: "prosecute", status: "started" }),
    JSON.stringify({ stepId: "prosecute", status: "succeeded", result: { confirmed: true } }),
    "not json",
    JSON.stringify({ stepId: "fix", status: "started" }),
    JSON.stringify({ stepId: "fix", status: "failed", result: { ok: false } }),
    "{broken",
    JSON.stringify({ stepId: "witness", status: "succeeded", result: { skipped: true, reason: "fix-not-ok" } }),
  ];
  await fs.writeFile(journalPath, lines.join("\n"), "utf8");

  const steps = await readJournalSteps(journalPath);
  assert.equal(steps.get("prosecute"), "done");
  assert.equal(steps.get("fix"), "failed");
  assert.equal(steps.get("witness"), "skipped");
  assert.equal(steps.get("pr"), undefined);
});

test("renderPipelineStrip marks a failed fix and later steps not reached", () => {
  const html = renderPipelineStrip(new Map([
    ["prosecute", "done"],
    ["fix", "failed"],
    ["witness", "skipped"],
    ["pr", "skipped"],
    ["gate", "skipped"],
    ["report", "done"],
  ]));

  const items = html.split("<li ").slice(1);
  assert.equal(items.length, 6);

  assert.match(items[0], /Scout/);
  assert.match(items[0], /pipeline-status-done/);
  assert.match(items[0], />Done</);

  assert.match(items[1], /Prosecutor/);
  assert.match(items[1], /<code>prosecute<\/code>/);
  assert.match(items[1], /pipeline-status-done/);

  assert.match(items[2], /Fixer desk/);
  assert.match(items[2], /<code>fix<\/code>/);
  assert.match(items[2], /pipeline-status-failed/);
  assert.match(items[2], />Failed</);

  assert.match(items[3], /Witness/);
  assert.match(items[3], /pipeline-status-not-reached/);
  assert.match(items[3], />Not reached</);

  assert.match(items[4], /Gatekeeper/);
  assert.match(items[4], /<code>pr, gate<\/code>/);
  assert.match(items[4], /pipeline-status-not-reached/);

  // Reporter has no journal step; it is derived from case decision, not the journal map.
  assert.match(items[5], /Reporter/);
  assert.match(items[5], /<code>report<\/code>/);
  assert.match(items[5], /pipeline-status-not-reached/);

  assert.match(html, /aria-label="Agent pipeline"/);
  assert.match(html, /Status: Failed/);
  assert.doesNotMatch(html, /[\u2014]/);
});

test("renderPipelineStrip marks Reporter done when case has a final decision", () => {
  const decided = renderPipelineStrip(new Map([
    ["prosecute", "done"],
    ["fix", "done"],
    ["witness", "done"],
    ["pr", "skipped"],
    ["gate", "skipped"],
  ]), { decision: "needs-human" });
  const decidedItems = decided.split("<li ").slice(1);
  assert.match(decidedItems[5], /Reporter/);
  assert.match(decidedItems[5], /pipeline-status-done/);
  assert.match(decidedItems[5], />Done</);

  const pending = renderPipelineStrip(new Map([
    ["prosecute", "done"],
  ]), { decision: "pending" });
  const pendingItems = pending.split("<li ").slice(1);
  assert.match(pendingItems[5], /Reporter/);
  assert.match(pendingItems[5], /pipeline-status-not-reached/);
  assert.match(pendingItems[5], />Not reached</);

  // no decision -> not reached
  const none = renderPipelineStrip(new Map([["prosecute", "done"]]));
  const noneItems = none.split("<li ").slice(1);
  assert.match(noneItems[5], /pipeline-status-not-reached/);
});

test("nightLabel labels the official run and later runs", () => {
  assert.equal(nightLabel("2026-12-23"), "Official run");
  assert.equal(nightLabel("2026-12-24"), "Later run");
});

test("writeMorningReport and writeSite produce files", async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "backtrack-report-"));
  const nightDir = path.join(tmp, "runs", "2026-12-23");
  await fs.mkdir(nightDir, { recursive: true });
  const report = await loadFixture("success");
  await fs.writeFile(path.join(nightDir, "report.json"), JSON.stringify(report, null, 2));

  // Journal for one case to exercise the pipeline strip wiring in writeSite.
  const journalDir = path.join(nightDir, "journal");
  await fs.mkdir(journalDir, { recursive: true });
  await fs.writeFile(
    path.join(journalDir, "3f9a1c2b7d10.jsonl"),
    [
      JSON.stringify({ stepId: "prosecute", status: "succeeded", result: { confirmed: true } }),
      JSON.stringify({ stepId: "fix", status: "succeeded", result: { ok: true } }),
      JSON.stringify({ stepId: "witness", status: "succeeded", result: { ok: true } }),
      JSON.stringify({ stepId: "pr", status: "succeeded", result: { number: 1 } }),
      JSON.stringify({ stepId: "gate", status: "succeeded", result: { ok: true } }),
      JSON.stringify({ stepId: "report", status: "succeeded", result: { ok: true } }),
    ].join("\n"),
    "utf8",
  );

  const written = await writeMorningReport(nightDir);
  const html = await fs.readFile(written.htmlPath, "utf8");
  const md = await fs.readFile(written.mdPath, "utf8");
  assert.match(html, /Last night: 8 regexes found/);
  assert.match(md, /# Regex Autopsy: 2026-12-23/);

  const outDir = path.join(tmp, "site");
  const result = await writeSite(path.join(tmp, "runs"), outDir);
  assert.deepEqual(result.nights, ["2026-12-23"]);
  assert.ok(result.casePages >= 6);

  const indexHtml = await fs.readFile(path.join(outDir, "index.html"), "utf8");
  const nightHtml = await fs.readFile(path.join(outDir, "nights", "2026-12-23.html"), "utf8");
  const caseHtml = await fs.readFile(path.join(outDir, "cases", "3f9a1c2b7d10.html"), "utf8");
  const aboutHtml = await fs.readFile(path.join(outDir, "about.html"), "utf8");
  const archiveHtml = await fs.readFile(path.join(outDir, "nights", "index.html"), "utf8");

  assert.match(indexHtml, /One 33-character email froze a server for 6 seconds \(zod, CVE-2023-4316\)\. Backtrack fixes regexes like it overnight\./);
  assert.match(indexHtml, /class="dial-svg freeze-dial"/);
  assert.match(indexHtml, /id="agent-tab-5"/);
  assert.match(indexHtml, /@font-face/);
  assert.match(nightHtml, /Regex Autopsy/);
  assert.match(nightHtml, /Official run/);
  assert.match(caseHtml, /Case file/);
  assert.match(caseHtml, /Agent pipeline/);
  assert.match(caseHtml, /Scout/);
  assert.match(caseHtml, /Prosecutor/);
  assert.match(caseHtml, /Fixer desk/);
  assert.match(caseHtml, /Witness/);
  assert.match(caseHtml, /Gatekeeper/);
  assert.match(caseHtml, /Reporter/);
  assert.match(caseHtml, /Official run/);
  assert.match(aboutHtml, /A security night shift for dangerous regexes/);
  assert.match(archiveHtml, /Night reports/);
  assert.match(archiveHtml, /Official run/);

  // font files copied
  const fontsDir = path.join(outDir, "fonts");
  const fontFiles = await fs.readdir(fontsDir);
  assert.ok(fontFiles.includes("source-serif-4-latin-opsz-normal.woff2"));
  assert.ok(fontFiles.includes("geist-mono-latin-wght-normal.woff2"));
  assert.ok(fontFiles.includes("source-serif-4-LICENSE"));
  assert.ok(fontFiles.includes("geist-mono-LICENSE"));
});

test("render uses worst confirmed beforeMs and shows > 2 s when it hits the timeout", async () => {
  const report = await loadFixture("success");
  const mutated: NightReport = structuredClone(report);
  mutated.status = "in_progress";
  mutated.endedAt = undefined;
  mutated.worst = undefined;
  mutated.cases[0].beforeMs = 2000;
  mutated.cases[0].afterMs = 0.2;
  mutated.cases[0].attackLength = 50000;
  mutated.cases[0].decision = "needs-human";
  mutated.cases[0].reasons = ["equivalence unprovable"];

  const html = renderNightReportHtml(mutated, { rootPath: "..", css: "" });
  const indexHtml = renderIndexHtml(mutated, { rootPath: ".", css: "" });
  // Case decision is needs-human with unprovable equivalence => not fixed yet
  assert.match(html, /Worst freeze<\/span><span class="num">&gt; 2 s -&gt; not fixed yet<\/span>/);
  assert.match(html, /A 50000-character input froze it for &gt; 2 s, not fixed yet/);
  assert.match(indexHtml, /class="dial-main"><span class="dial-before">&gt; 2 s<\/span> -&gt; <span class="dial-after">not fixed yet<\/span><\/span>/);
  assert.match(indexHtml, /src\/plugin\/customParseFormat\/index\.js:84 \/ the night's worst regex, no proven fix yet/);
  assert.doesNotMatch(indexHtml, /proven equivalent/);
});

test("render shows not fixed yet for a failed worst case", async () => {
  const report = await loadFixture("success");
  const mutated: NightReport = structuredClone(report);
  mutated.worst = undefined;
  mutated.cases[0].beforeMs = 2000;
  mutated.cases[0].afterMs = 0;
  mutated.cases[0].attackLength = 50000;
  mutated.cases[0].decision = "failed";
  mutated.cases[0].equivalence = { verdict: "unprovable", examples: [], reason: "no proof" };
  mutated.cases[0].reasons = ["witness failed"];
  // Ensure this failed case has the highest confirmed beforeMs so it is picked as worst.
  mutated.cases[1].beforeMs = 100;
  mutated.cases[1].afterMs = 0;
  mutated.worst = {
    caseId: mutated.cases[0].id,
    beforeMs: mutated.cases[0].beforeMs,
    afterMs: mutated.cases[0].afterMs,
    inputLength: mutated.cases[0].attackLength,
  };

  const html = renderNightReportHtml(mutated, { rootPath: "..", css: "" });
  const indexHtml = renderIndexHtml(mutated, { rootPath: ".", css: "" });
  const md = renderReportMarkdown(mutated);

  assert.match(html, /Worst freeze<\/span><span class="num">&gt; 2 s -&gt; not fixed yet<\/span>/);
  assert.match(html, /A 50000-character input froze it for &gt; 2 s, not fixed yet/);
  assert.match(indexHtml, /class="dial-main"><span class="dial-before">&gt; 2 s<\/span> -&gt; <span class="dial-after">not fixed yet<\/span><\/span>/);
  assert.match(indexHtml, /src\/rules\.ts:599 \/ the night's worst regex, no proven fix yet/);
  assert.doesNotMatch(indexHtml, /proven equivalent/);
  // hero/meta line
  assert.match(indexHtml, /Worst freeze: &gt; 2 s -&gt; not fixed yet\./);
  // dial: no green after arc, needle stays on before angle
  assert.doesNotMatch(indexHtml, /stroke="#1E9E5A"/);

  assert.match(md, /## The night's worst regex/);
  assert.match(md, /A 50000-character input froze case 3f9a1c2b7d10 for > 2 s, not fixed yet\./);
  assert.doesNotMatch(md, /now 0 ms/);
});

test("render shows n/a worst freeze only when no case was confirmed", async () => {
  const report = await loadFixture("success");
  const mutated: NightReport = structuredClone(report);
  mutated.worst = undefined;
  for (const c of mutated.cases) {
    c.decision = "not-reproduced";
    c.attackLength = 0;
    c.beforeMs = 0;
  }
  const html = renderNightReportHtml(mutated, { rootPath: "..", css: "" });
  assert.match(html, /Worst freeze<\/span><span class="num">n\/a<\/span>/);
  assert.match(html, /<span class="kpi-value">n\/a<\/span>/);
  assert.doesNotMatch(html, /The night's worst regex/);
});

test("renderCasePageHtml shows invisible example characters readably", async () => {
  const report = await loadFixture("success");
  const reportCase = structuredClone(report.cases.find((c) => c.id === "3f9a1c2b7d10"));
  assert.ok(reportCase);
  reportCase.equivalence = { verdict: "different", examples: ["\u0001x"], reason: "diff" };
  const html = renderCasePageHtml(report, reportCase, { rootPath: "..", css: "" });
  assert.match(html, /\\x01x/);
  assert.doesNotMatch(html, /\u0001/);
});

test("renderReason truncates long reasons with details", () => {
  const long = "x".repeat(300);
  const rendered = renderReason(long);
  assert.match(rendered, /<details class="reason-full">/);
  assert.match(rendered, /Full message/);
  assert.ok(rendered.includes(long));

  const short = "y".repeat(20);
  const shortRendered = renderReason(short);
  assert.doesNotMatch(shortRendered, /<details/);
  assert.equal(shortRendered, "y".repeat(20));
});

test("render shows in-progress cases as in progress, not parked for review", async () => {
  const report = await loadFixture("success");
  const mutated: NightReport = structuredClone(report);
  mutated.status = "in_progress";
  mutated.endedAt = undefined;
  mutated.startedAt = "2026-12-23T00:00:00Z";
  mutated.cases = [
    {
      ...mutated.cases[0],
      id: "pendingcase01",
      file: "src/pending.ts",
      line: 10,
      decision: "pending",
      reasons: [],
      decidedAt: undefined,
      beforeMs: 2000,
      afterMs: 0,
      attackLength: 50000,
    },
  ];
  mutated.counts = { found: 1, confirmed: 0, merged: 0, needsYou: 0, notReproduced: 0, failed: 0 };

  const html = renderIndexHtml(mutated, { rootPath: ".", css: "" });
  assert.match(html, /In progress/);
  assert.match(html, /In progress src\/pending\.ts:10/);
  assert.doesNotMatch(html, /Parked .* for review/);
  assert.doesNotMatch(html, /Needs a human decision\./);
  assert.match(html, /running,/);
});

test("render treats old in-progress needs-human cases with no reasons as in progress", async () => {
  const report = await loadFixture("success");
  const mutated: NightReport = structuredClone(report);
  mutated.status = "in_progress";
  mutated.endedAt = undefined;
  mutated.cases = [
    {
      ...mutated.cases[0],
      id: "legacycase01",
      file: "src/legacy.ts",
      line: 5,
      decision: "needs-human",
      reasons: [],
      decidedAt: undefined,
    },
  ];
  const html = renderIndexHtml(mutated, { rootPath: ".", css: "" });
  assert.match(html, /In progress/);
  assert.doesNotMatch(html, /Parked .* for review/);
});

test("render shows stopped before a decision for needs-human with no reasons in a finished night", async () => {
  const report = await loadFixture("success");
  const mutated: NightReport = structuredClone(report);
  mutated.status = "error";
  mutated.cases = [
    {
      ...mutated.cases[0],
      id: "stoppedcase01",
      file: "src/stopped.ts",
      line: 9,
      decision: "needs-human",
      reasons: [],
      decidedAt: undefined,
    },
  ];
  const html = renderNightReportHtml(mutated, { rootPath: "..", css: "" });
  assert.match(html, /Stopped before a decision/);
  assert.doesNotMatch(html, /In progress<\/span>/);
});

test("timeline items are sorted by time and use case decision time", async () => {
  const report = await loadFixture("success");
  const mutated: NightReport = structuredClone(report);
  mutated.status = "success";
  mutated.startedAt = "2026-12-22T19:00:00Z";
  mutated.endedAt = "2026-12-23T01:00:00Z";
  mutated.cases = [
    { ...mutated.cases[0], id: "latecase0001", file: "src/late.ts", line: 1, decision: "merged", decidedAt: "2026-12-22T20:30:00Z", beforeMs: 1200, afterMs: 0.2 },
    { ...mutated.cases[1], id: "earlycase001", file: "src/early.ts", line: 2, decision: "merged", decidedAt: "2026-12-22T19:10:00Z", beforeMs: 900, afterMs: 0.1 },
  ];
  const html = renderIndexHtml(mutated, { rootPath: ".", css: "" });
  const early = html.indexOf("Merged src/early.ts:2");
  const late = html.indexOf("Merged src/late.ts:1");
  assert.ok(early >= 0 && late >= 0);
  assert.ok(early < late, "expected early decision before late decision in timeline");
  assert.match(html, /00:40[\s\S]*Merged src\/early\.ts:2/); // 19:10Z = 00:40 IST
  assert.match(html, /02:00[\s\S]*Merged src\/late\.ts:1/); // 20:30Z = 02:00 IST
});

test("theme.css contains required palette and font tokens", async () => {
  const themePath = path.join(import.meta.dirname, "theme.css");
  const css = await fs.readFile(themePath, "utf8");
  assert.match(css, /--accent:\s*#3651D4/);
  assert.match(css, /--sans:/);
});

test("morning card copy reflects merged-vs-failed outcome", async () => {
  const report = await loadFixture("success");
  const failedNight: NightReport = structuredClone(report);
  failedNight.counts = { found: 30, confirmed: 30, merged: 0, needsYou: 0, notReproduced: 0, failed: 30 };
  failedNight.cases = failedNight.cases.map((c) => ({
    ...c,
    decision: "failed",
    reasons: ["boom"],
  }));
  const failedHtml = renderIndexHtml(failedNight, { rootPath: ".", css: "" });
  assert.doesNotMatch(failedHtml, /Every confirmed case was merged/);
  assert.match(failedHtml, /30 case\(s\) failed/);
  assert.match(failedHtml, /Nothing is waiting for a human decision\./);
  assert.match(failedHtml, /NONE WAITING/);

  const mergedNight: NightReport = structuredClone(report);
  mergedNight.counts = { found: 2, confirmed: 2, merged: 2, needsYou: 0, notReproduced: 0, failed: 0 };
  mergedNight.cases = mergedNight.cases.slice(0, 2).map((c) => ({
    ...c,
    decision: "merged",
    reasons: [],
  }));
  const mergedHtml = renderIndexHtml(mergedNight, { rootPath: ".", css: "" });
  assert.match(mergedHtml, /Nothing needs you\. Every confirmed case was merged or closed with proof\./);
  assert.match(mergedHtml, /CLEAR 0 cases/);
});

test("theme.css gives .section-header grid-row span for wide about layout", async () => {
  const themePath = path.join(import.meta.dirname, "theme.css");
  const css = await fs.readFile(themePath, "utf8");
  assert.match(css, /\.section-header\s*\{[^}]*grid-row:\s*1\s*\/\s*span\s+30\s*;/s);
});

test("theme.css uses wrapping grid for pipeline diagram and orders main-col before rail on narrow screens", async () => {
  const themePath = path.join(import.meta.dirname, "theme.css");
  const css = await fs.readFile(themePath, "utf8");
  assert.match(css, /repeat\(auto-fit,\s*minmax\(220px,\s*1fr\)\)/);
  assert.match(css, /\.report-layout\s*>\s*\.main-col\s*\{[^}]*order:\s*1\s*;/s);
});
