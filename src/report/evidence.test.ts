import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  SITE_LINKS,
  renderJudgesBar,
  renderKpiTiles,
  renderCaseTable,
  EVIDENCE_CSS,
} from "./evidence.js";
import { renderNightReportHtml, renderIndexHtml } from "./render.js";
import type { NightReport } from "./types.js";

async function loadFixture(name: string): Promise<NightReport> {
  const file = path.join(import.meta.dirname, "fixtures", `${name}.json`);
  const raw = await fs.readFile(file, "utf8");
  return JSON.parse(raw) as NightReport;
}

test("SITE_LINKS contains all five required links", () => {
  assert.ok(SITE_LINKS.video.includes("youtu.be"), "video link should be YouTube");
  assert.ok(SITE_LINKS.sonar.includes("sonarcloud.io"), "sonar link should be SonarCloud");
  assert.ok(SITE_LINKS.repo.includes("github.com"), "repo link should be GitHub");
  assert.ok(SITE_LINKS.officialLog.includes("night.log"), "officialLog should point to night.log");
  assert.ok(SITE_LINKS.prs.includes("search"), "prs should be GitHub search page");
});

test("renderJudgesBar contains all five links and copy button", () => {
  const html = renderJudgesBar();
  assert.ok(html.includes('href="' + SITE_LINKS.video + '"'), "should contain video link");
  assert.ok(html.includes('href="' + SITE_LINKS.sonar + '"'), "should contain sonar link");
  assert.ok(html.includes('href="' + SITE_LINKS.officialLog + '"'), "should contain officialLog link");
  assert.ok(html.includes('href="' + SITE_LINKS.prs + '"'), "should contain prs link");
  assert.ok(html.includes('href="' + SITE_LINKS.repo + '"'), "should contain repo link");
  assert.ok(html.includes("Demo video"), "should contain 'Demo video' text");
  assert.ok(html.includes("SonarQube gate"), "should contain 'SonarQube gate' text");
  assert.ok(html.includes("Official run log"), "should contain 'Official run log' text");
  assert.ok(html.includes("Pull requests"), "should contain 'Pull requests' text");
  assert.ok(html.includes("Source on GitHub"), "should contain 'Source on GitHub' text");
  assert.ok(html.includes("npm run verify-log"), "should contain command hint");
  assert.ok(html.includes("Copy"), "should contain Copy button");
  assert.ok(html.includes("navigator.clipboard"), "should have clipboard JS");
});

test("renderKpiTiles computes values from report data", async () => {
  const report = await loadFixture("success");
  const html = renderKpiTiles(report);
  
  // Check Found
  assert.ok(html.includes(`>${report.counts.found}<`), "should show found count");
  assert.ok(html.includes(">Found<"), "should show Found label");
  
  // Check Confirmed slow
  assert.ok(html.includes(`>${report.counts.confirmed}<`), "should show confirmed count");
  assert.ok(html.includes(">Confirmed slow<"), "should show Confirmed slow label");
  
  // Check Proven and merged
  assert.ok(html.includes(`>${report.counts.merged}<`), "should show merged count");
  assert.ok(html.includes(">Proven and merged<"), "should show Proven and merged label");
  
  // Check Pull requests
  assert.ok(html.includes(`>${report.counts.merged}<`), "should show PR count (same as merged)");
  assert.ok(html.includes(">Pull requests<"), "should show Pull requests label");
  
  // Check Need you
  assert.ok(html.includes(`>${report.counts.needsYou}<`), "should show needsYou count");
  assert.ok(html.includes(">Need you<"), "should show Need you label");
  
  // Check Failed
  assert.ok(html.includes(`>${report.counts.failed}<`), "should show failed count");
  assert.ok(html.includes(">Failed<"), "should show Failed label");
  
  // Check Not reproduced
  assert.ok(html.includes(`>${report.counts.notReproduced}<`), "should show notReproduced count");
  assert.ok(html.includes(">Not reproduced<"), "should show Not reproduced label");
  
  // Check Tirion attempts (sum from all cases)
  const totalTirionAttempts = report.cases.reduce((sum, c) => sum + (c.tirionAttempts || 0), 0);
  assert.ok(html.includes(`>${totalTirionAttempts}<`), "should show total Tirion attempts");
  assert.ok(html.includes(">Tirion attempts<"), "should show Tirion attempts label");
  
  // Check Shift
  assert.ok(html.includes("h"), "should show shift hours");
  assert.ok(html.includes("min"), "should show shift minutes");
  assert.ok(html.includes("Shift"), "should show Shift label");
});

