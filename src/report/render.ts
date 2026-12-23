import type { NightReport, ReportCase, ReportCounts, ReportEvent } from "./types.js";
import { renderFreezeMeter, renderFreezeMeterForReport } from "./freeze-meter.js";
import { renderGrowthCurve } from "./growth-curve.js";

export interface RenderOptions {
  /**
   * Path prefix from the generated page to the site root, e.g. "." or "..".
   * Used for internal links.
   */
  rootPath?: string;
  /**
   * A short label shown in the top strip on the index page.
   */
  topStrip?: boolean;
  /**
   * Inline CSS text to embed. If omitted a minimal fallback is used.
   */
  css?: string;
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function root(options: RenderOptions): string {
  const value = options.rootPath ?? ".";
  return value === "" ? "." : value;
}

function formatIsoUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  return d.toISOString().replace(".000Z", "Z").replace("T", " ").replace("Z", " UTC");
}

function formatIsoIst(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  // IST is UTC+05:30
  const istMs = d.getTime() + (5 * 60 + 30) * 60 * 1000;
  const ist = new Date(istMs);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())} ${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:${pad(ist.getUTCSeconds())} IST`;
}

function formatIstShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  const istMs = d.getTime() + (5 * 60 + 30) * 60 * 1000;
  const ist = new Date(istMs);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())} IST`;
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return "0 ms";
  }
  if (ms >= 1000) {
    const s = ms / 1000;
    const label = s >= 10 ? s.toFixed(0) : s.toFixed(1).replace(/\.0$/, "");
    return `${label} s`;
  }
  if (ms >= 10) {
    return `${Math.round(ms)} ms`;
  }
  if (ms >= 1) {
    return `${ms.toFixed(1).replace(/\.0$/, "")} ms`;
  }
  return `${ms.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")} ms`;
}

function formatWorstFreeze(report: NightReport): string {
  if (!report.worst) {
    return "n/a";
  }
  return `${formatMs(report.worst.beforeMs)} -> ${formatMs(report.worst.afterMs)}`;
}

function caseCounts(report: NightReport): ReportCounts {
  const found = report.cases.length;
  let merged = 0;
  let needsYou = 0;
  let failed = 0;
  let notReproduced = 0;
  for (const reportCase of report.cases) {
    if (reportCase.decision === "merged") {
      merged += 1;
    } else if (reportCase.decision === "needs-human") {
      needsYou += 1;
    } else if (reportCase.decision === "failed") {
      failed += 1;
    } else if (reportCase.decision === "not-reproduced") {
      notReproduced += 1;
    }
  }
  return {
    found,
    confirmed: found - notReproduced,
    merged,
    needsYou,
    notReproduced,
    failed,
  };
}

function caseFileLabel(reportCase: ReportCase): string {
  return `${reportCase.file}:${reportCase.line}`;
}

function decisionSignal(decision: ReportCase["decision"]): { label: string; cls: string } {
  switch (decision) {
    case "merged":
      return { label: "PROVEN", cls: "signal-proven" };
    case "needs-human":
      return { label: "NEEDS YOU", cls: "signal-changed" };
    case "failed":
      return { label: "FROZE", cls: "signal-froze" };
    case "not-reproduced":
      return { label: "UNPROVEN", cls: "signal-unproven" };
    default:
      return { label: "UNPROVEN", cls: "signal-unproven" };
  }
}

function statusLabel(status: NightReport["status"]): string {
  switch (status) {
    case "in_progress":
      return "IN PROGRESS";
    case "error":
      return "ERROR";
    case "permission":
      return "PERMISSION";
    case "empty":
      return "QUIET NIGHT";
    case "success":
      return "COMPLETE";
    default:
      return String(status).toUpperCase();
  }
}

function headline(report: NightReport): string {
  const c = caseCounts(report);
  if (report.status === "empty") {
    const targets = report.targets.map((t) => t.repo).join(", ");
    return `Quiet night. SonarQube flagged no new regexes on ${targets || "the configured targets"}.`;
  }
  if (report.status === "in_progress") {
    return `Night shift in progress: ${c.confirmed} dangerous regexes confirmed so far, ${c.merged} merged with proof, ${c.needsYou} need you.`;
  }
  if (report.status === "error") {
    return `Night shift stopped: ${c.merged} merged with proof before the error, ${c.needsYou} still need you.`;
  }
  if (report.status === "permission") {
    return `Night shift could not start: a required permission is missing.`;
  }
  return `Last night: ${c.found} regexes found, ${c.merged} merged with proof, ${c.needsYou} need you.`;
}

function personalityLine(report: NightReport): string | null {
  if (report.worst && report.worst.beforeMs >= 1000) {
    const secs = report.worst.beforeMs / 1000;
    const label = secs >= 10 ? secs.toFixed(0) : secs.toFixed(1).replace(/\.0$/, "");
    return `Tonight's slowest regex took ${label} s to say no.`;
  }
  return null;
}

function navLinks(options: RenderOptions): string {
  const r = root(options);
  return `<nav class="nav" aria-label="Site">
  <a href="${r}/index.html">Latest night</a>
  <a href="${r}/nights/index.html">Archive</a>
  <a href="${r}/about.html">About</a>
</nav>`;
}

function pageShell(opts: {
  title: string;
  description: string;
  options: RenderOptions;
  body: string;
  canonicalPath?: string;
}): string {
  const css = opts.options.css ?? "";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(opts.title)}</title>
  <meta name="description" content="${esc(opts.description)}">
  <style>
${css}
  </style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to report</a>
  <div class="page">
${opts.body}
  </div>
</body>
</html>`;
}

function renderTopStrip(): string {
  return `<div class="top-strip">
  <p>One 34-character email froze a server for 5 s (zod, CVE-2023-4316). Backtrack fixes regexes like it overnight.</p>
