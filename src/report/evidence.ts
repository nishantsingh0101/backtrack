import type { NightReport, ReportCase } from "./types.js";

// Site links constants for the judges bar
export const SITE_LINKS = {
  video: "https://youtu.be/GhbOKkMqFXs",
  sonar: "https://sonarcloud.io/project/overview?id=nishantsingh0101_backtrack",
  repo: "https://github.com/nishantsingh0101/backtrack",
  officialLog: "https://github.com/nishantsingh0101/backtrack/blob/main/runs/2026-12-23/night.log",
  prs: "https://github.com/search?q=author%3Anishantsingh0101+is%3Apr+%22Backtrack+case%22&type=pullrequests",
} as const;

// HTML escape function
function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Truncate a string to max length
function truncate(value: string, maxLen: number): string {
  if (value.length <= maxLen) return value;
  return value.slice(0, maxLen - 3) + "...";
}

// Format milliseconds to human readable string
function formatMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
  const mins = Math.floor(ms / 60000);
  const secs = Math.round((ms % 60000) / 1000);
  return `${mins}m ${secs}s`;
}

// Calculate shift length from startedAt to decidedAt (or endedAt if decidedAt missing)
function formatShift(report: NightReport): string {
  const started = new Date(report.startedAt);
  const endedAt = report.endedAt || report.events.find((e) => e.kind === "resumed" || e.kind === "failure")?.caseId ? report.events[report.events.length - 1]?.at : undefined;
  
  if (!endedAt) {
    return "-";
  }
  
  const ended = new Date(endedAt);
  const diffMs = ended.getTime() - started.getTime();
  const hours = Math.floor(diffMs / 3600000);
  const minutes = Math.floor((diffMs % 3600000) / 60000);
  
  return `${hours} h ${minutes} min`;
}

// Calculate total Tirion attempts from all cases
function totalTirionAttempts(report: NightReport): number {
  return report.cases.reduce((sum, c) => sum + (c.tirionAttempts || 0), 0);
}

/**
 * Renders the judges bar with five links and a copy button for the log command.
 */
export function renderJudgesBar(): string {
  return `<div class="evidence-judges-bar">
  <a href="${SITE_LINKS.video}" class="evidence-link" target="_blank" rel="noopener">Demo video</a>
  <a href="${SITE_LINKS.sonar}" class="evidence-link" target="_blank" rel="noopener">SonarQube gate</a>
  <a href="${SITE_LINKS.officialLog}" class="evidence-link" target="_blank" rel="noopener">Official run log (23 Dec)</a>
  <a href="${SITE_LINKS.prs}" class="evidence-link" target="_blank" rel="noopener">Pull requests</a>
  <a href="${SITE_LINKS.repo}" class="evidence-link" target="_blank" rel="noopener">Source on GitHub</a>
  <span class="evidence-hint">
    <code>npm run verify-log</code>
    <button type="button" class="evidence-copy-btn" onclick="navigator.clipboard.writeText('npm run verify-log')" aria-label="Copy to clipboard">Copy</button>
  </span>
</div>

<script>
(function(){
  var btn = document.querySelector('.evidence-copy-btn');
  if(btn){
    btn.addEventListener('click',function(){
      navigator.clipboard.writeText('npm run verify-log');
      var orig = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(function(){ btn.textContent = orig; }, 1500);
    });
  }
})();
</script>`;
}

/**
 * Renders a row of KPI tiles computed from the report data.
 */
