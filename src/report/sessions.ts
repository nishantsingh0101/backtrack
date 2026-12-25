import fs from "node:fs/promises";
import path from "node:path";
import { verifyLogFile } from "../run/verify-log.js";

export interface TirionSessionRow {
  night: string;
  caseId: string;
  attempt: number;
  model: string;
  outcome: string;
  duration: string;
  toolCalls: string;
  sessionId: string;
}

export interface OmegaEventSummary {
  night: string;
  counts: {
    resumed: number;
    claimWait: number;
    refix: number;
    modelSwitch: number;
  };
  events: Array<{
    time: string;
    caseId: string;
    kind: string;
    detail: string;
  }>;
  stepsCompleted: Record<string, number>;
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return null;
    throw err;
  }
}

async function readJsonIfExists(filePath: string): Promise<unknown | null> {
  const raw = await readTextIfExists(filePath);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

async function listDirNames(dirPath: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return [];
    throw err;
  }
}

async function listFileNames(dirPath: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    return entries.filter((e) => e.isFile()).map((e) => e.name).sort();
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return [];
    throw err;
  }
}

function pickString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" ? value : null;
}

function pickNumber(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

const TIRION_SUMMARY_PREFIX = "tirion: ";
const MODEL_PATTERN = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._:\/-]+$/;

function extractTirionSummaryLine(text: string): string | null {
  const idx = text.lastIndexOf(TIRION_SUMMARY_PREFIX);
  if (idx < 0) return null;
  const after = text.slice(idx + TIRION_SUMMARY_PREFIX.length);
  const lineEnd = after.indexOf("\n");
  return lineEnd >= 0 ? after.slice(0, lineEnd) : after;
}

export function parseModelFromText(text: string): string | null {
  const summary = extractTirionSummaryLine(text);
  if (summary !== null) {
    const parts = summary.split(", ");
    let inputAndOutputIdx = -1;
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      if (part.includes(" input and ") && part.includes(" output tokens")) {
        inputAndOutputIdx = i;
        break;
      }
    }
    if (inputAndOutputIdx > 0) {
      const candidate = parts[inputAndOutputIdx - 1].trim();
      if (MODEL_PATTERN.test(candidate)) {
        return candidate;
      }
    }
    return "-";
  }
  return "-";
}

export function parseDurationFromText(text: string): string | null {
  const summary = extractTirionSummaryLine(text);
  if (summary === null) return "-";
  // "after 14m 06s" or "in 26s" inside that same summary line only
  const afterMatch = summary.match(/\bafter\s+((?:\d+h\s+)?(?:\d+m\s+)?\d+s|\d+m|\d+h(?:\s+\d+m)?(?:\s+\d+s)?)/);
  if (afterMatch) {
    return afterMatch[1].trim();
  }
  const inMatch = summary.match(/\bin\s+((?:\d+h\s+)?(?:\d+m\s+)?\d+s|\d+m|\d+h(?:\s+\d+m)?(?:\s+\d+s)?)/);
  if (inMatch) {
    return inMatch[1].trim();
  }
  return "-";
}

export function parseToolCallsFromText(text: string): string | null {
  const summary = extractTirionSummaryLine(text);
  if (summary === null) return "-";
  const match = summary.match(/\b(\d+)\s+tool calls\b/);
  if (!match) return "-";
  return match[1];
}
export async function collectSessions(runsDir: string): Promise<TirionSessionRow[]> {
  const nights = await listDirNames(runsDir);
  const rows: TirionSessionRow[] = [];
  for (const night of nights) {
    const casesDir = path.join(runsDir, night, "cases");
    const caseIds = await listDirNames(casesDir);
    for (const caseId of caseIds) {
      const resultPath = path.join(casesDir, caseId, "tirion-result.json");
      const data = await readJsonIfExists(resultPath);
      const record = asRecord(data);
      if (!record) continue;
      const attempts = record["attemptRecords"];
      if (!Array.isArray(attempts)) continue;
      for (const rawAttempt of attempts) {
        const attempt = asRecord(rawAttempt);
        if (!attempt) continue;
        const attemptNum = pickNumber(attempt, "attempt");
        const outcome = pickString(attempt, "outcome") ?? pickString(attempt, "status") ?? "-";
        const sessionId = pickString(attempt, "sessionId") ?? "-";
        const modelField = pickString(attempt, "model");
        const errorText = pickString(attempt, "error") ?? "";
        const stderrText = pickString(attempt, "stderr") ?? "";
        const stdoutText = pickString(attempt, "stdout") ?? "";
        const combined = [errorText, stderrText, stdoutText].filter((s) => s.length > 0).join("\n");
        const model =
          modelField && modelField.length > 0
            ? modelField
            : (parseModelFromText(combined) ?? "-");
        const duration = parseDurationFromText(combined) ?? "-";
        const toolCalls = parseToolCallsFromText(combined) ?? "-";
        rows.push({
          night,
          caseId,
          attempt: attemptNum ?? 0,
          model,
          outcome,
          duration,
          toolCalls,
          sessionId,
        });
      }
    }
  }
  rows.sort((a, b) => {
    if (a.night !== b.night) return a.night.localeCompare(b.night);
    if (a.caseId !== b.caseId) return a.caseId.localeCompare(b.caseId);
    return a.attempt - b.attempt;
  });
  return rows;
}

