import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NightReport } from "./types.js";
import {
  renderAboutHtml,
  renderCasePageHtml,
  renderIndexHtml,
  renderNightReportHtml,
  renderNightsIndexHtml,
  renderReportMarkdown,
  type NightIndexEntry,
} from "./render.js";
import { readJournalSteps, renderPipelineStrip } from "./pipeline.js";
import {
  collectOmegaEvents,
  collectSessions,
  getNightLogVerifyStatus,
  loadNightLogText,
  renderLogPage,
  renderTirionOmegaPage,
} from "./sessions.js";

async function readTextFile(filePath: string): Promise<string> {
  return fs.readFile(filePath, "utf8");
}

async function readJsonFile<T>(filePath: string): Promise<T> {
  const raw = await readTextFile(filePath);
  return JSON.parse(raw) as T;
}

async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

async function writeTextFile(filePath: string, content: string): Promise<void> {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, content, "utf8");
}

async function copyFile(src: string, dest: string): Promise<void> {
  await ensureDir(path.dirname(dest));
  await fs.copyFile(src, dest);
}

function getThemeCssPath(): string {
  // src/report/site.ts -> src/report/theme.css (works in tsx and built dist)
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.join(here, "theme.css");
}

function getSrcThemeCssFallbackPath(): string {
  // Fallback to source theme when running from dist but asset copy is missing.
  const here = path.dirname(fileURLToPath(import.meta.url));
  const distMarker = `${path.sep}dist${path.sep}report`;
  if (here.includes(distMarker)) {
    const srcHere = here.replace(distMarker, `${path.sep}src${path.sep}report`);
    return path.join(srcHere, "theme.css");
  }
  return path.join(here, "theme.css");
}

function getReportDir(): string {
  return path.dirname(fileURLToPath(import.meta.url));
}

function getRepoRootFromReportDir(): string {
  // src/report -> repo root
  return path.resolve(getReportDir(), "..", "..");
}

export async function loadThemeCss(): Promise<string> {
  try {
    return await readTextFile(getThemeCssPath());
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") throw err;
    // dist copy missing; fall back to source asset
    return readTextFile(getSrcThemeCssFallbackPath());
  }
}

function isNightReport(value: unknown): value is NightReport {
  if (!value || typeof value !== "object") {
    return false;
  }
  const v = value as Record<string, unknown>;
  return typeof v.night === "string" && typeof v.status === "string" && Array.isArray(v.cases);
}

async function collectNightReports(runsDir: string): Promise<NightReport[]> {
  let entries: Array<{ name: string; isDirectory: () => boolean }>;
  try {
    entries = await fs.readdir(runsDir, { withFileTypes: true });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return [];
    }
    throw err;
  }

  const reports: NightReport[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const reportPath = path.join(runsDir, entry.name, "report.json");
    try {
      const data = await readJsonFile<unknown>(reportPath);
      if (isNightReport(data)) {
        reports.push(data);
      }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOENT") {
        continue;
      }
      // Skip malformed reports but do not crash the whole site build.
      // The caller can validate reports separately.
      continue;
    }
  }

  reports.sort((a, b) => a.night.localeCompare(b.night));
  return reports;
}

function toIndexEntry(report: NightReport): NightIndexEntry {
  // Import headline logic indirectly by regenerating a minimal headline here to avoid circular concerns.
  const c = report.counts;
  let headlineText = `Last night: ${c.found} regexes found, ${c.merged} merged with proof, ${c.needsYou} need you.`;
  if (report.status === "empty") {
    const targets = report.targets.map((t) => t.repo).join(", ");
    headlineText = `Quiet night. SonarQube flagged no new regexes on ${targets || "the configured targets"}.`;
  } else if (report.status === "in_progress") {
    headlineText = `Night shift in progress: ${c.confirmed} dangerous regexes confirmed so far, ${c.merged} merged with proof.`;
  } else if (report.status === "error") {
    headlineText = `Night shift stopped: ${c.merged} merged with proof before the error.`;
  } else if (report.status === "permission") {
    headlineText = "Night shift could not start: a required permission is missing.";
  }
  return { night: report.night, status: report.status, headline: headlineText };
}

export interface WriteSiteResult {
  outDir: string;
  nights: string[];
  casePages: number;
}

export async function copySiteFonts(outDir: string, repoRoot = getRepoRootFromReportDir()): Promise<void> {
  const fontsOut = path.join(outDir, "fonts");
  await ensureDir(fontsOut);
  const sourceSerif = path.join(
    repoRoot,
    "node_modules",
    "@fontsource-variable",
    "source-serif-4",
  );
  const geistMono = path.join(
    repoRoot,
    "node_modules",
    "@fontsource-variable",
    "geist-mono",
  );
  const copies: Array<[string, string]> = [
    [path.join(sourceSerif, "files", "source-serif-4-latin-opsz-normal.woff2"), path.join(fontsOut, "source-serif-4-latin-opsz-normal.woff2")],
    [path.join(sourceSerif, "LICENSE"), path.join(fontsOut, "source-serif-4-LICENSE")],
    [path.join(geistMono, "files", "geist-mono-latin-wght-normal.woff2"), path.join(fontsOut, "geist-mono-latin-wght-normal.woff2")],
    [path.join(geistMono, "LICENSE"), path.join(fontsOut, "geist-mono-LICENSE")],
  ];
  for (const [src, dest] of copies) {
    await copyFile(src, dest);
  }
}