export function renderKpiTiles(report: NightReport): string {
  const counts = report.counts;
  const tirionAttempts = totalTirionAttempts(report);
  const shift = formatShift(report);
  
  return `<div class="evidence-kpi-row">
  <div class="evidence-tile">
    <div class="evidence-tile-value">${counts.found}</div>
    <div class="evidence-tile-label">Found</div>
  </div>
  <div class="evidence-tile">
    <div class="evidence-tile-value">${counts.confirmed}</div>
    <div class="evidence-tile-label">Confirmed slow</div>
  </div>
  <div class="evidence-tile">
    <div class="evidence-tile-value">${counts.merged}</div>
    <div class="evidence-tile-label">Proven and merged</div>
  </div>
  <div class="evidence-tile">
    <div class="evidence-tile-value">${counts.merged}</div>
    <div class="evidence-tile-label">Pull requests</div>
  </div>
  <div class="evidence-tile">
    <div class="evidence-tile-value">${counts.needsYou}</div>
    <div class="evidence-tile-label">Need you</div>
  </div>
  <div class="evidence-tile">
    <div class="evidence-tile-value">${counts.failed}</div>
    <div class="evidence-tile-label">Failed</div>
  </div>
  <div class="evidence-tile">
    <div class="evidence-tile-value">${counts.notReproduced}</div>
    <div class="evidence-tile-label">Not reproduced</div>
  </div>
  <div class="evidence-tile">
    <div class="evidence-tile-value">${tirionAttempts}</div>
    <div class="evidence-tile-label">Tirion attempts</div>
  </div>
  <div class="evidence-tile">
    <div class="evidence-tile-value">${shift}</div>
    <div class="evidence-tile-label">Shift</div>
  </div>
</div>`;
}

/**
 * Decision chip styles
 */
const decisionChipStyles: Record<string, string> = {
  merged: "var(--proven)",
  "needs-human": "var(--changed)",
  failed: "var(--froze)",
  "not-reproduced": "var(--unproven)",
  pending: "var(--muted)",
};

/**
 * Gets the decision class for a case.
 */
function decisionClass(decision: ReportCase["decision"]): string {
  const bg = decisionChipStyles[decision] || "var(--unproven)";
  return `evidence-decision-chip evidence-decision-${decision}`;
}

/**
 * Renders a filterable case table with filter chips and search input.
 */