function parseJsonLines(text: string): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const rec = asRecord(parsed);
      if (rec) out.push(rec);
    } catch {
      // skip malformed lines
    }
  }
  return out;
}

export async function collectOmegaEvents(runsDir: string): Promise<OmegaEventSummary[]> {
  const nights = await listDirNames(runsDir);
  const summaries: OmegaEventSummary[] = [];
  for (const night of nights) {
    const nightDir = path.join(runsDir, night);
    const summary: OmegaEventSummary = {
      night,
      counts: { resumed: 0, claimWait: 0, refix: 0, modelSwitch: 0 },
      events: [],
      stepsCompleted: {},
    };

    const eventsText = await readTextIfExists(path.join(nightDir, "events.jsonl"));
    if (eventsText !== null) {
      const events = parseJsonLines(eventsText);
      for (const ev of events) {
        const name = pickString(ev, "event") ?? "";
        const time = pickString(ev, "timestamp") ?? pickString(ev, "time") ?? "";
        const caseId = pickString(ev, "caseId") ?? pickString(ev, "case") ?? "";
        let kind: string | null = null;
        if (name === "RESUMED") { kind = "resumed"; summary.counts.resumed += 1; }
        else if (name === "CLAIM_WAIT") { kind = "claim-wait"; summary.counts.claimWait += 1; }
        else if (name === "REFIX") { kind = "refix"; summary.counts.refix += 1; }
        else if (name === "MODEL_SWITCH") { kind = "model-switch"; summary.counts.modelSwitch += 1; }
        if (kind !== null) {
          const detailParts: string[] = [];
          for (const key of ["atStep", "skipped", "reason", "from", "to", "model", "round"]) {
            const v = ev[key];
            if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
              detailParts.push(key + "=" + String(v));
            }
          }
          summary.events.push({
            time,
            caseId,
            kind,
            detail: detailParts.join(" "),
          });
        }
      }
    }

    const journalDir = path.join(nightDir, "journal");
    const journalFiles = await listFileNames(journalDir);
    for (const file of journalFiles) {
      if (!file.endsWith(".jsonl")) continue;
      const text = await readTextIfExists(path.join(journalDir, file));
      if (text === null) continue;
      const records = parseJsonLines(text);
      for (const rec of records) {
        const status = pickString(rec, "status");
        const stepId = pickString(rec, "stepId");
        if ((status === "completed" || status === "succeeded") && stepId) {
          summary.stepsCompleted[stepId] = (summary.stepsCompleted[stepId] ?? 0) + 1;
        }
      }
    }

    summaries.push(summary);
  }
  return summaries;
}
function countBy<T>(items: T[], keyFn: (item: T) => string): Array<[string, number]> {
  const map = new Map<string, number>();
  for (const item of items) {
    const k = keyFn(item);
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
}

function renderCountChips(label: string, entries: Array<[string, number]>): string {
  if (entries.length === 0) return `<span class="muted">none</span>`;
  return entries
    .map(([k, v]) => `<span class="chip" style="margin-right:6px;">${esc(label)}: <strong>${esc(k)}</strong> ${v}</span>`)
    .join(" ");
}

function sessionRowHtml(row: TirionSessionRow): string {
  return `<tr data-model="${esc(row.model)}" data-outcome="${esc(row.outcome)}">
  <td>${esc(row.night)}</td>
  <td><a href="cases/${encodeURIComponent(row.caseId)}.html"><code>${esc(row.caseId)}</code></a></td>
  <td>${row.attempt}</td>
  <td class="mono">${esc(row.model)}</td>
  <td><span class="tag">${esc(row.outcome)}</span></td>
  <td class="mono">${esc(row.duration)}</td>
  <td class="mono">${esc(row.toolCalls)}</td>
  <td class="mono">${esc(row.sessionId)}</td>
</tr>`;
}

export function renderTirionOmegaPage(
  sessions: TirionSessionRow[],
  omega: OmegaEventSummary[],
  options: { css: string },
): string {
  const modelCounts = countBy(sessions, (s) => s.model);
  const outcomeCounts = countBy(sessions, (s) => s.outcome);
  const models = modelCounts.map(([m]) => m);
  const outcomes = outcomeCounts.map(([o]) => o);

  const modelFilters = models
    .map((m) => `<button type="button" class="chip filter-chip" data-filter="model" data-value="${esc(m)}">${esc(m)}</button>`)
    .join("\n      ");
  const outcomeFilters = outcomes
    .map((o) => `<button type="button" class="chip filter-chip" data-filter="outcome" data-value="${esc(o)}">${esc(o)}</button>`)
    .join("\n      ");

  const rows = sessions.map(sessionRowHtml).join("\n    ");

  const omegaSections = omega.map((night) => {
    const stepsOrder = ["prosecute", "fix", "witness", "pr", "gate", "report"];
    const stepKeys = Array.from(new Set([...stepsOrder, ...Object.keys(night.stepsCompleted)])).filter(
      (k) => (night.stepsCompleted[k] ?? 0) > 0 || stepsOrder.indexOf(k) >= 0,
    );
    const stepRows = stepKeys
      .map((k) => `<tr><td class="mono">${esc(k)}</td><td>${night.stepsCompleted[k] ?? 0}</td></tr>`)
      .join("\n        ");
    const eventRows = night.events.length === 0
      ? `<tr><td colspan="4" style="color:var(--muted);">No resume / claim-wait / refix / model-switch events.</td></tr>`
      : night.events
          .map((e) => `<tr>
          <td class="mono">${esc(e.time)}</td>
          <td>${e.caseId ? `<a href="cases/${encodeURIComponent(e.caseId)}.html"><code>${esc(e.caseId)}</code></a>` : ""}</td>
          <td><span class="tag">${esc(e.kind)}</span></td>
          <td class="mono">${esc(e.detail)}</td>
        </tr>`)
          .join("\n        ");
    return `<div class="section sheet-section">
  <div class="section-header">
    <p class="kicker">Omega journal</p>
    <h2>Night ${esc(night.night)}</h2>
    <p class="section-note">Resumed: ${night.counts.resumed}, claim-wait: ${night.counts.claimWait}, refix: ${night.counts.refix}, model-switch: ${night.counts.modelSwitch}. <a href="nights/${encodeURIComponent(night.night)}-log.html">Full log</a></p>
  </div>
  <div class="table-wrap" style="margin-bottom:18px;">
    <table aria-label="Steps completed for ${esc(night.night)}">
      <thead><tr><th>Step</th><th>Completed</th></tr></thead>
      <tbody>
        ${stepRows}
      </tbody>
    </table>
  </div>
  <div class="table-wrap">
    <table aria-label="Omega events for ${esc(night.night)}">
      <thead><tr><th>Time</th><th>Case</th><th>Event</th><th>Detail</th></tr></thead>
      <tbody>
        ${eventRows}
      </tbody>
    </table>
  </div>
</div>`;
  }).join("\n");

  const script = `<script>
(function(){
  var active = { model: null, outcome: null };
  function apply(){
    var rows = document.querySelectorAll('tbody#session-rows tr[data-model]');
    rows.forEach(function(row){
      var ok = true;
      if (active.model && row.getAttribute('data-model') !== active.model) ok = false;
      if (active.outcome && row.getAttribute('data-outcome') !== active.outcome) ok = false;
      row.style.display = ok ? '' : 'none';
    });
    document.querySelectorAll('.filter-chip').forEach(function(btn){
      var kind = btn.getAttribute('data-filter');
      var val = btn.getAttribute('data-value');
      var on = (kind === 'model' && active.model === val) || (kind === 'outcome' && active.outcome === val);
      btn.style.outline = on ? '2px solid var(--accent, #3651D4)' : '';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var status = document.getElementById('filter-status');
    if (status) {
      var parts = [];
      if (active.model) parts.push('model=' + active.model);
      if (active.outcome) parts.push('outcome=' + active.outcome);
      status.textContent = parts.length ? ('Filters: ' + parts.join(', ')) : 'Showing all sessions.';
    }
  }
  document.querySelectorAll('.filter-chip').forEach(function(btn){
    btn.addEventListener('click', function(){
      var kind = btn.getAttribute('data-filter');
      var val = btn.getAttribute('data-value');
      if (kind === 'model') active.model = (active.model === val) ? null : val;
      if (kind === 'outcome') active.outcome = (active.outcome === val) ? null : val;
      apply();
    });
  });
  var clearBtn = document.getElementById('clear-filters');
  if (clearBtn) clearBtn.addEventListener('click', function(){ active.model=null; active.outcome=null; apply(); });
})();
</script>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Backtrack: Tirion and Omega</title>
  <meta name="description" content="Every Tirion session and every Omega journal event across all nights.">
  <style>
${options.css}
  </style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <div class="page sheet frame-top">
<main id="main">
  <header class="masthead sheet-section" style="padding-top:0;padding-bottom:0;">
    <div class="masthead-top">
      <p class="brand"><a href="index.html"><span class="brand-mark" aria-hidden="true"></span>Backtrack</a></p>
      <nav class="nav" aria-label="Site">
        <a href="index.html">Latest night</a>
        <a href="nights/index.html">Archive</a>
        <a href="tirion-omega.html" aria-current="page">Tirion and Omega</a>
        <a href="about.html">About</a>
      </nav>
    </div>
  </header>
  <div class="sheet-section">
    <p class="kicker">Operations</p>
    <h1>Tirion and Omega</h1>
    <p class="lede">Every Tirion session and every Omega journal event, across all nights. Decisions remain deterministic code; this page is the audit trail.</p>
    <p style="color:var(--muted);">${sessions.length} session${sessions.length === 1 ? "" : "s"} across ${omega.length} night${omega.length === 1 ? "" : "s"}.</p>
    <p style="color:var(--muted);">Models: ${renderCountChips("model", modelCounts)}</p>
    <p style="color:var(--muted);">Outcomes: ${renderCountChips("outcome", outcomeCounts)}</p>
  </div>
  <div class="sheet-section">
    <div class="section-header">
      <p class="kicker">Tirion sessions</p>
      <h2>Session log</h2>
      <p class="section-note">One row per attempt. Click a case to open its evidence page.</p>
    </div>
    <div style="margin-bottom:12px;">
      <span style="color:var(--muted); margin-right:8px;">Filter by model:</span>
      ${modelFilters || '<span class="muted">none</span>'}
    </div>
    <div style="margin-bottom:12px;">
      <span style="color:var(--muted); margin-right:8px;">Filter by outcome:</span>
      ${outcomeFilters || '<span class="muted">none</span>'}
      <button type="button" class="chip" id="clear-filters" style="margin-left:8px;">Clear</button>
    </div>
    <p id="filter-status" style="color:var(--muted); margin-bottom:12px;">Showing all sessions.</p>
    <div class="table-wrap">
      <table aria-label="Tirion sessions">
        <thead>
          <tr><th>Night</th><th>Case</th><th>Attempt</th><th>Model</th><th>Outcome</th><th>Duration</th><th>Tool calls</th><th>Session</th></tr>
        </thead>
        <tbody id="session-rows">
          ${rows || '<tr><td colspan="8" style="color:var(--muted);">No Tirion sessions found.</td></tr>'}
        </tbody>
      </table>
    </div>
  </div>
  ${omegaSections || '<div class="sheet-section"><p style="color:var(--muted);">No Omega journal data found.</p></div>'}
  <footer class="footer sheet-section">
    <p>Session rows come from <code>runs/&lt;night&gt;/cases/&lt;id&gt;/tirion-result.json</code>. Omega events come from <code>events.jsonl</code> and <code>journal/*.jsonl</code>.</p>
  </footer>
</main>
  </div>
${script}
</body>
</html>`;
}
function verifyNightLogStatus(nightDir: string): { status: string; errorReason?: string } | null {
  const eventsPath = path.join(nightDir, "events.jsonl");
  try {
    const result = verifyLogFile(eventsPath);
    if (result.status === "ok") {
      return { status: `ok (${result.chainedLines} chained lines, ${result.unchainedLines} unchained)` };
    }
    const reason = result.errorReason ? `: ${result.errorReason}` : "";
    const line = result.errorLine ? ` at line ${result.errorLine}` : "";
    return { status: `broken${line}${reason}` , errorReason: result.errorReason };
  } catch {
    return null;
  }
}

export function renderLogPage(
  night: string,
  logText: string,
  options: { css: string; verify: { status: string } | null },
): string {
  const lines = logText.split(/\r?\n/);
  // drop a single trailing empty line from final newline
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  const renderedLines = lines.map((line) => {
    return `<div class="log-line" data-line="${esc(line.toLowerCase())}">${esc(line)}</div>`;
  }).join("\n");

  const chips = ["NIGHT_START", "FIX_FAILED", "PR_READY", "RESUMED", "REFIX", "MODEL_SWITCH", "NIGHT_END"];
  const chipHtml = chips
    .map((c) => `<button type="button" class="chip log-chip" data-chip="${esc(c)}">${esc(c)}</button>`)
    .join("\n      ");

  const verifyHtml = options.verify
    ? `<p style="color:var(--muted);">Hash-chain status: <span class="mono">${esc(options.verify.status)}</span></p>`
    : "";

  const script = `<script>
(function(){
  var activeChip = null;
  var filterInput = document.getElementById('log-filter');
  function apply(){
    var q = (filterInput && filterInput.value ? filterInput.value.toLowerCase() : '');
    var chip = activeChip ? activeChip.toLowerCase() : null;
    var rows = document.querySelectorAll('.log-line');
    rows.forEach(function(row){
      var text = row.getAttribute('data-line') || '';
      var ok = true;
      if (chip && text.indexOf(chip) < 0) ok = false;
      if (q && text.indexOf(q) < 0) ok = false;
      row.style.display = ok ? '' : 'none';
    });
    var status = document.getElementById('log-filter-status');
    if (status) {
      var parts = [];
      if (activeChip) parts.push('chip=' + activeChip);
      if (q) parts.push('text=' + q);
      status.textContent = parts.length ? ('Filter: ' + parts.join(', ')) : 'Showing all lines.';
    }
    document.querySelectorAll('.log-chip').forEach(function(btn){
      var on = btn.getAttribute('data-chip') === activeChip;
      btn.style.outline = on ? '2px solid var(--accent, #3651D4)' : '';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  if (filterInput) filterInput.addEventListener('input', apply);
  document.querySelectorAll('.log-chip').forEach(function(btn){
    btn.addEventListener('click', function(){
      var val = btn.getAttribute('data-chip');
      activeChip = (activeChip === val) ? null : val;
      apply();
    });
  });
  var clearBtn = document.getElementById('log-clear');
  if (clearBtn) clearBtn.addEventListener('click', function(){ activeChip = null; if (filterInput) filterInput.value=''; apply(); });
})();
</script>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Backtrack: Night log ${esc(night)}</title>
  <meta name="description" content="Full night log for ${esc(night)}.">
  <style>
${options.css}
.log-line { white-space: pre-wrap; word-break: break-word; padding: 2px 0; border-bottom: 1px solid rgba(28,34,48,0.04); font-family: var(--mono, ui-monospace, monospace); font-size: 12px; line-height: 1.5; }
.log-controls { margin-bottom: 12px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.log-controls input[type="text"] { background: transparent; color: inherit; border: 1px solid var(--hairline, #444); padding: 6px 10px; border-radius: 4px; min-width: 220px; }
  </style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <div class="page sheet frame-top">
<main id="main">
  <header class="masthead sheet-section" style="padding-top:0;padding-bottom:0;">
    <div class="masthead-top">
      <p class="brand"><a href="../../index.html"><span class="brand-mark" aria-hidden="true"></span>Backtrack</a></p>
      <nav class="nav" aria-label="Site">
        <a href="../../index.html">Latest night</a>
        <a href="../index.html">Archive</a>
        <a href="../../tirion-omega.html">Tirion and Omega</a>
        <a href="../../about.html">About</a>
      </nav>
    </div>
  </header>
  <div class="sheet-section">
    <p class="kicker">Night log</p>
    <h1>${esc(night)}</h1>
    <p class="lede">Raw <code>night.log</code> for this night. Use the filter to narrow by text or event marker.</p>
    ${verifyHtml}
    <p style="color:var(--muted);"><a href="${encodeURIComponent(night)}.html">Back to night report</a></p>
  </div>
  <div class="sheet-section">
    <div class="log-controls">
      <label for="log-filter" style="color:var(--muted);">Filter:</label>
      <input id="log-filter" type="text" placeholder="type to filter lines" aria-label="Filter log lines">
      ${chipHtml}
      <button type="button" class="chip" id="log-clear">Clear</button>
    </div>
    <p id="log-filter-status" style="color:var(--muted); margin-bottom:12px;">Showing all lines.</p>
    <div class="log-view" aria-label="Night log lines">
${renderedLines || '<div class="log-line" data-line="">(empty log)</div>'}
    </div>
  </div>
  <footer class="footer sheet-section">
    <p>Source: <code>runs/${esc(night)}/night.log</code></p>
  </footer>
</main>
  </div>
${script}
</body>
</html>`;
}

export async function loadNightLogText(nightDir: string): Promise<string> {
  const raw = await readTextIfExists(path.join(nightDir, "night.log"));
  return raw ?? "";
}

export function getNightLogVerifyStatus(nightDir: string): { status: string } | null {
  return verifyNightLogStatus(nightDir);
}