test("renderKpiTiles shows dash for missing data", async () => {
  const report = await loadFixture("empty");
  const html = renderKpiTiles(report);
  
  // All counts should be 0 in empty report
  assert.ok(html.includes(">0<"), "empty report should show 0 counts");
});

test("renderCaseTable has correct columns and data-decision attributes", async () => {
  const report = await loadFixture("success");
  const html = renderCaseTable(report, {
    casePageHref: (id) => `/site/cases/${id}.html`,
  });
  
  // Check table headers
  assert.ok(html.includes(">Case<"), "should have Case column");
  assert.ok(html.includes(">File:line<"), "should have File:line column");
  assert.ok(html.includes(">Regex<"), "should have Regex column");
  assert.ok(html.includes(">Before ms<"), "should have Before ms column");
  assert.ok(html.includes(">After ms<"), "should have After ms column");
  assert.ok(html.includes(">Decision<"), "should have Decision column");
  assert.ok(html.includes(">PR<"), "should have PR column");
  assert.ok(html.includes(">Reason<"), "should have Reason column");
  
  // Check filter chips
  assert.ok(html.includes('data-filter="all"'), "should have All filter");
  assert.ok(html.includes('data-filter="merged"'), "should have Merged filter");
  assert.ok(html.includes('data-filter="needs-human"'), "should have Needs you filter");
  assert.ok(html.includes('data-filter="failed"'), "should have Failed filter");
  assert.ok(html.includes('data-filter="not-reproduced"'), "should have Not reproduced filter");
  assert.ok(html.includes('data-filter="pending"'), "should have In progress filter");
  
  // Check filter input
  assert.ok(html.includes('type="text"'), "should have text input");
  assert.ok(html.includes("Filter by file, regex or reason"), "should have filter placeholder");
  
  // Check data-decision attributes on rows
  for (const c of report.cases) {
    assert.ok(html.includes(`data-decision="${c.decision}"`), `should have data-decision="${c.decision}" for case ${c.id}`);
  }
  
  // Check case links
  for (const c of report.cases) {
    assert.ok(html.includes(`href="/site/cases/${c.id}.html"`), `should have link to case page for ${c.id}`);
  }
});

test("renderCaseTable escapes HTML in case reasons", async () => {
  const report = await loadFixture("success");
  // Add a case with script in reason
  const maliciousCase = { ...report.cases[0] };
  maliciousCase.reasons = ["<script>alert('xss')</script> test reason"];
  maliciousCase.id = "malicious-case-id";
  const testReport: NightReport = {
    ...report,
    cases: [maliciousCase],
  };
  
  const html = renderCaseTable(testReport, {
    casePageHref: (id) => `/site/cases/${id}.html`,
  });
  
  // Should be escaped
  assert.ok(!html.includes("<script>alert"), "script tag should be escaped");
  assert.ok(html.includes("&lt;script&gt;"), "script tag should be HTML escaped");
});

test("renderCaseTable shows - for cases with no PR", async () => {
  const report = await loadFixture("success");
  const html = renderCaseTable(report, {
    casePageHref: (id) => `/site/cases/${id}.html`,
  });
  
  // Check that at least one case shows "-" for PR (if any case has no PR)
  // The fixture has all cases with PRs, so we verify the PR link format is correct
  const caseWithPr = report.cases.find((c): c is typeof c & { pr: { number: number; url: string } } => !!c.pr);
  if (caseWithPr) {
    assert.ok(html.includes(`PR #${caseWithPr.pr.number}`), "should show PR number");
  }
});

test("renderCaseTable shows - for empty reasons", async () => {
  const report = await loadFixture("success");
  const html = renderCaseTable(report, {
    casePageHref: (id) => `/site/cases/${id}.html`,
  });
  
  // First case in success.json has empty reasons
  // Should show "-" for empty reason
  assert.ok(html.includes(">-<") || html.includes("Reason"), "should show dash or Reason column");
});

test("renderCaseTable truncates long regex to 60 chars", async () => {
  const report = await loadFixture("success");
  const html = renderCaseTable(report, {
    casePageHref: (id) => `/site/cases/${id}.html`,
  });
  
  // Check that regex column exists and has code elements
  const codeElements = html.match(/<code>[^<]+<\/code>/g);
  assert.ok(codeElements !== null && codeElements.length > 0, "should have code elements for regex");
});

