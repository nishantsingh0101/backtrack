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
  renderReportMarkdown,
} from "./render.js";
import { writeMorningReport, writeSite } from "./site.js";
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
  assert.match(html, /class="kpi-delta">-> 0\.2 ms/);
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
  assert.match(index, /One 34-character email froze a server for 5 s/);
  assert.match(index, /Regex Autopsy/);

  const nights = renderNightsIndexHtml([
    { night: "2026-12-23", status: "success", headline: "Last night: 8 regexes found, 4 merged with proof, 2 need you." },
  ], { rootPath: "..", css: "" });
  assert.match(nights, /Night reports/);
  assert.match(nights, /2026-12-23/);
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

  const needsSection = html.match(/id="needs-you">([\s\S]*?)<div class="section" id="failed">/);
  assert.ok(needsSection);
  const needsCards = needsSection[1].match(/class="case-card"/g) ?? [];
  assert.equal(needsCards.length, report.counts.needsYou);
  assert.match(html, /Last night: 8 regexes found, 4 merged with proof, 2 need you\./);
  assert.match(needsSection[1], /id="case-7ab22d91ce44"/);
  assert.match(needsSection[1], /id="case-d55e22bb00a1"/);
  assert.doesNotMatch(needsSection[1], /id="case-f00aa11bb22c"/);

  const failedSection = html.match(/id="failed">([\s\S]*?)<div class="section" id="worst-freeze">/);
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

test("writeMorningReport and writeSite produce files", async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "backtrack-report-"));
  const nightDir = path.join(tmp, "runs", "2026-12-23");
  await fs.mkdir(nightDir, { recursive: true });
  const report = await loadFixture("success");
  await fs.writeFile(path.join(nightDir, "report.json"), JSON.stringify(report, null, 2));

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

  assert.match(indexHtml, /One 34-character email froze a server/);
  assert.match(nightHtml, /Regex Autopsy/);
  assert.match(caseHtml, /Case file/);
  assert.match(aboutHtml, /A security night shift for dangerous regexes/);
  assert.match(archiveHtml, /Night reports/);
});