</div>`;
}

function renderStatusLine(report: NightReport): string {
  const started = formatIsoUtc(report.startedAt);
  const startedIst = formatIsoIst(report.startedAt);
  const ended = report.endedAt ? formatIsoUtc(report.endedAt) : null;
  const endedIst = report.endedAt ? formatIsoIst(report.endedAt) : null;
  let timeNote = `Started <time datetime="${esc(report.startedAt)}" title="${esc(startedIst)}">${esc(started)}</time>`;
  if (ended && report.endedAt) {
    timeNote += ` to <time datetime="${esc(report.endedAt)}" title="${esc(endedIst ?? "")}">${esc(ended)}</time>`;
  }
  if (report.status === "in_progress") {
    timeNote = `IN PROGRESS since <time datetime="${esc(report.startedAt)}" title="${esc(startedIst)}">${esc(formatIstShort(report.startedAt))}</time> (${esc(started)})`;
  }
  return `<div class="status-line">
  <span class="status-badge status-${esc(report.status)}">${esc(statusLabel(report.status))}</span>
  <span>${timeNote}</span>
  <span>Shift length: <span class="num">${esc(String(report.shiftHours))}</span> hours</span>
</div>`;
}
function renderMetricStrip(report: NightReport): string {
  const c = caseCounts(report);
  return `<ul class="metric-strip" aria-label="Night counts">
  <li><strong>${c.found}</strong> found</li>
  <li><strong>${c.confirmed}</strong> confirmed</li>
  <li><strong>${c.merged}</strong> merged</li>
  <li><strong>${c.needsYou}</strong> need you</li>
  <li><strong>${c.notReproduced}</strong> not reproduced</li>
  <li><strong>${c.failed}</strong> failed</li>
</ul>`;
}

function renderKpiBand(report: NightReport): string {
  const c = caseCounts(report);
  const worst = report.worst;
  const worstValue = worst
    ? `<span class="kpi-value">${esc(formatMs(worst.beforeMs))}</span>
    <span class="kpi-delta">-> ${esc(formatMs(worst.afterMs))}</span>`
    : `<span class="kpi-value">n/a</span>`;
  return `<div class="kpi-band" aria-label="Key numbers">
  <div class="kpi">
    <span class="kpi-value">${c.found}</span>
    <span class="kpi-label">Found</span>
  </div>
  <div class="kpi">
    <span class="kpi-value">${c.merged}</span>
    <span class="kpi-label">Merged with proof</span>
  </div>
  <div class="kpi">
    <span class="kpi-value">${c.needsYou}</span>
    <span class="kpi-label">Need you</span>
  </div>
  <div class="kpi">
    ${worstValue}
    <span class="kpi-label">Worst freeze</span>
  </div>
</div>`;
}

function renderTargets(report: NightReport): string {
  if (report.targets.length === 0) {
    return `<div class="rail-block">
  <span class="rail-label">Targets</span>
  <div class="rail-value">None configured</div>
</div>`;
  }
  const items = report.targets
    .map((t) => `<li><code>${esc(t.repo)}</code></li>`)
    .join("\n      ");
  return `<div class="rail-block">
  <span class="rail-label">Targets</span>
  <ul class="rail-numbers" style="display:block;">
      ${items}
  </ul>
</div>`;
}

function renderWorst(report: NightReport): string {
  if (!report.worst) {
    return "";
  }
  const w = report.worst;
  const ratio = w.afterMs > 0 ? (w.beforeMs / w.afterMs) : 0;
  const ratioNote = ratio > 0 ? ` (${esc(formatMs(w.beforeMs))} to ${esc(formatMs(w.afterMs))})` : "";
  return `<div class="section" id="worst-freeze">
  <div class="section-header">
    <p class="kicker">The night's worst regex</p>
    <h2>A ${w.inputLength}-character input froze it for ${esc(formatMs(w.beforeMs))}, now ${esc(formatMs(w.afterMs))}</h2>
    <p class="section-note">Case <a href="#case-${esc(w.caseId)}"><code>${esc(w.caseId)}</code></a>${ratioNote}. The Freeze Meter below shows the distance.</p>
  </div>
</div>`;
}

function diffSpan(before: string, after: string): { prefix: string; beforeMid: string; afterMid: string; suffix: string } {
  let prefixLen = 0;
  const maxPrefix = Math.min(before.length, after.length);
  while (prefixLen < maxPrefix && before[prefixLen] === after[prefixLen]) {
    prefixLen += 1;
  }
  let suffixLen = 0;
  const maxSuffix = Math.min(before.length - prefixLen, after.length - prefixLen);
  while (
    suffixLen < maxSuffix &&
    before[before.length - 1 - suffixLen] === after[after.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }
  return {
    prefix: before.slice(0, prefixLen),
    beforeMid: before.slice(prefixLen, before.length - suffixLen),
    afterMid: after.slice(prefixLen, after.length - suffixLen),
    suffix: before.slice(before.length - suffixLen),
  };
}

function renderRegexWithChange(prefix: string, mid: string, suffix: string): string {
  return `<code>${esc(prefix)}<span class="regex-changed">${esc(mid)}</span>${esc(suffix)}</code>`;
}

function renderRegexBlock(reportCase: ReportCase): string {
  const before = reportCase.before || "(not captured)";
  const after = reportCase.after || "(no rewrite produced)";
  const diff = diffSpan(before, after);
  const hasChange = diff.beforeMid.length > 0 || diff.afterMid.length > 0;
  const beforeCode = hasChange
    ? renderRegexWithChange(diff.prefix, diff.beforeMid, diff.suffix)
    : `<code>${esc(before)}</code>`;
  const afterCode = hasChange
    ? renderRegexWithChange(diff.prefix, diff.afterMid, diff.suffix)
    : `<code>${esc(after)}</code>`;
  return `<div class="regex-block" aria-label="Regex before and after">
  <span class="regex-line regex-before"><span class="regex-label">Before</span> ${beforeCode}</span>
  <span class="regex-line regex-after"><span class="regex-label">After</span> ${afterCode}</span>
</div>`;
}

function renderCaseEvidenceLinks(reportCase: ReportCase, options: RenderOptions): string {
  const r = root(options);
  const links: string[] = [];
  links.push(`<p><a href="${r}/cases/${encodeURIComponent(reportCase.id)}.html">Case file</a></p>`);
  if (reportCase.pr) {
    links.push(`<p>Pull request: <a href="${esc(reportCase.pr.url)}">PR #${reportCase.pr.number}</a></p>`);
  } else {
    links.push(`<p>Pull request: none.</p>`);
  }
  if (reportCase.evidenceDir) {
    links.push(`<p>Evidence directory: <code>${esc(reportCase.evidenceDir)}</code></p>`);
  }
  if (reportCase.sonarIssueKey) {
    links.push(`<p>SonarQube issue: <code>${esc(reportCase.sonarIssueKey)}</code></p>`);
  }
  return `<details class="evidence">
  <summary>Evidence</summary>
  <div class="evidence-body">
    ${links.join("\n    ")}
  </div>
</details>`;
}