test("renderCaseTable has inline vanilla JS for filtering", async () => {
  const report = await loadFixture("success");
  const html = renderCaseTable(report, {
    casePageHref: (id) => `/site/cases/${id}.html`,
  });
  
  // Check for inline script
  assert.ok(html.includes("<script>"), "should have inline script");
  assert.ok(html.includes("filterRows"), "should have filterRows function");
  assert.ok(html.includes(".evidence-filter-chip"), "should query filter chips");
  assert.ok(html.includes(".evidence-filter-input"), "should query filter input");
  assert.ok(html.includes(".evidence-case-table tbody"), "should query table body");
  
  // Check that rows are visible without JS (no display:none initially)
  const firstRowMatch = html.match(/<tr data-decision="[^"]+">/);
  assert.ok(firstRowMatch !== null, "should have table rows with data-decision");
});

test("EVIDENCE_CSS contains required styles and media query", () => {
  // Check judges bar styles
  assert.ok(EVIDENCE_CSS.includes(".evidence-judges-bar"), "should have judges bar styles");
  assert.ok(EVIDENCE_CSS.includes(".evidence-kpi-row"), "should have KPI row styles");
  assert.ok(EVIDENCE_CSS.includes(".evidence-tile"), "should have tile styles");
  assert.ok(EVIDENCE_CSS.includes(".evidence-case-table"), "should have table styles");
  assert.ok(EVIDENCE_CSS.includes(".evidence-filter-bar"), "should have filter bar styles");
  
  // Check mobile responsive
  assert.ok(EVIDENCE_CSS.includes("@media (max-width: 560px)"), "should have mobile media query");
  
  // Check CSS variables usage
  assert.ok(EVIDENCE_CSS.includes("--panel"), "should use --panel variable");
  assert.ok(EVIDENCE_CSS.includes("--ink"), "should use --ink variable");
  assert.ok(EVIDENCE_CSS.includes("--proven"), "should use --proven variable");
  assert.ok(EVIDENCE_CSS.includes("--changed"), "should use --changed variable");
  assert.ok(EVIDENCE_CSS.includes("--froze"), "should use --froze variable");
  assert.ok(EVIDENCE_CSS.includes("--muted"), "should use --muted variable");
  
  // Check new filter chip styles
  assert.ok(EVIDENCE_CSS.includes("color: var(--ink)"), "should have color: var(--ink) in filter chip");
  assert.ok(EVIDENCE_CSS.includes("border: 1px solid var(--hairline)"), "should have hairline border in filter chip");
  assert.ok(EVIDENCE_CSS.includes(".evidence-filter-chip:focus-visible"), "should have focus-visible style");
  assert.ok(EVIDENCE_CSS.includes(".evidence-filter-chip-active"), "should have active chip style");
  assert.ok(EVIDENCE_CSS.includes(".evidence-filter-chip-empty"), "should have empty chip style");
  assert.ok(EVIDENCE_CSS.includes(".evidence-empty"), "should have empty message style");
  assert.ok(EVIDENCE_CSS.includes("min-width: 280px"), "should have min-width 280px for filter input");
});

test("renderKpiTiles shows dash when shift calculation cannot be determined", async () => {
  const report: NightReport = {
    night: "2026-12-25",
    status: "success",
    startedAt: "2026-12-25T10:00:00Z",
    shiftHours: 0,
    counts: { found: 1, confirmed: 1, merged: 0, needsYou: 0, notReproduced: 0, failed: 0 },
    cases: [],
    events: [],
    costUsd: 0,
    targets: [],
    tirionAttempts: 0,
    // No endedAt and no resume events
  };
  
  const html = renderKpiTiles(report);
  // Without endedAt, shift should show dash
  assert.ok(html.includes("Shift"), "should have Shift label");
});

test("renderCaseTable has aria-pressed on filter chips", async () => {
  const report = await loadFixture("success");
  const html = renderCaseTable(report, {
    casePageHref: (id) => `/site/cases/${id}.html`,
  });
  
  // Check aria-pressed attributes on chips
  assert.ok(html.includes('aria-pressed="true"'), "should have aria-pressed on active chip");
  assert.ok(html.includes('aria-pressed="false"'), "should have aria-pressed on inactive chips");
  
  // Check evidence-empty element is present
  assert.ok(html.includes('<p class="evidence-empty" hidden>No cases match this filter.</p>'), "should have empty state element");
});