/**
 * Writes the static site into outDir from runsDir.
 * - site/index.html: latest night (top strip + report)
 * - site/nights/<date>.html for every night
 * - site/nights/index.html archive listing
 * - site/cases/<caseId>.html for every case
 * - site/about.html
 * - site/theme.css (copy of the source theme)
 */
export async function writeSite(runsDir: string, outDir: string): Promise<WriteSiteResult> {
  const css = await loadThemeCss();
  const reports = await collectNightReports(runsDir);

  await ensureDir(outDir);
  await ensureDir(path.join(outDir, "nights"));
  await ensureDir(path.join(outDir, "cases"));
  await ensureDir(path.join(outDir, "fonts"));

  // Copy theme.css as a standalone asset too (pages also inline it).
  await copyFile(getThemeCssPath(), path.join(outDir, "theme.css"));
  await copySiteFonts(outDir);

  const entries: NightIndexEntry[] = reports.map(toIndexEntry).reverse();

  // Nights and case pages
  let casePages = 0;
  for (const report of reports) {
    const nightHtml = renderNightReportHtml(report, { rootPath: "..", css, logPageHref: `${report.night}-log.html` });
    await writeTextFile(path.join(outDir, "nights", `${report.night}.html`), nightHtml);

    for (const reportCase of report.cases) {
      const journalPath = path.join(runsDir, report.night, "journal", `${reportCase.id}.jsonl`);
      const steps = await readJournalSteps(journalPath);
      const pipelineHtml = renderPipelineStrip(steps, { decision: reportCase.decision });
      const caseHtml = renderCasePageHtml(report, reportCase, { rootPath: "..", css, pipelineHtml });
      await writeTextFile(path.join(outDir, "cases", `${reportCase.id}.html`), caseHtml);
      casePages += 1;
    }
  }

  // Archive index
  const nightsIndexHtml = renderNightsIndexHtml(entries, { rootPath: "..", css });
  await writeTextFile(path.join(outDir, "nights", "index.html"), nightsIndexHtml);

  // About page
  const aboutHtml = renderAboutHtml({ rootPath: ".", css });
  await writeTextFile(path.join(outDir, "about.html"), aboutHtml);

  // Index: latest night, or an explicit empty placeholder.
  const latest = reports.length > 0 ? reports[reports.length - 1] : undefined;
  if (latest) {
    const indexHtml = renderIndexHtml(latest, { rootPath: ".", css, topStrip: true });
    await writeTextFile(path.join(outDir, "index.html"), indexHtml);
  } else {
    const placeholder: NightReport = {
      night: "no-nights",
      status: "empty",
      startedAt: new Date(0).toISOString(),
      shiftHours: 0,
      targets: [],
      counts: { found: 0, confirmed: 0, merged: 0, needsYou: 0, notReproduced: 0, failed: 0 },
      cases: [],
      events: [],
      costUsd: 0,
    };
    const indexHtml = renderIndexHtml(placeholder, { rootPath: ".", css, topStrip: true });
    await writeTextFile(path.join(outDir, "index.html"), indexHtml);
  }

  // Tirion and Omega page (all nights)
  const sessions = await collectSessions(runsDir);
  const omega = await collectOmegaEvents(runsDir);
  const omegaHtml = renderTirionOmegaPage(sessions, omega, { css });
  await writeTextFile(path.join(outDir, "tirion-omega.html"), omegaHtml);

  // Per-night log viewer pages
  for (const report of reports) {
    const nightDir = path.join(runsDir, report.night);
    const logText = await loadNightLogText(nightDir);
    const verify = getNightLogVerifyStatus(nightDir);
    const logHtml = renderLogPage(report.night, logText, { css, verify });
    await writeTextFile(path.join(outDir, "nights", `${report.night}-log.html`), logHtml);
  }

  return { outDir, nights: reports.map((r) => r.night), casePages };
}

/**
 * Writes morning-report.html and morning-report.md for a single night directory.
 * The night directory is expected to contain report.json.
 */
export async function writeMorningReport(nightDir: string): Promise<{ htmlPath: string; mdPath: string }> {
  const reportPath = path.join(nightDir, "report.json");
  const report = await readJsonFile<NightReport>(reportPath);
  const css = await loadThemeCss();

  // Self-contained: inline CSS, relative links point to sibling files when placed under site/,
  // but this report is written inside the night dir. Use "." as root and keep links relative.
  const html = renderNightReportHtml(report, { rootPath: ".", css, topStrip: false });
  const md = renderReportMarkdown(report);

  const htmlPath = path.join(nightDir, "morning-report.html");
  const mdPath = path.join(nightDir, "morning-report.md");
  await writeTextFile(htmlPath, html);
  await writeTextFile(mdPath, md);
  return { htmlPath, mdPath };
}

export type { NightReport } from "./types.js";