function verdictWord(decision: ReportCase["decision"]): { label: string; cls: string } {
  switch (decision) {
    case "merged":
      return { label: "PROVEN", cls: "proven" };
    case "needs-human":
      return { label: "NEEDS YOU", cls: "needs-you" };
    case "failed":
      return { label: "FAILED", cls: "failed" };
    case "not-reproduced":
      return { label: "UNPROVEN", cls: "unproven" };
    default:
      return { label: "UNPROVEN", cls: "unproven" };
  }
}

function renderCaseRow(reportCase: ReportCase, options: RenderOptions): string {
  const verdict = verdictWord(reportCase.decision);
  const needsAttention = reportCase.decision === "needs-human" || reportCase.decision === "failed";
  const whyLabel = reportCase.decision === "failed" ? "Why it failed" : "Why it needs you";
  const why = needsAttention && reportCase.reasons.length > 0
    ? `<p class="case-why"><strong>${whyLabel}:</strong> ${esc(reportCase.reasons.join("; "))}</p>`
    : "";
  const diffExamples = reportCase.equivalence.examples.length > 0
    ? `<div class="fact">
      <span class="fact-label">Example inputs</span>
      <div class="fact-value">
        <ul class="example-chips">
          ${reportCase.equivalence.examples.map((e) => `<li><span class="example-chip">"${esc(e)}"</span></li>`).join("\n          ")}
        </ul>
      </div>
    </div>`
    : "";

  const prValue = reportCase.pr
    ? `<a href="${esc(reportCase.pr.url)}">PR #${reportCase.pr.number}</a>`
    : "none";
  const sessionValue = reportCase.tirionSessionId
    ? `${reportCase.tirionSessionId} (${reportCase.tirionAttempts} attempt${reportCase.tirionAttempts === 1 ? "" : "s"})`
    : "n/a";

  return `<article class="case-card" id="case-${esc(reportCase.id)}">
  <div class="case-card-head">
    <div>
      <p class="case-file"><code>${esc(caseFileLabel(reportCase))}</code><span class="case-repo">${esc(reportCase.repo)}</span></p>
    </div>
    <span class="verdict ${verdict.cls}">${verdict.label}</span>
  </div>
  ${renderRegexBlock(reportCase)}
  <div class="fact-grid" aria-label="Case facts">
    <div class="fact"><span class="fact-label">Freeze before</span><span class="fact-value mono">${esc(formatMs(reportCase.beforeMs))}</span></div>
    <div class="fact"><span class="fact-label">After</span><span class="fact-value mono">${esc(formatMs(reportCase.afterMs))}</span></div>
    <div class="fact"><span class="fact-label">Attack length</span><span class="fact-value mono">${reportCase.attackLength}</span></div>
    <div class="fact"><span class="fact-label">Equivalence</span><span class="fact-value mono">${esc(reportCase.equivalence.verdict)}</span></div>
    <div class="fact"><span class="fact-label">Tests</span><span class="fact-value mono">${esc(reportCase.tests)}</span></div>
    <div class="fact"><span class="fact-label">SonarQube gate</span><span class="fact-value mono">${esc(reportCase.gate)}</span></div>
    <div class="fact"><span class="fact-label">Pull request</span><span class="fact-value">${prValue}</span></div>
    <div class="fact"><span class="fact-label">Tirion session</span><span class="fact-value mono">${esc(sessionValue)}</span></div>
    ${diffExamples}
  </div>
  ${why}
  ${reportCase.equivalence.reason ? `<p class="case-meta"><strong>Equivalence note:</strong> ${esc(reportCase.equivalence.reason)}</p>` : ""}
  ${renderCaseEvidenceLinks(reportCase, options)}
</article>`;
}

function renderNeedsYou(report: NightReport, options: RenderOptions): string {
  const needs = report.cases.filter((c) => c.decision === "needs-human");
  if (needs.length === 0) {
    return `<div class="section" id="needs-you">
  <div class="section-header">
    <p class="kicker">Needs you</p>
    <h2>Nothing needs you</h2>
    <p class="section-note">No confirmed case is waiting for a human decision.</p>
  </div>
</div>`;
  }
  return `<div class="section" id="needs-you">
  <div class="section-header">
    <p class="kicker">Needs you</p>
    <h2>${needs.length} case${needs.length === 1 ? "" : "s"} parked for a human decision</h2>
    <p class="section-note">Each case below includes why it was parked, what the rewrite would change, and the evidence links.</p>
  </div>
  <div class="case-list">
    ${needs.map((c) => renderCaseRow(c, options)).join("\n    ")}
  </div>
</div>`;
}

function renderFailed(report: NightReport, options: RenderOptions): string {
  const failed = report.cases.filter((c) => c.decision === "failed");
  if (failed.length === 0) {
    return "";
  }
  return `<div class="section" id="failed">
  <div class="section-header">
    <p class="kicker">Failed</p>
    <h2>${failed.length} case${failed.length === 1 ? "" : "s"} failed</h2>
    <p class="section-note">These cases could not be completed automatically. The failure reason is shown for each case.</p>
  </div>
  <div class="case-list">
    ${failed.map((c) => renderCaseRow(c, options)).join("\n    ")}
  </div>
</div>`;
}