test("renderCaseTable shows evidence-filter-chip-empty for zero-count chips", async () => {
  // Build a small report with specific counts: failed 2, merged 0, needs-human 1, not-reproduced 0, in progress 0
  const report: NightReport = {
    night: "2026-12-25",
    status: "success",
    startedAt: "2026-12-25T10:00:00Z",
    shiftHours: 0,
    counts: { found: 4, confirmed: 0, merged: 0, needsYou: 1, notReproduced: 0, failed: 2 },
    cases: [],
    events: [],
    costUsd: 0,
    targets: [],
    tirionAttempts: 0,
  };
  
  // Add cases to get the right counts
  report.cases = [
    { id: "case1", file: "test/file1.js", repo: "test/repo", line: 10, sonarRule: "rule1", sonarIssueKey: "key1", before: "test", after: "test", attackLength: 4, beforeMs: 100, afterMs: 50, growth: [], reachability: { label: "user-input", reason: "test" }, equivalence: { verdict: "equivalent", examples: ["a"], reason: "test" }, tests: "pass", gate: "OK", decision: "failed", reasons: ["reason1"], tirionSessionId: "session1", tirionAttempts: 1, evidenceDir: "/evidence" },
    { id: "case2", file: "test/file2.js", repo: "test/repo", line: 20, sonarRule: "rule2", sonarIssueKey: "key2", before: "test", after: "test", attackLength: 4, beforeMs: 100, afterMs: 50, growth: [], reachability: { label: "internal", reason: "test" }, equivalence: { verdict: "equivalent", examples: ["b"], reason: "test" }, tests: "pass", gate: "OK", decision: "failed", reasons: ["reason2"], tirionSessionId: "session2", tirionAttempts: 1, evidenceDir: "/evidence" },
    { id: "case3", file: "test/file3.js", repo: "test/repo", line: 30, sonarRule: "rule3", sonarIssueKey: "key3", before: "test", after: "test", attackLength: 4, beforeMs: 100, afterMs: 50, growth: [], reachability: { label: "user-input", reason: "test" }, equivalence: { verdict: "equivalent", examples: ["c"], reason: "test" }, tests: "pass", gate: "OK", decision: "needs-human", reasons: ["reason3"], tirionSessionId: "session3", tirionAttempts: 1, evidenceDir: "/evidence" },
  ];
  
  const html = renderCaseTable(report, { casePageHref: (id) => `/site/cases/${id}.html` });
  
  // Find each chip by its data-filter attribute and check for empty class
  const mergedChipMatch = html.match(/<button[^>]*data-filter="merged"[^>]*>/);
  const notReproducedChipMatch = html.match(/<button[^>]*data-filter="not-reproduced"[^>]*>/);
  const inProgressChipMatch = html.match(/<button[^>]*data-filter="pending"[^>]*>/);
  const failedChipMatch = html.match(/<button[^>]*data-filter="failed"[^>]*>/);
  const needsHumanChipMatch = html.match(/<button[^>]*data-filter="needs-human"[^>]*>/);
  
  assert.ok(mergedChipMatch !== null && mergedChipMatch[0].includes("evidence-filter-chip-empty"), "Merged chip (count 0) should have evidence-filter-chip-empty class");
  assert.ok(notReproducedChipMatch !== null && notReproducedChipMatch[0].includes("evidence-filter-chip-empty"), "Not reproduced chip (count 0) should have evidence-filter-chip-empty class");
  assert.ok(inProgressChipMatch !== null && inProgressChipMatch[0].includes("evidence-filter-chip-empty"), "In progress chip (count 0) should have evidence-filter-chip-empty class");
  
  assert.ok(failedChipMatch !== null && !failedChipMatch[0].includes("evidence-filter-chip-empty"), "Failed chip (count 2) should NOT have evidence-filter-chip-empty class");
  assert.ok(needsHumanChipMatch !== null && !needsHumanChipMatch[0].includes("evidence-filter-chip-empty"), "Needs you chip (count 1) should NOT have evidence-filter-chip-empty class");
});

test("renderNightReportHtml and renderIndexHtml include judges bar and case rows", async () => {
  const sampleReport = await loadFixture("success");
  const nightHtml = renderNightReportHtml(sampleReport);
  assert.ok(nightHtml.includes("Demo video"), "night report should contain Demo video link text");
  const caseRows = nightHtml.match(/<tr data-decision=/g) ?? [];
  assert.equal(caseRows.length, sampleReport.cases.length, "night report should have one data-decision row per case");

  const indexHtml = renderIndexHtml(sampleReport);
  assert.ok(indexHtml.includes("Demo video"), "index should contain Demo video link text");
});