export function renderCaseTable(report: NightReport, opts: { casePageHref: (id: string) => string }): string {
  const counts: Record<ReportCase["decision"], number> = {
    merged: 0,
    "needs-human": 0,
    failed: 0,
    "not-reproduced": 0,
    pending: 0,
  };
  
  for (const c of report.cases) {
    counts[c.decision] = (counts[c.decision] || 0) + 1;
  }
  
  const rows = report.cases.map((c) => {
    const beforeRegex = truncate(c.before, 60);
    const reason = c.reasons[0] || "-";
    const prLink = c.pr ? `<a href="${esc(c.pr.url)}" target="_blank" rel="noopener">PR #${c.pr.number}</a>` : "-";
    
    return `<tr data-decision="${c.decision}">
  <td data-filter-cell="true"><a href="${opts.casePageHref(c.id)}">${esc(c.id)}</a></td>
  <td data-filter-cell="true"><code>${esc(c.repo)}</code>:<code>${c.line}</code></td>
  <td data-filter-cell="true"><code>${esc(beforeRegex)}</code></td>
  <td data-filter-cell="true"><span class="mono">${formatMs(c.beforeMs)}</span></td>
  <td data-filter-cell="true"><span class="mono">${formatMs(c.afterMs)}</span></td>
  <td data-filter-cell="true"><span class="${decisionChipStyles[c.decision]}">${esc(c.decision)}</span></td>
  <td data-filter-cell="true">${prLink}</td>
  <td data-filter-cell="true">${esc(reason)}</td>
</tr>`;
  });

  // Helper to build chip HTML with zero-count styling
  function makeChip(filter: string, label: string, count: number): string {
    const emptyClass = count === 0 ? " evidence-filter-chip-empty" : "";
    const ariaPressed = filter === "all" ? "true" : "false";
    return `<button type="button" class="evidence-filter-chip${emptyClass}" data-filter="${filter}" aria-pressed="${ariaPressed}">${label} (${count})</button>`;
  }
  
  return `<div class="evidence-case-table-wrap">
  <div class="evidence-filter-bar">
    <div class="evidence-filter-chips">
      ${makeChip("all", "All", report.cases.length)}
      ${makeChip("merged", "Merged", counts.merged)}
      ${makeChip("needs-human", "Needs you", counts["needs-human"])}
      ${makeChip("failed", "Failed", counts.failed)}
      ${makeChip("not-reproduced", "Not reproduced", counts["not-reproduced"])}
      ${makeChip("pending", "In progress", counts.pending)}
    </div>
    <input type="text" class="evidence-filter-input" placeholder="Filter by file, regex or reason" aria-label="Filter cases" />
  </div>
  <table class="evidence-case-table">
    <thead>
      <tr>
        <th>Case</th>
        <th>File:line</th>
        <th>Regex</th>
        <th>Before ms</th>
        <th>After ms</th>
        <th>Decision</th>
        <th>PR</th>
        <th>Reason</th>
      </tr>
    </thead>
    <tbody>
      ${rows.join("\n")}
    </tbody>
  </table>
  <p class="evidence-empty" hidden>No cases match this filter.</p>
</div>

<script>
(function(){
  var chips = document.querySelectorAll('.evidence-filter-chip');
  var input = document.querySelector('.evidence-filter-input');
  var table = document.querySelector('.evidence-case-table tbody');
  var emptyMsg = document.querySelector('.evidence-empty');
  
  function filterRows(filter, text) {
    var rows = table.querySelectorAll('tr');
    var visibleCount = 0;
    rows.forEach(function(row){
      var decision = row.getAttribute('data-decision');
      var cells = row.querySelectorAll('[data-filter-cell="true"]');
      var matchesDecision = filter === 'all' || decision === filter;
      var matchesText = true;
      if(text){
        var cellText = '';
        cells.forEach(function(c){ cellText += ' ' + c.textContent; });
        matchesText = cellText.toLowerCase().indexOf(text.toLowerCase()) >= 0;
      }
      row.style.display = (matchesDecision && matchesText) ? '' : 'none';
      if (matchesDecision && matchesText) visibleCount++;
    });
    emptyMsg.hidden = visibleCount > 0;
  }
  
  chips.forEach(function(chip){
    chip.setAttribute('aria-pressed', 'false');
    chip.addEventListener('click', function(){
      chips.forEach(function(c){ c.classList.remove('evidence-filter-chip-active'); c.setAttribute('aria-pressed', 'false'); });
      this.classList.add('evidence-filter-chip-active');
      this.setAttribute('aria-pressed', 'true');
      filterRows(this.getAttribute('data-filter'), input.value);
    });
  });
  
  input.addEventListener('input', function(){
    var activeChip = document.querySelector('.evidence-filter-chip-active');
    var filter = activeChip ? activeChip.getAttribute('data-filter') : 'all';
    filterRows(filter, this.value);
  });
})();
</script>`;
}

/**
 * CSS styles for the evidence panel.
 * Uses theme.css variables for colors and fonts.
 */