function renderMerged(report: NightReport, options: RenderOptions): string {
  const merged = report.cases.filter((c) => c.decision === "merged");
  if (merged.length === 0) {
    return `<div class="section" id="merged">
  <div class="section-header">
    <p class="kicker">Merged with proof</p>
    <h2>No merges this night</h2>
    <p class="section-note">No case met the merge bar: fixed attack, equivalent behavior, tests pass, SonarQube gate OK.</p>
  </div>
</div>`;
  }
  return `<div class="section" id="merged">
  <div class="section-header">
    <p class="kicker">Merged with proof</p>
    <h2>${merged.length} fix${merged.length === 1 ? "" : "es"} merged after proof</h2>
    <p class="section-note">Each fix was checked for a real slowdown, a safe rewrite, equivalent behavior, passing tests, and a clean SonarQube gate.</p>
  </div>
  <div class="case-list">
    ${merged.map((c) => renderCaseRow(c, options)).join("\n    ")}
  </div>
</div>`;
}
function renderFreezeMeterSection(report: NightReport): string {
  const meterCases = report.cases.filter((c) => c.decision !== "not-reproduced" && (c.beforeMs > 0 || c.afterMs > 0));
  if (meterCases.length === 0) {
    return "";
  }
  return `<div class="section" id="freeze-meter">
  <div class="section-header">
    <p class="kicker">Freeze Meter</p>
    <h2>Distance, not just numbers</h2>
    <p class="section-note">Each row is one case. The red tick is the freeze time before the fix, the green tick is after. The axis is logarithmic from 0.01 ms to 10 s.</p>
  </div>
  <p class="meter-legend"><span class="signal signal-froze">FROZE</span> = before. <span class="signal signal-proven">PROVEN</span> = after. A longer hairline means a bigger drop.</p>
  <div class="meter-wrap">
    ${renderFreezeMeter(meterCases, { title: `Freeze Meter for ${report.night}` })}
  </div>
</div>`;
}

function renderEvents(report: NightReport): string {
  const interesting = report.events.filter((e) => e.kind === "failure" || e.kind === "retry");
  if (interesting.length === 0) {
    return `<div class="section" id="what-went-wrong">
  <div class="section-header">
    <p class="kicker">What went wrong</p>
    <h2>No failures recorded</h2>
    <p class="section-note">No failure or retry events were recorded this night.</p>
  </div>
</div>`;
  }
  const rows = interesting.map((event) => renderEventRow(event)).join("\n    ");
  return `<div class="section" id="what-went-wrong">
  <div class="section-header">
    <p class="kicker">What went wrong</p>
    <h2>Failures and retries</h2>
    <p class="section-note">Only failure and retry events are shown here.</p>
  </div>
  <ul class="log-list">
    ${rows}
  </ul>
</div>`;
}

function renderEventRow(event: ReportEvent): string {
  const utc = formatIsoUtc(event.at);
  const ist = formatIsoIst(event.at);
  const casePart = event.caseId ? ` <span class="mono">(case ${esc(event.caseId)})</span>` : "";
  const resumeClass = event.kind === "resumed" ? " is-resume" : "";
  return `<li class="log-row${resumeClass}">
  <div class="log-time"><time datetime="${esc(event.at)}" title="${esc(utc)}">${esc(ist)}</time></div>
  <div class="log-kind-wrap"><span class="event-kind">${esc(event.kind)}</span></div>
  <div class="log-body">${esc(event.text)}${casePart}</div>
</li>`;
}

function renderCrashResume(report: NightReport): string {
  const interesting = report.events.filter((e) => e.kind === "crash" || e.kind === "resumed");
  if (interesting.length === 0) {
    return `<div class="section" id="crash-resume">
  <div class="section-header">
    <p class="kicker">Crash and resume</p>
    <h2>No crashes, no resumes</h2>
    <p class="section-note">The night finished without a recorded crash or resume event.</p>
  </div>
</div>`;
  }
  return `<div class="section" id="crash-resume">
  <div class="section-header">
    <p class="kicker">Crash and resume</p>
    <h2>Recovery events</h2>
    <p class="section-note">When a worker crashed, the durable journal resumed from the last completed step. No step was repeated.</p>
  </div>
  <ul class="log-list">
    ${interesting.map((event) => renderEventRow(event)).join("\n    ")}
  </ul>
</div>`;
}

function renderNumbers(report: NightReport): string {
  const c = caseCounts(report);
  const cost = report.costUsd > 0 ? `$${report.costUsd.toFixed(2)}` : "n/a";
  return `<div class="section" id="numbers">
  <div class="section-header">
    <p class="kicker">Numbers</p>
    <h2>The night in numbers</h2>
  </div>
  <ul class="numbers-grid">
    <li class="number-card"><span class="number-value">${esc(String(report.shiftHours))}</span><span class="number-label">Shift length (hours)</span></li>
    <li class="number-card"><span class="number-value">${c.found}</span><span class="number-label">Regexes found</span></li>
    <li class="number-card"><span class="number-value">${c.confirmed}</span><span class="number-label">Confirmed dangerous</span></li>
    <li class="number-card"><span class="number-value">${c.merged}</span><span class="number-label">Merged with proof</span></li>
    <li class="number-card"><span class="number-value">${c.needsYou}</span><span class="number-label">Need you</span></li>
    <li class="number-card"><span class="number-value">${c.notReproduced}</span><span class="number-label">Not reproduced</span></li>
    <li class="number-card"><span class="number-value">${c.failed}</span><span class="number-label">Failed</span></li>
    <li class="number-card"><span class="number-value">${esc(cost)}</span><span class="number-label">Model cost (if known)</span></li>
  </ul>
</div>`;
}

function renderEmptyState(report: NightReport): string {
  const targets = report.targets.map((t) => t.repo).join(", ") || "the configured targets";
  return `<div class="section">
  <div class="section-header">
    <p class="kicker">Quiet night</p>
    <h2>Quiet night. SonarQube flagged no new regexes on ${esc(targets)}.</h2>
  </div>
  <div class="empty-state">
    <p>No S5852 or S8786 findings needed action. The next shift runs on the configured nightly schedule (<code>backtrack run --until 07:00</code>).</p>
  </div>
</div>`;
}

function renderErrorState(report: NightReport): string {
  const err = report.error;
  const agent = err?.agent ?? "unknown";
  const message = err?.message ?? "The run stopped before the report was completed.";
  const resume = err?.resumeCommand ?? "backtrack run --until 07:00";
  const lastEvent = report.events.length > 0 ? report.events[report.events.length - 1] : undefined;
  return `<div class="section">
  <div class="section-header">
    <p class="kicker">Error</p>
    <h2>The night stopped early</h2>
    <p class="section-note">Backtrack records every completed step in a durable journal. Resume continues from the last safe point without repeating work.</p>
  </div>
  <div class="error-state">
    <p><span class="signal signal-froze">STOPPED</span> Agent <code>${esc(agent)}</code>: ${esc(message)}</p>
    ${lastEvent ? `<p>Last event: <span class="mono">${esc(formatIsoUtc(lastEvent.at))}</span> - ${esc(lastEvent.text)}</p>` : ""}
    <p>Resume with:</p>
    <pre class="command-block"><code>${esc(resume)}</code></pre>
  </div>
</div>`;
}

