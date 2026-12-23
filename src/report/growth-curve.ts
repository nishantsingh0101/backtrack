import type { GrowthPoint } from "./types.js";
import { stripTrailingZerosAndDot } from "../util/strings.js";

const DEFAULT_WIDTH = 640;
const DEFAULT_HEIGHT = 260;
const PAD = { top: 20, right: 24, bottom: 40, left: 64 };

function clampPositive(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0.01;
  }
  return value;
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
  if (ms >= 1000) {
    const seconds = ms / 1000;
    return `${seconds >= 10 ? seconds.toFixed(0) : seconds.toFixed(1).replace(/\.0$/, "")} s`;
  }
  if (ms >= 10) {
    return `${ms.toFixed(0)} ms`;
  }
  if (ms >= 1) {
    return `${ms.toFixed(1).replace(/\.0$/, "")} ms`;
  }
  return `${stripTrailingZerosAndDot(ms.toFixed(2))} ms`;
}

export interface GrowthCurveOptions {
  width?: number;
  height?: number;
  title?: string;
}

/**
 * Renders a growth curve as an inline SVG with a log-scale y axis.
 * x axis: input length. y axis: milliseconds (log10).
 */
export function renderGrowthCurve(points: GrowthPoint[], options: GrowthCurveOptions = {}): string {
  const width = options.width ?? DEFAULT_WIDTH;
  const height = options.height ?? DEFAULT_HEIGHT;
  const title = options.title ?? "Growth curve";
  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;

  const sorted = [...points].sort((a, b) => a.len - b.len);
  const maxLen = Math.max(1, ...sorted.map((p) => p.len));
  const maxMs = Math.max(1, ...sorted.map((p) => p.ms));
  const minMs = 0.1;
  const maxLog = Math.log10(Math.max(maxMs, minMs * 10));
  const minLog = Math.log10(minMs);

  const xFor = (len: number): number => PAD.left + (len / maxLen) * plotW;
  const yFor = (ms: number): number => {
    const value = clampPositive(ms);
    const ratio = (Math.log10(value) - minLog) / (maxLog - minLog || 1);
    const clamped = Math.min(1, Math.max(0, ratio));
    return PAD.top + plotH - clamped * plotH;
  };

  const parts: string[] = [];
  parts.push(
    `<svg class="growth-curve" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="growth-title growth-desc">`,
  );
  parts.push(`<title id="growth-title">${escapeXml(title)}</title>`);
  parts.push(
    `<desc id="growth-desc">Growth curve showing input length on the x axis and runtime in milliseconds on a log scale y axis.</desc>`,
  );
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="none"/>`);

  // axes
  parts.push(
    `<line x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${PAD.top + plotH}" stroke="currentColor" stroke-width="1" opacity="0.35"/>`,
  );
  parts.push(
    `<line x1="${PAD.left}" y1="${PAD.top + plotH}" x2="${PAD.left + plotW}" y2="${PAD.top + plotH}" stroke="currentColor" stroke-width="1" opacity="0.35"/>`,
  );

  // y ticks
  const yTickValues: number[] = [];
  for (let exp = Math.floor(minLog); exp <= Math.ceil(maxLog); exp += 1) {
    const v = Math.pow(10, exp);
    if (v >= minMs && v <= Math.pow(10, maxLog)) {
      yTickValues.push(v);
    }
  }
  for (const tick of yTickValues) {
    const y = yFor(tick);
    parts.push(
      `<line x1="${PAD.left}" y1="${y.toFixed(2)}" x2="${(PAD.left + plotW).toFixed(2)}" y2="${y.toFixed(2)}" stroke="currentColor" stroke-width="1" opacity="0.08"/>`,
    );
    parts.push(
      `<text x="${PAD.left - 8}" y="${(y + 4).toFixed(2)}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.7">${escapeXml(formatMs(tick))}</text>`,
    );
  }

  // x ticks
  const xTicks = sorted.length > 0 ? sorted.map((p) => p.len) : [0, Math.round(maxLen / 2), maxLen];
  const uniqueXTicks = Array.from(new Set(xTicks)).sort((a, b) => a - b);
  for (const tick of uniqueXTicks) {
    const x = xFor(tick);
    parts.push(
      `<line x1="${x.toFixed(2)}" y1="${PAD.top + plotH}" x2="${x.toFixed(2)}" y2="${PAD.top + plotH + 4}" stroke="currentColor" stroke-width="1" opacity="0.35"/>`,
    );
    parts.push(
      `<text x="${x.toFixed(2)}" y="${PAD.top + plotH + 18}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.7">${tick}</text>`,
    );
  }

  // axis labels
  parts.push(
    `<text x="${PAD.left + plotW / 2}" y="${height - 4}" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.75">Input length (chars)</text>`,
  );
  parts.push(
    `<text x="14" y="${PAD.top + plotH / 2}" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.75" transform="rotate(-90 14 ${PAD.top + plotH / 2})">Time (log scale)</text>`,
  );

  if (sorted.length > 0) {
    const pathD = sorted
      .map((point, index) => {
        const cmd = index === 0 ? "M" : "L";
        return `${cmd} ${xFor(point.len).toFixed(2)} ${yFor(point.ms).toFixed(2)}`;
      })
      .join(" ");
    parts.push(
      `<path d="${pathD}" fill="none" stroke="var(--froze, #9B2C2C)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>`,
    );
    for (const point of sorted) {
      const cx = xFor(point.len);
      const cy = yFor(point.ms);
      parts.push(
        `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="2.5" fill="var(--froze, #9B2C2C)">` +
          `<title>${point.len} chars: ${escapeXml(formatMs(point.ms))}</title>` +
          `</circle>`,
      );
    }
  } else {
    parts.push(
      `<text x="${PAD.left + 8}" y="${PAD.top + 20}" font-size="12" fill="currentColor" opacity="0.7">No growth data.</text>`,
    );
  }

  parts.push(`</svg>`);
  return parts.join("");
}