export const EVIDENCE_CSS = `
.evidence-judges-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  padding: 16px 24px;
  background: var(--panel);
  border-bottom: 1px solid var(--panel-border);
}

.evidence-judges-bar .evidence-link {
  color: var(--ink);
  text-decoration: none;
  font-size: 14px;
}

.evidence-judges-bar .evidence-link:hover {
  text-decoration: underline;
}

.evidence-hint {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
}

.evidence-hint code {
  background: var(--panel-2);
  padding: 2px 8px;
  border-radius: var(--radius);
  font-family: var(--mono);
}

.evidence-copy-btn {
  background: none;
  border: 1px solid var(--panel-border);
  border-radius: var(--radius);
  color: var(--ink);
  padding: 2px 8px;
  cursor: pointer;
  font-size: 12px;
  font-family: var(--mono);
}

.evidence-copy-btn:hover {
  background: var(--panel-2);
}

.evidence-kpi-row {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  padding: 24px;
  border-bottom: 1px solid var(--panel-border);
}

.evidence-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 16px 24px;
  background: var(--panel);
  border-radius: 10px;
  box-shadow: var(--shadow);
  min-width: 100px;
}

.evidence-tile-value {
  font-size: 32px;
  font-weight: 600;
  font-family: var(--mono);
}

.evidence-tile-label {
  font-size: 12px;
  color: var(--muted);
  margin-top: 4px;
  text-align: center;
}

.evidence-case-table-wrap {
  padding: 24px;
}

.evidence-filter-bar {
  display: flex;
  gap: 16px;
  align-items: center;
  margin-bottom: 16px;
}

.evidence-filter-chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.evidence-filter-chip {
  background: var(--panel-2);
  border: 1px solid var(--hairline);
  border-radius: var(--radius);
  padding: 4px 12px;
  font-size: 13px;
  cursor: pointer;
  font-family: var(--mono);
  color: var(--ink);
}

.evidence-filter-chip:hover {
  background: var(--panel);
  border-color: var(--muted);
}

.evidence-filter-chip:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}

.evidence-filter-chip-active {
  background: var(--ink);
  color: var(--bg);
  border-color: var(--ink);
}

.evidence-filter-chip-empty {
  opacity: 0.6;
}

.evidence-filter-input {
  flex: 1;
  min-width: 280px;
  padding: 8px 12px;
  border: 1px solid var(--panel-border);
  border-radius: var(--radius);
  font-family: var(--mono);
  font-size: 14px;
  background: var(--panel);
  color: var(--ink);
}

.evidence-empty {
  color: var(--muted);
  padding: 16px 0;
  font-family: var(--mono);
}

.evidence-filter-input::placeholder {
  color: var(--muted);
}

.evidence-case-table {
  width: 100%;
  border-collapse: collapse;
}

.evidence-case-table th,
.evidence-case-table td {
  padding: 12px 16px;
  text-align: left;
  border-bottom: 1px solid var(--panel-border);
}

.evidence-case-table th {
  background: var(--panel-2);
  font-weight: 600;
  font-size: 13px;
  color: var(--muted);
}

.evidence-case-table tbody tr:hover {
  background: var(--panel-2);
}

.evidence-decision-chip {
  display: inline-block;
  padding: 4px 10px;
  border-radius: var(--radius);
  font-size: 12px;
  font-weight: 500;
  font-family: var(--mono);
  border: 1px solid transparent;
}
.evidence-decision-merged {
  background: var(--proven-bg);
  color: var(--proven);
  border-color: rgba(30,158,90,0.2);
}
.evidence-decision-needs-human {
  background: var(--changed-bg);
  color: var(--changed);
  border-color: rgba(201,120,31,0.2);
}
.evidence-decision-failed {
  background: var(--froze-bg);
  color: var(--froze);
  border-color: rgba(210,70,63,0.2);
}
.evidence-decision-not-reproduced {
  background: var(--unproven-bg);
  color: var(--unproven);
  border-color: rgba(107,114,128,0.2);
}
.evidence-decision-pending {
  background: var(--changed-bg);
  color: var(--changed);
  border-color: rgba(201,120,31,0.2);
}

.evidence-case-table-wrap {
  overflow-x: auto;
}

@media (max-width: 560px) {
  .evidence-kpi-row {
    flex-direction: column;
    gap: 12px;
  }
  
  .evidence-tile {
    min-width: unset;
    width: 100%;
    text-align: center;
  }
  
  .evidence-tile-value {
    font-size: 28px;
  }
  
  .evidence-filter-bar {
    flex-direction: column;
    gap: 8px;
  }
  
  .evidence-filter-input {
    width: 100%;
    min-width: unset;
  }
  
  .evidence-case-table {
    font-size: 13px;
  }
  
  .evidence-case-table th,
  .evidence-case-table td {
    padding: 8px 12px;
  }
}
`;