function renderPermissionState(report: NightReport): string {
  const perm = report.permission;
  const agent = perm?.agent ?? "unknown";
  const missing = perm?.missing ?? "required configuration";
  const fix = perm?.fix ?? "Set the missing value and run again.";
  return `<div class="section">
  <div class="section-header">
    <p class="kicker">Permission needed</p>
    <h2>Backtrack could not start this step</h2>
    <p class="section-note">No code was changed. Once the missing permission is set, the same command can run again.</p>
  </div>
  <div class="permission-state">
    <p><span class="signal signal-changed">BLOCKED</span> Agent <code>${esc(agent)}</code> is missing <code>${esc(missing)}</code>.</p>
    <p>Fix: ${esc(fix)}</p>
  </div>
</div>`;
}
function renderRail(report: NightReport): string {
  const c = caseCounts(report);
  const worst = report.worst
    ? `${formatMs(report.worst.beforeMs)} -> ${formatMs(report.worst.afterMs)}`
    : "n/a";
  const startedIst = formatIsoIst(report.startedAt);
  const endedIst = report.endedAt ? formatIsoIst(report.endedAt) : "in progress";
  const shift = `${report.shiftHours} hours`;
  const hasFailed = report.cases.some((c) => c.decision === "failed");
  return `<aside class="rail" aria-label="Night summary">
  <div class="rail-block rail-block-meta">
    <p class="rail-label">Night</p>
    <p class="rail-date">${esc(report.night)}</p>
    <p><span class="status-badge status-${esc(report.status)}">${esc(statusLabel(report.status))}</span></p>
  </div>
  <div class="rail-block rail-block-meta">
    <p class="rail-label">Shift (IST)</p>
    <p class="rail-value">${esc(startedIst)}</p>
    <p class="rail-value">to ${esc(endedIst)}</p>
    <p class="rail-value" style="margin-top:8px; color:var(--ink-secondary); font-family:var(--sans);">Length: <span class="num">${esc(shift)}</span></p>
  </div>
  <div class="rail-block">
    <p class="rail-label">Numbers</p>
    <ul class="rail-numbers">
      <li><span>Found</span><span class="num">${c.found}</span></li>
      <li><span>Merged</span><span class="num">${c.merged}</span></li>
      <li><span>Need you</span><span class="num">${c.needsYou}</span></li>
      <li><span>Worst freeze</span><span class="num">${esc(worst)}</span></li>
    </ul>
  </div>
  ${renderTargets(report)}
  <div class="rail-block">
    <p class="rail-label">On this page</p>
    <ul class="rail-nav">
      <li><a href="#needs-you">Needs you</a></li>
      ${hasFailed ? `<li><a href="#failed">Failed</a></li>` : ""}
      <li><a href="#worst-freeze">Worst freeze</a></li>
      <li><a href="#freeze-meter">Freeze Meter</a></li>
      <li><a href="#merged">Merged</a></li>
      <li><a href="#what-went-wrong">What went wrong</a></li>
      <li><a href="#crash-resume">Crash and resume</a></li>
      <li><a href="#numbers">Numbers</a></li>
    </ul>
  </div>
</aside>`;
}

function renderReportBody(report: NightReport, options: RenderOptions): string {
  const personal = personalityLine(report);
  const top = options.topStrip ? renderTopStrip() : "";
  const r = root(options);
  const header = `<header class="masthead">
  <div class="masthead-top">
    <p class="brand"><a href="${r}/index.html">Backtrack</a></p>
    ${navLinks(options)}
  </div>
  ${top}
</header>`;

  const intro = `<div class="report-intro">
  <p class="kicker">Regex Autopsy</p>
  <h1>${esc(headline(report))}</h1>
  <p class="lede">A night shift that finds dangerous regexes, proves the danger with a real attack, rewrites them with Tirion, and merges only what is proven.</p>
  ${personal ? `<p class="deck">${esc(personal)}</p>` : ""}
  ${renderStatusLine(report)}
  ${renderKpiBand(report)}
</div>`;

  const sections: string[] = [];

  if (report.status === "permission") {
    sections.push(renderPermissionState(report));
    sections.push(renderEvents(report));
    sections.push(renderNumbers(report));
  } else if (report.status === "error") {
    sections.push(renderErrorState(report));
    if (report.cases.some((c) => c.decision === "merged")) {
      sections.push(renderWorst(report));
      sections.push(renderFreezeMeterSection(report));
      sections.push(renderMerged(report, options));
    }
    sections.push(renderEvents(report));
    sections.push(renderCrashResume(report));
    sections.push(renderNumbers(report));
  } else if (report.status === "empty") {
    sections.push(renderEmptyState(report));
    sections.push(renderEvents(report));
    sections.push(renderNumbers(report));
  } else if (report.status === "in_progress") {
    sections.push(renderWorst(report));
    sections.push(renderFreezeMeterSection(report));
    sections.push(renderNeedsYou(report, options));
    sections.push(renderFailed(report, options));
    sections.push(renderMerged(report, options));
    sections.push(renderEvents(report));
    sections.push(renderCrashResume(report));
    sections.push(renderNumbers(report));
  } else {
    // success
    sections.push(renderNeedsYou(report, options));
    sections.push(renderFailed(report, options));
    sections.push(renderWorst(report));
    sections.push(renderFreezeMeterSection(report));
    sections.push(renderMerged(report, options));
    sections.push(renderEvents(report));
    sections.push(renderCrashResume(report));
    sections.push(renderNumbers(report));
  }

  sections.push(`<footer class="footer">
  <p>Every claim links to evidence written during the run. Decisions are made by deterministic checks, not by a model's opinion.</p>
  <p>Report data: <span class="mono">runs/${esc(report.night)}/report.json</span></p>
</footer>`);

  return `<main id="main">
  ${header}
  <div class="report-layout">
    ${renderRail(report)}
    <div class="main-col">
      ${intro}
${sections.join("\n")}
    </div>
  </div>
</main>`;
}

export function renderNightReportHtml(report: NightReport, options: RenderOptions = {}): string {
  return pageShell({
    title: `Backtrack: Regex Autopsy ${report.night}`,
    description: headline(report),
    options,
    body: renderReportBody(report, options),
  });
}

