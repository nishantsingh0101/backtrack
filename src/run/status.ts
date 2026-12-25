import fs from "node:fs";
import path from "node:path";
import type { NightReport, ReportCase } from "../report/types.js";

export type StatusOptions = {
  runsDir: string;
  night?: string;
};

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function readText(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return null;
  }
}

function tailLines(text: string, n: number): string[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  // drop trailing empty line from final newline
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines.slice(-n);
}

function newestNightDir(runsDir: string): string | null {
  if (!fs.existsSync(runsDir)) return null;
  const entries = fs.readdirSync(runsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .filter((name) => fs.existsSync(path.join(runsDir, name, "report.json")))
    .sort((a, b) => b.localeCompare(a));
  if (entries.length === 0) return null;
  return entries[0];
}

function caseStepFromLog(logText: string | null, caseId: string): string {
  if (!logText) return "unknown";
  const lines = logText.replace(/\r\n/g, "\n").split("\n");
  // find last mention of this case
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line.includes(caseId)) continue;
    const m = line.match(/\b(PROSECUTE|FIX|WITNESS|PR|GATE|DECIDE|SCOUT|REPORT)_START\b/);
    if (m) return m[1].toLowerCase();
    if (line.includes("RESUMED")) {
      const rm = line.match(/at step=(\S+)/);
      if (rm) return rm[1];
    }
    if (line.includes("FIX_FAILED")) return "fix";
    if (line.includes("CASE_FAILED")) return "failed";
    if (line.includes("PR_READY")) return "gate";
    if (line.includes("PARKED") || line.includes("MERGED")) return "decide";
  }
  return "unknown";
}

function pickInProgressCase(report: NightReport, logText: string | null): { c: ReportCase; step: string } | null {
  // Prefer a case explicitly pending.
  const pending = report.cases.filter((c) => c.decision === "pending");
  const candidate = pending[pending.length - 1] ?? null;
  if (candidate) {
    return { c: candidate, step: caseStepFromLog(logText, candidate.id) };
  }
  // If night is in progress but no pending case, show last case touched.
  if (report.status === "in_progress" && report.cases.length > 0) {
    const last = report.cases[report.cases.length - 1];
    return { c: last, step: caseStepFromLog(logText, last.id) };
  }
  return null;
}

function countFixed(report: NightReport): number {
  return report.cases.filter(
    (c) => c.decision !== "pending" && c.decision !== "not-reproduced" && c.after !== c.before,
  ).length;
}

function fmtCounts(report: NightReport): string {
  const c = report.counts;
  const fixed = countFixed(report);
  return `found=${c.found}, confirmed=${c.confirmed}, fixed=${fixed}, merged=${c.merged}, failed=${c.failed}, needs you=${c.needsYou}`;
}

export function runStatus(options: StatusOptions): string {
  const runsDir = options.runsDir;
  const night = options.night ?? newestNightDir(runsDir);
  if (!night) {
    return "No night runs found.";
  }
  const nightDir = path.join(runsDir, night);
  if (!fs.existsSync(nightDir)) {
    return `Night not found: ${night} (${nightDir})`;
  }

  const reportPath = path.join(nightDir, "report.json");
  const logPath = path.join(nightDir, "night.log");
  const pidPath = path.join(nightDir, "run.pid");

  const reportRaw = readText(reportPath);
  let report: NightReport | null = null;
  if (reportRaw) {
    try {
      report = JSON.parse(reportRaw) as NightReport;
    } catch {
      report = null;
    }
  }

  const logText = readText(logPath);
  const last5 = logText ? tailLines(logText, 5) : [];

  let alive = false;
  const pidRaw = readText(pidPath);
  if (pidRaw) {
    const pid = Number(pidRaw.trim());
    alive = isProcessAlive(pid);
  }

  const out: string[] = [];
  out.push(`night: ${night}`);
  out.push(`started at: ${report?.startedAt ?? "(unknown)"}`);
  out.push(`run process alive: ${alive ? "yes" : "no"}`);

  if (report) {
    const done = report.cases.filter((c) => c.decision !== "pending").length;
    const total = report.cases.length;
    const fixed = countFixed(report);
    out.push(`cases: ${fixed} / ${total} done (fixed/total)`);
    out.push(`counts: ${fmtCounts(report)}`);
    const inProgress = pickInProgressCase(report, logText);
    if (inProgress) {
      out.push(`in progress: ${inProgress.c.id} (${inProgress.c.file}:${inProgress.c.line}) step=${inProgress.step}`);
    } else {
      out.push("in progress: (none)");
    }
  } else {
    out.push("cases: (no report.json)");
    out.push("counts: (no report.json)");
    out.push("in progress: (no report.json)");
  }

  out.push("last 5 log lines:");
  if (last5.length === 0) {
    out.push("  (none)");
  } else {
    for (const line of last5) {
      out.push(`  ${line}`);
    }
  }

  return out.join("\n");
}
