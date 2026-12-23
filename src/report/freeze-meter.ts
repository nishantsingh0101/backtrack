import type { NightReport, ReportCase } from "./types.js";
import { stripTrailingZerosAndDot } from "../util/strings.js";

const MIN_MS = 0.01;
const MAX_MS = 10000;
const DEFAULT_WIDTH = 980;
const LEFT_PAD = 220;
const RIGHT_PAD = 180;
const TOP_PAD = 28;
const ROW_H = 40;
const BOTTOM_PAD = 36;
const AXIS_Y = 22;

function clampMs(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return MIN_MS;
  }
  return Math.min(MAX_MS, Math.max(MIN_MS, value));
}

function logX(ms: number, plotWidth: number): number {
  const clamped = clampMs(ms);
  const minLog = Math.log10(MIN_MS);
  const maxLog = Math.log10(MAX_MS);
  const ratio = (Math.log10(clamped) - minLog) / (maxLog - minLog);
  return LEFT_PAD + ratio * plotWidth;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return "0 ms";
  }
  if (ms >= 1000) {
    const seconds = ms / 1000;
    const label = seconds >= 10 ? seconds.toFixed(0) : seconds.toFixed(1).replace(/\.0$/, "");
    return `${label} s`;
  }
  if (ms >= 10) {
    return `${ms.toFixed(0)} ms`;
  }
  if (ms >= 1) {
    return `${ms.toFixed(1).replace(/\.0$/, "")} ms`;
  }
  return `${stripTrailingZerosAndDot(ms.toFixed(2))} ms`;
}

function shortLabel(reportCase: ReportCase): string {
  const base = reportCase.file.split("/").pop() ?? reportCase.file;
  return `${base}:${reportCase.line}`;
}

function tickValues(): number[] {
  return [0.01, 0.1, 1, 10, 100, 1000, 10000];
}

function tickLabel(ms: number): string {
  if (ms < 1) {
    return `${ms} ms`;
  }
  if (ms < 1000) {
    return `${ms} ms`;
  }
  return `${ms / 1000} s`;
}

export interface FreezeMeterOptions {
  width?: number;
  title?: string;
}

/**
 * Renders the Freeze Meter as an inline SVG.
 * Horizontal log-scale axis from 0.01 ms to 10 s.
 * Each case is a row: dark red tick at before, green tick at after, hairline gap.
 */
export function renderFreezeMeter(cases: ReportCase[], options: FreezeMeterOptions = {}): string {
  const width = options.width ?? DEFAULT_WIDTH;
  const plotWidth = width - LEFT_PAD - RIGHT_PAD;
  const title = options.title ?? "Freeze Meter";
  const visible = cases.filter((item) => item.beforeMs > 0 || item.afterMs > 0);
  const height = TOP_PAD + AXIS_Y + visible.length * ROW_H + BOTTOM_PAD;

  const parts: string[] = [];
  parts.push(
    `<svg class="freeze-meter" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="freeze-meter-title freeze-meter-desc">`,
  );
  parts.push(`<title id="freeze-meter-title">${escapeXml(title)}</title>`);
  parts.push(
    `<desc id="freeze-meter-desc">Log scale from 0.01 milliseconds to 10 seconds. Each row shows the before time in red and the after time in green, connected by a hairline.</desc>`,
  );
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="none"/>`);

  const axisY = TOP_PAD + AXIS_Y;
  parts.push(
    `<line x1="${LEFT_PAD}" y1="${axisY}" x2="${width - RIGHT_PAD}" y2="${axisY}" stroke="currentColor" stroke-width="1" opacity="0.35"/>`,
  );

  for (const tick of tickValues()) {
    const x = logX(tick, plotWidth);
    parts.push(
      `<line x1="${x.toFixed(2)}" y1="${axisY - 4}" x2="${x.toFixed(2)}" y2="${height - BOTTOM_PAD + 4}" stroke="currentColor" stroke-width="1" opacity="0.18"/>`,
    );
    parts.push(
      `<text x="${x.toFixed(2)}" y="${axisY - 8}" text-anchor="middle" font-size="16" fill="currentColor" opacity="0.75">${escapeXml(tickLabel(tick))}</text>`,
    );
  }

  visible.forEach((reportCase, index) => {
    const y = axisY + 22 + index * ROW_H;
    const beforeX = logX(reportCase.beforeMs, plotWidth);
    const afterX = logX(reportCase.afterMs, plotWidth);
    const label = shortLabel(reportCase);
    const rowLabel = `${label} ${reportCase.id}`;
    const valueLabel = `${formatMs(reportCase.beforeMs)} -> ${formatMs(reportCase.afterMs)}`;
    parts.push(
      `<text x="${LEFT_PAD - 10}" y="${(y + 5).toFixed(2)}" text-anchor="end" font-size="16" fill="currentColor" opacity="0.85">${escapeXml(label)}</text>`,
    );
    parts.push(
      `<line x1="${LEFT_PAD}" y1="${y.toFixed(2)}" x2="${(width - RIGHT_PAD).toFixed(2)}" y2="${y.toFixed(2)}" stroke="currentColor" stroke-width="1" opacity="0.08"/>`,
    );
    const left = Math.min(beforeX, afterX);
    const right = Math.max(beforeX, afterX);
    parts.push(
      `<line x1="${left.toFixed(2)}" y1="${y.toFixed(2)}" x2="${right.toFixed(2)}" y2="${y.toFixed(2)}" stroke="currentColor" stroke-width="2" opacity="0.45">` +
        `<title>${escapeXml(rowLabel)}: ${escapeXml(formatMs(reportCase.beforeMs))} to ${escapeXml(formatMs(reportCase.afterMs))}</title>` +
        `</line>`,
    );
    // before tick (red/oxblood)
    parts.push(
      `<line x1="${beforeX.toFixed(2)}" y1="${(y - 9).toFixed(2)}" x2="${beforeX.toFixed(2)}" y2="${(y + 9).toFixed(2)}" stroke="var(--froze, #9B2C2C)" stroke-width="2">` +
        `<title>Before: ${escapeXml(formatMs(reportCase.beforeMs))}</title>` +
        `</line>`,
    );
    // after tick (green/pine)
    parts.push(
      `<line x1="${afterX.toFixed(2)}" y1="${(y - 9).toFixed(2)}" x2="${afterX.toFixed(2)}" y2="${(y + 9).toFixed(2)}" stroke="var(--proven, #2F6B4F)" stroke-width="2">` +
        `<title>After: ${escapeXml(formatMs(reportCase.afterMs))}</title>` +
        `</line>`,
    );
    parts.push(
      `<text x="${(width - RIGHT_PAD + 10).toFixed(2)}" y="${(y + 5).toFixed(2)}" text-anchor="start" font-size="16" font-family="ui-monospace, monospace" fill="currentColor" opacity="0.85">${escapeXml(valueLabel)}</text>`,
    );
  });

  if (visible.length === 0) {
    parts.push(
      `<text x="${LEFT_PAD}" y="${axisY + 24}" font-size="12" fill="currentColor" opacity="0.7">No timing data.</text>`,
    );
  }

  parts.push(`</svg>`);
  return parts.join("");
}

export function renderFreezeMeterForReport(report: NightReport, options: FreezeMeterOptions = {}): string {
  const cases = report.cases.filter((item) => item.decision !== "not-reproduced" && (item.beforeMs > 0 || item.afterMs > 0));
  return renderFreezeMeter(cases, options);
}