export function renderIndexHtml(report: NightReport, options: RenderOptions = {}): string {
  return renderNightReportHtml(report, { ...options, topStrip: true });
}

export interface NightIndexEntry {
  night: string;
  status: NightReport["status"];
  headline: string;
}

export function renderNightsIndexHtml(entries: NightIndexEntry[], options: RenderOptions = {}): string {
  const rows = entries.length === 0
    ? `<tr><td colspan="3">No nights recorded yet.</td></tr>`
    : entries
        .map((entry) => {
          const r = root(options);
          return `<tr>
  <td><a href="${r}/nights/${encodeURIComponent(entry.night)}.html"><code>${esc(entry.night)}</code></a></td>
  <td><span class="tag">${esc(statusLabel(entry.status))}</span></td>
  <td>${esc(entry.headline)}</td>
</tr>`;
        })
        .join("\n");

  const body = `<main id="main">
  <header class="masthead">
    <div class="masthead-top">
      <p class="brand"><a href="${root(options)}/index.html">Backtrack</a></p>
      ${navLinks(options)}
    </div>
    <p class="kicker">Archive</p>
    <h1>Night reports</h1>
    <p class="lede">Every night Backtrack scanned, with the evidence it produced.</p>
  </header>
  <div class="section">
    <div class="table-wrap">
      <table aria-label="Night reports">
        <thead>
          <tr><th>Night</th><th>Status</th><th>Headline</th></tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
  </div>
  <footer class="footer">
    <p>Each entry links to the full Regex Autopsy for that night.</p>
  </footer>
</main>`;

  return pageShell({
    title: "Backtrack: Night archive",
    description: "Archive of Backtrack night reports.",
    options,
    body,
  });
}
export function renderCasePageHtml(report: NightReport, reportCase: ReportCase, options: RenderOptions = {}): string {
  const signal = decisionSignal(reportCase.decision);
  const title = `Case ${reportCase.id} - ${caseFileLabel(reportCase)}`;
  const growth = reportCase.growth.length > 0
    ? `<div class="section">
  <div class="section-header">
    <p class="kicker">Growth curve</p>
    <h2>How the freeze grew with input length</h2>
    <p class="section-note">Measured in a child process with a hard timeout. Y axis is logarithmic.</p>
  </div>
  <div class="meter-wrap">
    ${renderGrowthCurve(reportCase.growth, { title: `Growth curve for ${reportCase.id}` })}
  </div>
</div>`
    : "";

  const examples = reportCase.equivalence.examples.length > 0
    ? `<p><strong>Example inputs that changed:</strong> ${reportCase.equivalence.examples.map((e) => `<code>${esc(e)}</code>`).join(", ")}</p>`
    : "";

  const body = `<main id="main">
  <header class="masthead">
    <div class="masthead-top">
      <p class="brand"><a href="${root(options)}/index.html">Backtrack</a></p>
      ${navLinks(options)}
    </div>
    <p class="back-link"><a href="${root(options)}/nights/${encodeURIComponent(report.night)}.html">Back to night ${esc(report.night)}</a></p>
    <p class="kicker">Case file</p>
    <h1>${esc(caseFileLabel(reportCase))}</h1>
    <p class="lede">Case <code>${esc(reportCase.id)}</code> from night <code>${esc(report.night)}</code>. <span class="signal ${signal.cls}"><span class="signal-label">${signal.label}</span></span></p>
  </header>

  <div class="section narrow">
    <div class="section-header">
      <p class="kicker">Location</p>
      <h2>Where the regex lives</h2>
    </div>
    <p><code>${esc(reportCase.repo)}</code> · <code>${esc(caseFileLabel(reportCase))}</code></p>
    <p>Sonar rule: <code>${esc(reportCase.sonarRule)}</code> · issue: <code>${esc(reportCase.sonarIssueKey || "n/a")}</code></p>
    <p>Reachability: <span class="signal ${reportCase.reachability.label === "user-input" ? "signal-froze" : "signal-unproven"}">${esc(reportCase.reachability.label)}</span> - ${esc(reportCase.reachability.reason)}</p>
  </div>

  <div class="section">
    <div class="section-header">
      <p class="kicker">The rewrite</p>
      <h2>Before and after</h2>
    </div>
    ${renderRegexBlock(reportCase)}
  </div>

  <div class="section narrow">
    <div class="section-header">
      <p class="kicker">Attack</p>
      <h2>Measured slowdown</h2>
    </div>
    <p>Attack length: <span class="mono">${reportCase.attackLength}</span> characters.</p>
    <p>Before: <span class="mono signal-froze">${esc(formatMs(reportCase.beforeMs))}</span>. After: <span class="mono signal-proven">${esc(formatMs(reportCase.afterMs))}</span>.</p>
  </div>

  ${growth}

  <div class="section narrow">
    <div class="section-header">
      <p class="kicker">Proof</p>
      <h2>Equivalence, tests, gate</h2>
    </div>
    <p>Equivalence verdict: <span class="mono">${esc(reportCase.equivalence.verdict)}</span>${reportCase.equivalence.reason ? ` - ${esc(reportCase.equivalence.reason)}` : ""}</p>
    ${examples}
    <p>Tests: <span class="mono">${esc(reportCase.tests)}</span>. SonarQube quality gate: <span class="mono">${esc(reportCase.gate)}</span>.</p>
    <p>Decision: <span class="signal ${signal.cls}">${signal.label}</span>${reportCase.reasons.length > 0 ? ` - ${esc(reportCase.reasons.join("; "))}` : ""}</p>
  </div>

  <div class="section narrow">
    <div class="section-header">
      <p class="kicker">Evidence</p>
      <h2>Raw artifacts</h2>
    </div>
    <p>Tirion session: <code>${esc(reportCase.tirionSessionId || "n/a")}</code> (${reportCase.tirionAttempts} attempt${reportCase.tirionAttempts === 1 ? "" : "s"})</p>
    <p>Evidence directory: <code>${esc(reportCase.evidenceDir)}</code></p>
    ${reportCase.pr ? `<p>Pull request: <a href="${esc(reportCase.pr.url)}">PR #${reportCase.pr.number}</a></p>` : "<p>Pull request: none.</p>"}
  </div>

  <footer class="footer">
    <p>This case file was rendered from <code>runs/${esc(report.night)}/report.json</code>.</p>
  </footer>
</main>`;

  return pageShell({
    title: `Backtrack: ${title}`,
    description: `Case ${reportCase.id} (${caseFileLabel(reportCase)}) - ${reportCase.decision}.`,
    options,
    body,
  });
}

export function renderAboutHtml(options: RenderOptions = {}): string {
  const body = `<main id="main">
  <header class="masthead">
    <div class="masthead-top">
      <p class="brand"><a href="${root(options)}/index.html">Backtrack</a></p>
      ${navLinks(options)}
    </div>
    <p class="kicker">About</p>
    <h1>A security night shift for dangerous regexes</h1>
    <p class="lede">Backtrack finds catastrophic-backtracking regexes, proves the danger with a real attack, rewrites them with Tirion, and merges only what is proven.</p>
  </header>

  <div class="section" style="max-width:1240px;">
    <div class="section-header">
      <p class="kicker">The problem</p>
      <h2>One bad regex can freeze a real service</h2>
    </div>
    <ul class="about-facts">
      <li class="about-fact">
        <span class="about-fact-stat">On 2 July 2019, a Cloudflare WAF regex backtracked and exhausted CPU worldwide for about 27 minutes.</span>
        <span class="about-fact-source">Source: <a href="https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019">Cloudflare incident report</a></span>
      </li>
      <li class="about-fact">
        <span class="about-fact-stat">On 20 July 2016, a Stack Overflow outage lasted 34 minutes because a whitespace-trimming regex hit a malformed post.</span>
        <span class="about-fact-source">Source: <a href="https://adtmag.com/Blogs/Dev-Watch/2016/07/stack-overflow-crash.aspx">ADTmag report</a></span>
      </li>
      <li class="about-fact">
        <span class="about-fact-stat">As of 2026-12-22, the GitHub Advisory Database listed 445 reviewed ReDoS advisories (CWE-1333), 237 rated high, and 163 published in 2026. SonarQube rates S5852 as CRITICAL.</span>
        <span class="about-fact-source">Sources: GitHub Advisory Database (CWE-1333) and SonarQube rules S5852, S8786.</span>
      </li>
    </ul>
  </div>

  <div class="section" style="max-width:1240px;">
    <div class="section-header">
      <p class="kicker">How it works</p>
      <h2>Six agents, one durable handoff</h2>
    </div>
    <div class="pipeline-diagram" aria-label="Six-agent pipeline">
      <div class="pipeline-row">
        <div class="pipeline-step">
          <span class="pipeline-step-name">Scout</span>
          <span class="pipeline-step-desc">Reads SonarQube issues (S5852, S8786) and runs a local regex scan.</span>
          <span class="pipeline-step-mark">SonarQube</span>
        </div>
        <div class="pipeline-arrow" aria-hidden="true">-></div>
        <div class="pipeline-step">
          <span class="pipeline-step-name">Prosecutor</span>
          <span class="pipeline-step-desc">Builds an attack and measures growth in a child process with a hard timeout.</span>
        </div>
        <div class="pipeline-arrow" aria-hidden="true">-></div>
        <div class="pipeline-step">
          <span class="pipeline-step-name">Fixer</span>
          <span class="pipeline-step-desc">Hands the case to Tirion in an isolated git worktree and branch.</span>
          <span class="pipeline-step-mark">Tirion</span>
        </div>
        <div class="pipeline-arrow" aria-hidden="true">-></div>
        <div class="pipeline-step">
          <span class="pipeline-step-name">Witness</span>
          <span class="pipeline-step-desc">Checks the rewrite: safe, fast, equivalent, and tests pass.</span>
        </div>
        <div class="pipeline-arrow" aria-hidden="true">-></div>
        <div class="pipeline-step">
          <span class="pipeline-step-name">Gatekeeper</span>
          <span class="pipeline-step-desc">Opens or reuses a PR and reads the SonarQube quality gate. Merges only on proof.</span>
          <span class="pipeline-step-mark">SonarQube</span>
        </div>
        <div class="pipeline-arrow" aria-hidden="true">-></div>
        <div class="pipeline-step">
          <span class="pipeline-step-name">Reporter</span>
          <span class="pipeline-step-desc">Writes the morning report from the journal and events, never from memory.</span>
        </div>
      </div>
    </div>
    <p class="section-note">Models only write explanations. Decisions that merge code are deterministic checks.</p>
  </div>

  <div class="section narrow prose">
    <div class="section-header">
      <p class="kicker">Pull the plug</p>
      <h2>Crash and resume</h2>
    </div>
    <p>Each case runs as a durable Omega task with a file journal under <code>runs/&lt;night&gt;/journal/</code>. Every step has an idempotency key. Side effects (branch push, PR open, merge, comment) check GitHub before acting.</p>
    <p>If the process crashes, Backtrack plans recovery and replays unfinished cases from the journal. Completed steps are skipped, not repeated. The morning report records the resume event.</p>
    <p>Real resume log line:</p>
    <pre class="command-block"><code>RESUMED case=b10c88ef2201 at step=witness skipped=4 completed steps</code></pre>
  </div>

  <div class="section narrow prose">
    <div class="section-header">
      <p class="kicker">Safety</p>
      <h2>Proof before merge</h2>
    </div>
    <p>Attacks run only in child processes with timeouts and only against local clones of forks. No upstream PRs. No live services. The report never calls a regex exploitable without a reachability reason.</p>
  </div>

  <footer class="footer">
    <p>Backtrack is a static report generator. This site is rendered from recorded run data.</p>
  </footer>
</main>`;

  return pageShell({
    title: "Backtrack: About",
    description: "What Backtrack is, why dangerous regexes matter, and how the night shift works.",
    options,
    body,
  });
}

export function renderReportMarkdown(report: NightReport): string {
  const lines: string[] = [];
  const counts = caseCounts(report);
  lines.push(`# Regex Autopsy: ${report.night}`);
  lines.push("");
  lines.push(headline(report));
  const personal = personalityLine(report);
  if (personal) {
    lines.push("");
    lines.push(personal);
  }
  lines.push("");
  lines.push(`- Status: ${statusLabel(report.status)}`);
  lines.push(`- Started: ${formatIsoUtc(report.startedAt)}`);
  if (report.endedAt) {
    lines.push(`- Ended: ${formatIsoUtc(report.endedAt)}`);
  }
  lines.push(`- Shift length: ${report.shiftHours} hours`);
  lines.push(`- Counts: found ${counts.found}, confirmed ${counts.confirmed}, merged ${counts.merged}, need you ${counts.needsYou}, not reproduced ${counts.notReproduced}, failed ${counts.failed}`);
  lines.push("");

  if (report.status === "permission" && report.permission) {
    lines.push("## Permission needed");
    lines.push("");
    lines.push(`- Agent: ${report.permission.agent}`);
    lines.push(`- Missing: ${report.permission.missing}`);
    lines.push(`- Fix: ${report.permission.fix}`);
    lines.push("");
  }

  if (report.status === "error" && report.error) {
    lines.push("## Error");
    lines.push("");
    lines.push(`- Agent: ${report.error.agent}`);
    lines.push(`- Message: ${report.error.message}`);
    lines.push(`- Resume: \`${report.error.resumeCommand}\``);
    lines.push("");
  }

  if (report.status === "empty") {
    lines.push("## Quiet night");
    lines.push("");
    const targets = report.targets.map((t) => t.repo).join(", ") || "the configured targets";
    lines.push(`SonarQube flagged no new regexes on ${targets}.`);
    lines.push("");
  }

  const needs = report.cases.filter((c) => c.decision === "needs-human");
  lines.push("## Needs you");
  lines.push("");
  if (needs.length === 0) {
    lines.push("Nothing needs you.");
  } else {
    for (const c of needs) {
      lines.push(`### ${c.file}:${c.line} (${c.id})`);
      lines.push("");
      lines.push(`- Repo: ${c.repo}`);
      lines.push(`- Decision: ${c.decision}`);
      lines.push(`- Why: ${c.reasons.join("; ") || "n/a"}`);
      lines.push(`- Before: \`${c.before}\``);
      lines.push(`- After: \`${c.after || "(no rewrite produced)"}\``);
      lines.push(`- Equivalence: ${c.equivalence.verdict}${c.equivalence.reason ? ` (${c.equivalence.reason})` : ""}`);
      if (c.equivalence.examples.length > 0) {
        lines.push(`- Examples that changed: ${c.equivalence.examples.map((e) => `\`${e}\``).join(", ")}`);
      }
      if (c.pr) {
        lines.push(`- PR: ${c.pr.url}`);
      }
      lines.push(`- Evidence: ${c.evidenceDir}`);
      lines.push("");
    }
  }
  lines.push("");

  const failedCases = report.cases.filter((c) => c.decision === "failed");
  if (failedCases.length > 0) {
    lines.push("## Failed");
    lines.push("");
    for (const c of failedCases) {
      lines.push(`### ${c.file}:${c.line} (${c.id})`);
      lines.push("");
      lines.push(`- Repo: ${c.repo}`);
      lines.push(`- Decision: ${c.decision}`);
      lines.push(`- Why: ${c.reasons.join("; ") || "n/a"}`);
      lines.push(`- Before: \`${c.before}\``);
      lines.push(`- After: \`${c.after || "(no rewrite produced)"}\``);
      if (c.pr) {
        lines.push(`- PR: ${c.pr.url}`);
      }
      lines.push(`- Evidence: ${c.evidenceDir}`);
      lines.push("");
    }
    lines.push("");
  }

  const merged = report.cases.filter((c) => c.decision === "merged");
  lines.push("## Merged with proof");
  lines.push("");
  if (merged.length === 0) {
    lines.push("No merges this night.");
  } else {
    for (const c of merged) {
      lines.push(`### ${c.file}:${c.line} (${c.id})`);
      lines.push("");
      lines.push(`- Repo: ${c.repo}`);
      lines.push(`- Before: \`${c.before}\``);
      lines.push(`- After: \`${c.after}\``);
      lines.push(`- Freeze: ${formatMs(c.beforeMs)} before, ${formatMs(c.afterMs)} after (attack length ${c.attackLength})`);
      lines.push(`- Equivalence: ${c.equivalence.verdict}`);
      lines.push(`- Tests: ${c.tests}`);
      lines.push(`- Gate: ${c.gate}`);
      if (c.pr) {
        lines.push(`- PR: ${c.pr.url}`);
      }
      lines.push(`- Evidence: ${c.evidenceDir}`);
      lines.push("");
    }
  }
  lines.push("");

  if (report.worst) {
    lines.push("## The night's worst regex");
    lines.push("");
    lines.push(`A ${report.worst.inputLength}-character input froze case ${report.worst.caseId} for ${formatMs(report.worst.beforeMs)}, now ${formatMs(report.worst.afterMs)}.`);
    lines.push("");
  }

  const wrongEvents = report.events.filter((e) => e.kind === "failure" || e.kind === "retry");
  lines.push("## What went wrong");
  lines.push("");
  if (wrongEvents.length === 0) {
    lines.push("No failures recorded.");
  } else {
    for (const e of wrongEvents) {
      const casePart = e.caseId ? ` (case ${e.caseId})` : "";
      lines.push(`- ${formatIsoUtc(e.at)} [${e.kind}]${casePart} ${e.text}`);
    }
  }
  lines.push("");

  const crashResume = report.events.filter((e) => e.kind === "crash" || e.kind === "resumed");
  lines.push("## Crash and resume");
  lines.push("");
  if (crashResume.length === 0) {
    lines.push("No crashes, no resumes.");
  } else {
    for (const e of crashResume) {
      const casePart = e.caseId ? ` (case ${e.caseId})` : "";
      lines.push(`- ${formatIsoUtc(e.at)} [${e.kind}]${casePart} ${e.text}`);
    }
  }
  lines.push("");

  lines.push("## Numbers");
  lines.push("");
  lines.push(`- Shift length: ${report.shiftHours} hours`);
  lines.push(`- Cases found: ${counts.found}`);
  lines.push(`- Confirmed: ${counts.confirmed}`);
  lines.push(`- Merged: ${counts.merged}`);
  lines.push(`- Need you: ${counts.needsYou}`);
  lines.push(`- Not reproduced: ${counts.notReproduced}`);
  lines.push(`- Failed: ${counts.failed}`);
  lines.push(`- Cost: ${report.costUsd > 0 ? `$${report.costUsd.toFixed(2)}` : "n/a"}`);
  lines.push("");

  return lines.join("\n");
}
