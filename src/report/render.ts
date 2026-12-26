import type { NightReport, ReportCase, ReportCounts, ReportEvent } from "./types.js";
import { renderFreezeMeter } from "./freeze-meter.js";
import { renderGrowthCurve } from "./growth-curve.js";
import { stripTrailingZerosAndDot, showInvisible } from "../util/strings.js";
import { renderJudgesBar, renderKpiTiles, renderCaseTable, EVIDENCE_CSS } from "./evidence.js";
import { nightLabel } from "./pipeline.js";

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
  /**
   * Pre-rendered pipeline strip HTML for a case page.
   */
  pipelineHtml?: string;
  /**
   * Optional link to the full night log page, shown on night report pages.
   */
  logPageHref?: string;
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

/**
 * Renders a decision reason for the case page. Long reasons are truncated with a
 * disclosure containing the full message.
 */
export function renderReason(reason: string): string {
  if (reason.length <= 160) {
    return esc(reason);
  }
  const short = reason.slice(0, 160).trim();
  return `${esc(short)}... <details class="reason-full"><summary>Full message</summary><pre>${esc(reason)}</pre></details>`;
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

function formatIstTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  const istMs = d.getTime() + (5 * 60 + 30) * 60 * 1000;
  const ist = new Date(istMs);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}`;
}

function formatIstClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  const istMs = d.getTime() + (5 * 60 + 30) * 60 * 1000;
  const ist = new Date(istMs);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:${pad(ist.getUTCSeconds())}`;
}

function runCommand(report: NightReport): string {
  if (report.until && report.until.trim().length > 0) {
    return `backtrack run --until ${report.until.trim()}`;
  }
  return "backtrack run";
}

function formatShiftRangeIst(report: NightReport): string {
  const start = formatIstTimeOnly(report.startedAt);
  if (!report.endedAt) {
    return `${start} IST, in progress`;
  }
  const end = formatIstTimeOnly(report.endedAt);
  return `${start} - ${end} IST`;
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
  return `${stripTrailingZerosAndDot(ms.toFixed(2))} ms`;
}

function formatFreezeMs(ms: number, attackTimeoutMs = 2000): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return "n/a";
  }
  if (ms >= attackTimeoutMs) {
    return "> 2 s";
  }
  return formatMs(ms);
}

function confirmedCases(report: NightReport): ReportCase[] {
  return report.cases.filter((c) => c.attackLength > 0 && c.decision !== "not-reproduced" && !isPendingCase(report, c));
}

function worstConfirmedCase(report: NightReport): ReportCase | undefined {
  const confirmed = confirmedCases(report);
  if (confirmed.length === 0) return undefined;
  let worst = confirmed[0];
  for (const c of confirmed) {
    if (c.beforeMs > worst.beforeMs) worst = c;
  }
  return worst;
}

function worstConfirmed(report: NightReport): { caseId: string; beforeMs: number; afterMs: number; inputLength: number } | undefined {
  const worst = worstConfirmedCase(report);
  if (!worst) return undefined;
  return {
    caseId: worst.id,
    beforeMs: worst.beforeMs,
    afterMs: worst.afterMs,
    inputLength: worst.attackLength,
  };
}

function isProvenFix(c: ReportCase): boolean {
  return c.decision === "merged" && c.equivalence.verdict === "equivalent";
}

function formatWorstFreeze(report: NightReport): string {
  const worst = worstConfirmedCase(report);
  if (!worst) {
    return "n/a";
  }
  if (isProvenFix(worst)) {
    return `${formatFreezeMs(worst.beforeMs)} -> ${formatMs(worst.afterMs)}`;
  }
  return `${formatFreezeMs(worst.beforeMs)} -> not fixed yet`;
}

function isPendingCase(report: NightReport, c: ReportCase): boolean {
  if (c.decision === "pending") return true;
  // Old data compatibility: a needs-human case with no reasons in an in-progress night is pending.
  return report.status === "in_progress" && c.decision === "needs-human" && c.reasons.length === 0;
}

function caseCounts(report: NightReport): ReportCounts {
  const found = report.cases.length;
  let merged = 0;
  let needsYou = 0;
  let failed = 0;
  let notReproduced = 0;
  let pending = 0;
  for (const reportCase of report.cases) {
    if (isPendingCase(report, reportCase)) {
      pending += 1;
      continue;
    }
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
  const confirmed = report.cases.filter((c) => c.attackLength > 0 && c.decision !== "not-reproduced" && !isPendingCase(report, c)).length;
  return {
    found,
    confirmed,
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
    case "pending":
      return { label: "IN PROGRESS", cls: "signal-changed" };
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
  <a href="${r}/tirion-omega.html">Tirion and Omega</a>
  <a href="${r}/about.html">About</a>
</nav>`;
}

function fontFaceCss(rootPath: string): string {
  const p = `${rootPath}/fonts`;
  return `@font-face{font-family:"Source Serif 4";font-style:normal;font-weight:200 900;font-display:swap;src:url("${p}/source-serif-4-latin-opsz-normal.woff2") format("woff2-variations");}
@font-face{font-family:"Geist Mono";font-style:normal;font-weight:100 900;font-display:swap;src:url("${p}/geist-mono-latin-wght-normal.woff2") format("woff2-variations");}`;
}

function pageShell(opts: {
  title: string;
  description: string;
  options: RenderOptions;
  body: string;
  includeDotScript?: boolean;
}): string {
  const css = opts.options.css ?? "";
  const r = root(opts.options);
  const fonts = fontFaceCss(r);
  const dotScript = opts.includeDotScript ? `
  <script>
(function(){if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;var c=document.getElementById('dot-field');if(!c||!c.getContext)return;var ctx=c.getContext('2d');var w=0,h=0,dpr=1,dots=[],t=0,raf=0,running=false;var gap=24;function resize(){var rect=c.parentElement.getBoundingClientRect();w=Math.max(1,Math.floor(rect.width));h=Math.max(1,Math.floor(rect.height));dpr=Math.min(2,window.devicePixelRatio||1);c.width=Math.floor(w*dpr);c.height=Math.floor(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);dots=[];for(var y=gap/2;y<h+gap;y+=gap){for(var x=gap/2;x<w+gap;x+=gap){dots.push(x,y);}}}
function draw(){if(!running)return;ctx.clearRect(0,0,w,h);t+=0.008;var cx=w*(0.35+0.25*Math.sin(t*0.7));var cy=h*(0.35+0.2*Math.cos(t*0.9));var r=Math.max(w,h)*0.35;ctx.fillStyle='#C9C5B8';for(var i=0;i<dots.length;i+=2){var x=dots[i],y=dots[i+1];var dx=x-cx,dy=y-cy;var dist=Math.sqrt(dx*dx+dy*dy);var n=dist/r;var size=n<1?(0.6+1.8*(1-n)) :0.55;var a=n<1?(0.08+0.55*(1-n)):0.08;ctx.globalAlpha=a;ctx.fillRect(x-size/2,y-size/2,size,size);}ctx.globalAlpha=1;raf=window.setTimeout(function(){raf=window.requestAnimationFrame(draw);},33);}
function start(){if(running)return;running=true;draw();}
function stop(){running=false;if(raf){window.cancelAnimationFrame(raf);window.clearTimeout(raf);raf=0;}}
document.addEventListener('visibilitychange',function(){if(document.hidden)stop();else start();});
window.addEventListener('resize',function(){resize();});
resize();start();})();
  </script>` : "";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(opts.title)}</title>
  <meta name="description" content="${esc(opts.description)}">
  <style>
${fonts}
${css}
${EVIDENCE_CSS}
  </style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <div class="page sheet frame-top">
${opts.body}
  </div>${dotScript}
</body>
</html>`;
}

function renderTopStrip(): string {
  return `<div class="top-strip">
  <p>One 33-character email froze a server for 6 seconds (zod, CVE-2023-4316). Backtrack fixes regexes like it overnight.</p>
</div>`;
}

function formatShiftLength(shiftHours: number): string {
  const totalMinutes = Math.max(0, Math.round(shiftHours * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) {
    return `${minutes} m`;
  }
  if (minutes === 0) {
    return `${hours} h`;
  }
  return `${hours} h ${String(minutes).padStart(2, "0")} m`;
}

function formatElapsedSince(startIso: string, endIso: string): string {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return "0 m";
  }
  const totalMinutes = Math.max(0, Math.round((end - start) / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) {
    return `${minutes} m`;
  }
  if (minutes === 0) {
    return `${hours} h`;
  }
  return `${hours} h ${String(minutes).padStart(2, "0")} m`;
}

function statusDotClass(status: NightReport["status"]): string {
  if (status === "error" || status === "permission") {
    return "red";
  }
  if (status === "in_progress") {
    return "amber";
  }
  return "";
}

function renderSiteMasthead(report: NightReport, options: RenderOptions): string {
  const r = root(options);
  const dotClass = statusDotClass(report.status);
  const shift = report.status === "in_progress"
    ? `running, ${formatElapsedSince(report.startedAt, report.endedAt ?? new Date().toISOString())}`
    : formatShiftLength(report.shiftHours);
  return `<header class="masthead sheet-section" style="padding-top:0;padding-bottom:0;">
  <div class="masthead-top">
    <p class="brand"><a href="${r}/index.html"><span class="brand-mark" aria-hidden="true"></span>Backtrack</a></p>
    <nav class="nav" aria-label="Site">
      <a href="${r}/index.html">Last night</a>
      <a href="${r}/nights/index.html">Archive</a>
      <a href="${r}/tirion-omega.html">Tirion and Omega</a>
      <a href="${r}/about.html">How it works</a>
      <a href="https://github.com/nishantsingh0101/backtrack">GitHub</a>
    </nav>
    <div class="header-right" aria-label="Status and actions">
      <span class="seg-btn"><span class="status-dot ${dotClass}" aria-hidden="true"></span>Last shift: ${esc(shift)}</span>
      <a class="seg-btn" href="${r}/index.html">Morning report</a>
      <a class="seg-btn seg-btn-filled" href="https://github.com/nishantsingh0101/backtrack">GitHub -&gt;</a>
    </div>
  </div>
</header>`;
}

function renderReportMasthead(report: NightReport, options: RenderOptions): string {
  const r = root(options);
  return `<header class="masthead">
  <div class="masthead-top">
    <p class="brand"><a href="${r}/index.html"><span class="brand-mark" aria-hidden="true"></span>Backtrack</a></p>
    <nav class="nav" aria-label="Site">
      <a href="${r}/index.html">Latest night</a>
      <a href="${r}/nights/index.html">Archive</a>
      <a href="${r}/about.html">About</a>
    </nav>
  </div>
</header>`;
}

function dialAngle(ms: number): number {
  // Log scale from 0.01ms (0deg) to 10000ms (360deg), clamped.
  const min = 0.01;
  const max = 10000;
  const v = Math.min(max, Math.max(min, ms > 0 ? ms : min));
  const minL = Math.log10(min);
  const maxL = Math.log10(max);
  const ratio = (Math.log10(v) - minL) / (maxL - minL);
  return -135 + ratio * 270; // -135deg (bottom-left) to +135deg (bottom-right)
}

function polar(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polar(cx, cy, r, endAngle);
  const end = polar(cx, cy, r, startAngle);
  const large = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${large} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function renderFreezeDialSvg(report: NightReport): string {
  const worst = worstConfirmedCase(report);
  const proven = worst ? isProvenFix(worst) : false;
  const beforeMs = worst ? worst.beforeMs : 0;
  const afterMs = worst && proven ? worst.afterMs : 0;
  const beforeAngle = dialAngle(beforeMs > 0 ? beforeMs : 0.01);
  // For an unfixed worst case keep the needle on the before value and hide the green "after" arc.
  const needleAngle = proven ? dialAngle(afterMs > 0 ? afterMs : 0.01) : beforeAngle;
  const cx = 170;
  const cy = 170;
  const r = 132;
  const ticks: string[] = [];
  for (let i = 0; i < 60; i += 1) {
    const angle = -135 + (i * 270) / 60;
    const long = i % 5 === 0;
    const r1 = r - (long ? 16 : 8);
    const r2 = r;
    const p1 = polar(cx, cy, r1, angle);
    const p2 = polar(cx, cy, r2, angle);
    const color = long ? "#8A8F9C" : "#C9C5B8";
    const sw = long ? 1.5 : 1;
    ticks.push(`<line x1="${p1.x.toFixed(2)}" y1="${p1.y.toFixed(2)}" x2="${p2.x.toFixed(2)}" y2="${p2.y.toFixed(2)}" stroke="${color}" stroke-width="${sw}" />`);
  }
  // labels
  const labels: Array<{ ms: number; text: string }> = [
    { ms: 0.01, text: "0.01ms" },
    { ms: 1, text: "1ms" },
    { ms: 100, text: "100ms" },
    { ms: 1000, text: "1s" },
    { ms: 10000, text: "10s" },
  ];
  const labelEls = labels.map((l) => {
    const a = dialAngle(l.ms);
    const p = polar(cx, cy, r - 48, a);
    return `<text x="${p.x.toFixed(2)}" y="${(p.y + 3).toFixed(2)}" text-anchor="middle" font-size="9" fill="#8A8F9C" font-family="Geist Mono, ui-monospace, monospace">${esc(l.text)}</text>`;
  }).join("");

  // arcs: before arc from min to before (red), after arc from min to after (green)
  const minAngle = -135;
  const beforeArc = beforeMs > 0 ? describeArc(cx, cy, r - 24, minAngle, beforeAngle) : "";
  const afterArc = proven && afterMs > 0 ? describeArc(cx, cy, r - 24, minAngle, needleAngle) : "";
  const needleEnd = polar(cx, cy, r - 36, needleAngle);
  const needleStart = polar(cx, cy, 14, needleAngle + 180);

  const title = worst
    ? (proven
      ? `Freeze dial showing ${formatMs(beforeMs)} before and ${formatMs(afterMs)} after`
      : `Freeze dial showing ${formatMs(beforeMs)} before and no proven fix yet`)
    : "Freeze dial with no measured case";

  return `<svg class="dial-svg freeze-dial" viewBox="0 0 340 320" role="img" aria-labelledby="freeze-dial-title freeze-dial-desc" data-before-angle="${beforeAngle.toFixed(2)}" data-after-angle="${needleAngle.toFixed(2)}">
  <title id="freeze-dial-title">Freeze Dial</title>
  <desc id="freeze-dial-desc">${esc(title)}</desc>
  <defs>
    <filter id="dial-glow" x="-10%" y="-10%" width="120%" height="130%">
      <feDropShadow dx="0" dy="0" stdDeviation="2" flood-color="#000" flood-opacity="0.4"/>
    </filter>
  </defs>
  <circle cx="${cx}" cy="${cy}" r="${r + 6}" fill="#FFFFFF" stroke="#E3E0D6" stroke-width="1"/>
  <circle cx="${cx}" cy="${cy}" r="${r - 44}" fill="none" stroke="#E3E0D6" stroke-width="1"/>
  ${ticks.join("\n  ")}
  ${labelEls}
  ${beforeArc ? `<path d="${beforeArc}" fill="none" stroke="#D2463F" stroke-width="5" stroke-linecap="round" opacity="0.9"/>` : ""}
  ${afterArc ? `<path d="${afterArc}" fill="none" stroke="#1E9E5A" stroke-width="5" stroke-linecap="round" opacity="0.95"/>` : ""}
  <g id="freeze-dial-needle" style="transform-origin:${cx}px ${cy}px; transform: rotate(${needleAngle.toFixed(2)}deg);">
    <line x1="${cx}" y1="${cy + 14}" x2="${cx}" y2="${cy - (r - 36)}" stroke="#1C2230" stroke-width="2" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="5" fill="#1C2230"/>
  </g>
  <circle cx="${cx}" cy="${cy}" r="2" fill="#F7F6F2"/>
  <text x="${cx}" y="${cy + 58}" text-anchor="middle" font-size="10" fill="#8A8F9C" font-family="Geist Mono, ui-monospace, monospace">BEFORE / AFTER</text>
</svg>`;
}

function renderFreezeDialBlock(report: NightReport): string {
  const worst = worstConfirmedCase(report);
  const proven = worst ? isProvenFix(worst) : false;
  const label = worst ? caseFileLabel(worst) : "no case";
  const before = worst ? formatFreezeMs(worst.beforeMs) : "n/a";
  const after = worst && proven ? formatMs(worst.afterMs) : "n/a";
  const note = worst
    ? (proven
      ? `${esc(label)} / the night's worst regex, proven equivalent`
      : `${esc(label)} / the night's worst regex, no proven fix yet`)
    : "No confirmed freeze recorded.";
  const readout = worst
    ? (proven
      ? `<span class="dial-main"><span class="dial-before">${esc(before)}</span> -&gt; <span class="dial-after">${esc(after)}</span></span>`
      : `<span class="dial-main"><span class="dial-before">${esc(before)}</span> -&gt; <span class="dial-after">not fixed yet</span></span>`)
    : `<span class="dial-main"><span class="dial-before">${esc(before)}</span> -&gt; <span class="dial-after">${esc(after)}</span></span>`;
  return `<div class="dial-wrap">
  <p class="dial-kicker">Freeze Dial</p>
  ${renderFreezeDialSvg(report)}
  <div class="dial-legend" aria-label="Dial legend">
    <span class="dial-legend-item"><span class="dial-swatch dial-swatch-before" aria-hidden="true"></span>FREEZE</span>
    <span class="dial-legend-item"><span class="dial-swatch dial-swatch-after" aria-hidden="true"></span>PROVEN</span>
  </div>
  <div class="dial-readout">
    ${readout}
    <span>${note}</span>
  </div>
</div>`;
}

function renderHero(report: NightReport, options: RenderOptions): string {
  const r = root(options);
  const c = caseCounts(report);
  const worst = formatWorstFreeze(report);
  const meta = `${c.found} regexes found, ${c.merged} merged with proof, ${c.needsYou} need you. Worst freeze: ${worst}.`;
  return `<section class="hero sheet-section" aria-label="Hero">
  <div class="hero-grid">
    <div class="hero-left">
      <p class="kicker reveal">A SECURITY NIGHT SHIFT FOR YOUR REGEXES</p>
      <h1 class="reveal reveal-d1">One input should never freeze your server.</h1>
    </div>
    <div class="hero-copy reveal reveal-d2">
      <p>Six agents scan for dangerous regexes overnight. <span class="ink">Tirion</span> rewrites the code, the witness proves the fix, and <span class="ink">SonarQube</span> gates the merge. <span class="ink">Omega</span> keeps the journal so a crash never repeats work.</p>
      <div class="hero-actions">
        <a class="btn-primary" href="${r}/nights/${encodeURIComponent(report.night)}.html">Read last night's report</a>
        <a class="btn-secondary" href="${r}/about.html">How it works</a>
      </div>
      <p class="hero-meta">${esc(meta)}</p>
    </div>
  </div>
</section>`;
}

function timelineDotClass(event: ReportEvent, report: NightReport): string {
  if (event.kind === "resumed" || event.kind === "crash" || event.kind === "failure" || event.kind === "retry") {
    return "amber";
  }
  if (event.kind === "note") {
    return "pine";
  }
  // look up case
  const c = event.caseId ? report.cases.find((x) => x.id === event.caseId) : undefined;
  if (c && c.decision === "failed") return "red";
  if (c && c.decision === "needs-human") return "amber";
  return "pine";
}

function timelineFact(event: ReportEvent, report: NightReport): string {
  const c = event.caseId ? report.cases.find((x) => x.id === event.caseId) : undefined;
  if (event.kind === "resumed") return "resumed";
  if (event.kind === "crash") return "crash";
  if (event.kind === "failure") return "failed";
  if (event.kind === "retry") return "retry";
  if (c) {
    if (c.decision === "merged") return formatMs(c.beforeMs) + " -> " + formatMs(c.afterMs);
    if (c.decision === "needs-human") return "needs you";
    if (c.decision === "failed") return "failed";
  }
  return "";
}

function shortEventText(event: ReportEvent): string {
  const t = event.text;
  return t.length > 86 ? t.slice(0, 83) + "..." : t;
}

function caseDecisionTime(report: NightReport, reportCase: ReportCase): string {
  if (reportCase.decidedAt) return reportCase.decidedAt;
  let latest: string | null = null;
  for (const ev of report.events) {
    if (ev.caseId !== reportCase.id) continue;
    if (!latest || new Date(ev.at).getTime() > new Date(latest).getTime()) {
      latest = ev.at;
    }
  }
  return latest ?? report.endedAt ?? report.startedAt;
}

function caseDisplayReason(report: NightReport, reportCase: ReportCase): string {
  if (isPendingCase(report, reportCase)) return "In progress";
  if (reportCase.reasons[0]) return reportCase.reasons[0];
  if (report.status !== "in_progress" && reportCase.decision === "needs-human") {
    return "Stopped before a decision";
  }
  return "Needs a human decision.";
}

function renderShiftPanel(report: NightReport, options: RenderOptions): string {
  const r = root(options);
  const c = caseCounts(report);
  const range = formatShiftRangeIst(report);
  // build timeline: include key events (resumed/crash/failure/retry) and one item per case; cap to 6
  const timelineEvents: Array<{ at: string; dot: string; text: string; fact: string }> = [];
  // Start event
  timelineEvents.push({ at: report.startedAt, dot: "pine", text: `Shift started, ${c.found} regexes queued`, fact: `${report.targets.length} repos` });
  for (const ev of report.events) {
    if (ev.kind === "crash" || ev.kind === "resumed" || ev.kind === "failure" || ev.kind === "retry") {
      timelineEvents.push({ at: ev.at, dot: timelineDotClass(ev, report), text: shortEventText(ev), fact: timelineFact(ev, report) });
    }
  }
  // add merged cases
  for (const rc of report.cases.filter((x) => x.decision === "merged").slice(0, 2)) {
    timelineEvents.push({ at: caseDecisionTime(report, rc), dot: "pine", text: `Merged ${caseFileLabel(rc)}`, fact: `${formatMs(rc.beforeMs)} -> ${formatMs(rc.afterMs)}` });
  }
  // add needs-human (not pending)
  for (const rc of report.cases.filter((x) => x.decision === "needs-human" && !isPendingCase(report, x)).slice(0, 1)) {
    timelineEvents.push({ at: caseDecisionTime(report, rc), dot: "amber", text: `Parked ${caseFileLabel(rc)} for review`, fact: "needs you" });
  }
  // add pending / in-progress
  for (const rc of report.cases.filter((x) => isPendingCase(report, x)).slice(0, 1)) {
    timelineEvents.push({ at: caseDecisionTime(report, rc), dot: "amber", text: `In progress ${caseFileLabel(rc)}`, fact: "in progress" });
  }
  // add failed
  for (const rc of report.cases.filter((x) => x.decision === "failed").slice(0, 1)) {
    timelineEvents.push({ at: caseDecisionTime(report, rc), dot: "red", text: `Failed ${caseFileLabel(rc)}`, fact: "failed" });
  }
  timelineEvents.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const capped = timelineEvents.slice(0, 7);
  const timelineHtml = capped.map((item) => {
    return `<li class="timeline-item">
      <span class="t-time">${esc(formatIstTimeOnly(item.at))}</span>
      <span class="t-dot ${esc(item.dot)}" aria-hidden="true"></span>
      <span class="t-text">${esc(item.text)}</span>
      <span class="t-fact">${esc(item.fact)}</span>
    </li>`;
  }).join("\n      ");

  const pendingCases = report.cases.filter((x) => isPendingCase(report, x));
  const needs = report.cases.filter((x) => (x.decision === "needs-human") && !isPendingCase(report, x));
  const morningItems = [
    ...pendingCases.map((rc) => ({ rc, reason: "In progress" })),
    ...needs.map((rc) => ({ rc, reason: caseDisplayReason(report, rc) })),
  ];
  const confirmedCount = report.counts.confirmed;
  const mergedCount = report.counts.merged;
  const failedCount = report.counts.failed;
  const allConfirmedMerged = confirmedCount > 0 && mergedCount === confirmedCount;
  const needsHtml = morningItems.length === 0
    ? (allConfirmedMerged
      ? `<p class="morning-empty">Nothing needs you. Every confirmed case was merged or closed with proof.</p>`
      : `<p class="morning-empty">Nothing is waiting for a human decision. ${failedCount} case(s) failed and ${mergedCount} were merged; each one is listed in the report with its reason.</p>`)
    : `<ul class="morning-list">
      ${morningItems.map(({ rc, reason }) => `<li class="morning-item">
        <span class="morning-item-file"><a class="case-link" href="${r}/cases/${encodeURIComponent(rc.id)}.html"><code>${esc(caseFileLabel(rc))}</code></a></span>
        <span class="morning-item-reason">${esc(reason)}</span>
      </li>`).join("\n      ")}
    </ul>`;

  const needsChip = needs.length > 0
    ? `<span class="chip chip-amber">REVIEW ${needs.length} case${needs.length === 1 ? "" : "s"}</span>`
    : pendingCases.length > 0
      ? `<span class="chip chip-amber">IN PROGRESS ${pendingCases.length} case${pendingCases.length === 1 ? "" : "s"}</span>`
      : (allConfirmedMerged
        ? `<span class="chip chip-pine">CLEAR 0 cases</span>`
        : `<span class="chip chip-slate">NONE WAITING</span>`);

  return `<section class="sheet-section reveal reveal-d2" aria-label="The shift">
  <div class="section-header">
    <p class="kicker">The Shift</p>
    <h2>One night, end to end.</h2>
    <p class="section-note">Real timings and decisions from the latest recorded night. No numbers are invented.</p>
  </div>
  <div class="panel shift-panel">
    <div class="shift-grid">
      <div class="shift-card">
        <p class="shift-card-title">Night</p>
        <p class="shift-card-sub">${esc(range)}</p>
        <ul class="timeline-list">
      ${timelineHtml}
        </ul>
        <div class="card-footer">
          <span class="chip chip-pine">DONE ${c.merged} merged with proof</span>
        </div>
      </div>
      <div class="shift-card">
        ${renderFreezeDialBlock(report)}
      </div>
      <div class="shift-card">
        <p class="shift-card-title">Morning</p>
        <p class="shift-card-sub">What needs you</p>
        ${needsHtml}
        <div class="card-footer">
          ${needsChip}
        </div>
      </div>
    </div>
  </div>
</section>`;
}

function renderAgentTabs(report: NightReport): string {
  const c = caseCounts(report);
  const worst = formatWorstFreeze(report);
  const confirmed = c.confirmed;
  const needs = c.needsYou;
  const failed = c.failed;
  const merged = c.merged;
  const resumedCount = report.events.filter((e) => e.kind === "resumed").length;
  const crashCount = report.events.filter((e) => e.kind === "crash").length;

  const panels = [
    {
      name: "Scout",
      title: "Scout finds the dangerous regexes.",
      desc: "Reads SonarQube for S5852 and S8786 findings, then scans the target code for regex literals. The night's work starts from real issues, not guesses.",
      facts: [
        { label: "Regexes found", value: String(c.found) },
        { label: "Targets scanned", value: String(report.targets.length) },
        { label: "Rules", value: "S5852, S8786" },
      ],
      tool: "SonarQube API + local scan",
    },
    {
      name: "Prosecutor",
      title: "Prosecutor proves the freeze.",
      desc: "Builds an attack string and measures growth in a child process with a hard timeout. A case is only real when the slowdown is measured, not when a model suspects it.",
      facts: [
        { label: "Confirmed dangerous", value: String(confirmed) },
        { label: "Worst freeze", value: worst },
        { label: "Attack runs in", value: "child process with timeout" },
      ],
      tool: "recheck + timed child process",
    },
    {
      name: "Tirion fixer",
      title: "Tirion rewrites the regex.",
      desc: "Hands the case to Tirion in an isolated git worktree and branch. The fix is a code change, not advice. Tirion gets the evidence and the failing pattern, then edits the source.",
      facts: [
        { label: "Cases sent to fixer", value: String(confirmed) },
        { label: "Merged after proof", value: String(merged) },
        { label: "Needed another look", value: String(needs + failed) },
      ],
      tool: "Tirion",
    },
    {
      name: "Witness",
      title: "Witness checks the proof.",
      desc: "Runs the attack again, checks equivalence, and runs tests. A rewrite only moves forward when the slowdown is gone and the behavior is safe.",
      facts: [
        { label: "Proven fixes", value: String(merged) },
        { label: "Needs human review", value: String(needs) },
        { label: "Failed", value: String(failed) },
      ],
      tool: "recheck + tests",
    },
    {
      name: "Gatekeeper",
      title: "Gatekeeper decides the merge.",
      desc: "Opens or reuses a pull request and reads the SonarQube quality gate. Merges only happen on proof: fixed attack, equivalent behavior, tests pass, gate clean.",
      facts: [
        { label: "Merged", value: String(merged) },
        { label: "Quality gate", value: merged > 0 ? "OK on merged cases" : "no merge" },
        { label: "Parked", value: String(needs + failed) },
      ],
      tool: "SonarQube quality gate + GitHub",
    },
    {
      name: "Reporter",
      title: "Reporter writes the morning report.",
      desc: "Builds this page from the journal and events, never from memory. Every claim links to evidence written during the run.",
      facts: [
        { label: "Journal events", value: String(report.events.length) },
        { label: "Crashes recovered", value: String(resumedCount) },
        { label: "Crash events", value: String(crashCount) },
      ],
      tool: "Omega journal + report renderer",
    },
  ];

  const radios = panels.map((_, i) => `<input type="radio" name="agent-tabs" id="agent-tab-${i}"${i === 0 ? " checked" : ""}>`).join("\n    ");
  const labels = panels.map((p, i) => `<label for="agent-tab-${i}">
      <span class="tab-num">0${i + 1}</span>
      <span class="tab-name">${esc(p.name)}</span>
    </label>`).join("\n    ");
  const panelHtml = panels.map((p, i) => `<div class="agent-panel" id="agent-panel-${i}">
      <p class="agent-panel-title">${esc(p.title)}</p>
      <p class="agent-panel-desc">${esc(p.desc)}</p>
      <ul class="agent-facts">
        ${p.facts.map((f) => `<li><span class="agent-fact-label">${esc(f.label)}</span><span class="agent-fact-value">${esc(f.value)}</span></li>`).join("\n        ")}
      </ul>
      <p class="agent-tool"><strong>Tool:</strong> ${esc(p.tool)}</p>
    </div>`).join("\n    ");

  return `<section class="sheet-section reveal reveal-d3" aria-label="Six agents">
  <div class="section-header">
    <p class="kicker">Six agents</p>
    <h2>Each one does a small job well.</h2>
    <p class="section-note">A plain pipeline with proof between steps. Click a tab to see what that agent did last night.</p>
  </div>
  <div class="agent-tabs">
    ${radios}
    <div class="agent-tab-labels" aria-label="Agent tabs">
    ${labels}
    </div>
    <div class="agent-panels">
    ${panelHtml}
    </div>
  </div>
</section>`;
}

function renderProofMarquee(report: NightReport): string {
  const items: Array<{ time: string; text: string; dot: string }> = [];
  for (const rc of report.cases.filter((c) => c.decision === "merged")) {
    items.push({ time: formatIstTimeOnly(report.endedAt ?? report.startedAt), text: `merged ${caseFileLabel(rc)} (${formatMs(rc.beforeMs)} -> ${formatMs(rc.afterMs)})`, dot: "pine" });
  }
  for (const rc of report.cases.filter((c) => c.decision === "needs-human")) {
    items.push({ time: formatIstTimeOnly(report.endedAt ?? report.startedAt), text: `needs review ${caseFileLabel(rc)} (${rc.equivalence.verdict})`, dot: "amber" });
  }
  for (const rc of report.cases.filter((c) => c.decision === "failed")) {
    items.push({ time: formatIstTimeOnly(report.endedAt ?? report.startedAt), text: `failed ${caseFileLabel(rc)}`, dot: "red" });
  }
  for (const ev of report.events.filter((e) => e.kind === "resumed")) {
    items.push({ time: formatIstTimeOnly(ev.at), text: ev.text, dot: "amber" });
  }
  if (items.length === 0) {
    items.push({ time: formatIstTimeOnly(report.startedAt), text: "quiet night, no dangerous regex confirmed", dot: "pine" });
  }
  // duplicate for seamless loop
  const doubled = [...items, ...items];
  const track = doubled.map((it) => `<span class="marquee-item"><span class="m-dot ${it.dot === "pine" ? "" : it.dot}" aria-hidden="true"></span><span class="m-time">${esc(it.time)}</span><span class="m-text">${esc(it.text)}</span></span>`).join("\n        ");
  const staticLines = items.map((it) => `<p><span class="mono">${esc(it.time)}</span> - ${esc(it.text)}</p>`).join("\n    ");
  return `<section class="sheet-section reveal reveal-d4" aria-label="Proof">
  <div class="section-header">
    <p class="kicker">Proof</p>
    <h2>Evidence, not promises.</h2>
  </div>
  <div class="marquee" aria-label="Proof marquee">
    <div class="marquee-track">
        ${track}
    </div>
  </div>
  <div class="marquee-static" aria-label="Proof list">
    ${staticLines}
  </div>
</section>`;
}

function renderProblemSection(): string {
  return `<section class="sheet-section" aria-label="The problem">
  <div class="section-header">
    <p class="kicker">The problem</p>
    <h2>A bad regex is a small bug with a big blast radius.</h2>
  </div>
  <div class="problem-grid">
    <div class="problem-stat">
      <p class="problem-number">2019</p>
      <p class="problem-caption">Cloudflare, worldwide. A WAF regex backtracked and exhausted CPU for about 27 minutes. <a href="https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/">Source</a></p>
    </div>
    <div class="problem-stat">
      <p class="problem-number">2016</p>
      <p class="problem-caption">Stack Overflow, 34 min. A whitespace-trimming regex hit a malformed post and took the site down. <a href="https://stackoverflow.blog/2016/07/20/outage-postmortem-july-20-2016/">Source</a></p>
    </div>
    <div class="problem-stat">
      <p class="problem-number">163</p>
      <p class="problem-caption">ReDoS advisories published in 2026 so far (CWE-1333, GitHub Advisory Database). <a href="https://github.com/advisories?query=type%3Areviewed+ecosystem%3Anpm+cwe%3A1333">Source</a></p>
    </div>
  </div>
  <p class="problem-note">SonarQube rates S5852 as CRITICAL. <a href="https://rules.sonarsource.com/javascript/RSPEC-5852/">Rule S5852</a></p>
</section>`;
}

function renderPullThePlug(report: NightReport): string {
  const cmd = runCommand(report);
  const resumedIndex = report.events.findIndex((e) => e.kind === "resumed");
  let lines = "";
  if (resumedIndex === -1) {
    lines = `    <p class="terminal-line terminal-dim">No crash this night. Run backtrack drill to pull the plug yourself.</p>`;
  } else {
    let start = 0;
    for (let i = resumedIndex - 1; i >= 0; i -= 1) {
      if (report.events[i]?.kind === "crash") {
        start = i;
        break;
      }
    }
    const end = Math.min(report.events.length, resumedIndex + 2);
    const slice = report.events.slice(start, end);
    lines = slice
      .map((e) => {
        const t = formatIstClock(e.at);
        const cls = e.kind === "resumed" ? "terminal-line terminal-resumed" : "terminal-line terminal-dim";
        return `    <p class="${cls}">[${esc(t)}] ${esc(e.text)}</p>`;
      })
      .join("\n");
  }
  return `<section class="sheet-section" aria-label="Pull the plug">
  <div class="section-header">
    <p class="kicker">Pull the plug</p>
    <h2>Crash in the middle. Finish in the morning.</h2>
    <p class="section-note">Each case is a durable task with a file journal. A crash resumes from the last completed step.</p>
  </div>
  <div class="terminal" aria-label="Resume log">
    <div class="terminal-bar" aria-hidden="true">
      <span class="terminal-dot"></span><span class="terminal-dot"></span><span class="terminal-dot"></span>
    </div>
    <p class="terminal-line"><span class="terminal-prompt">$</span> <span class="terminal-cmd">${esc(cmd)}</span></p>
${lines}
  </div>
</section>`;
}

function renderSiteFooter(options: RenderOptions): string {
  const r = root(options);
  return `<footer class="site-footer sheet-section">
  <p>Built with Tirion. Runs on Omega. Gated by SonarQube Cloud.</p>
  <div class="footer-links">
    <a href="https://github.com/nishantsingh0101/backtrack">GitHub</a>
    <a href="${r}/nights/index.html">Report archive</a>
  </div>
</footer>`;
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
  const budgetNight = report.budget?.night ?? report.maxUsdPerNight;
  const spentLine = budgetNight !== undefined
    ? `<span>Spent $${report.costUsd.toFixed(2)} of $${budgetNight.toFixed(2)}</span>`
    : "";
  return `<div class="status-line">
  <span class="status-badge status-${esc(report.status)}">${esc(statusLabel(report.status))}</span>
  <span>${timeNote}</span>
  <span>Shift length: <span class="num">${esc(String(report.shiftHours))}</span> hours</span>
  ${spentLine}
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
  const worst = worstConfirmedCase(report);
  const worstValue = worst
    ? (isProvenFix(worst)
      ? `<span class="kpi-value">${esc(formatFreezeMs(worst.beforeMs))}</span>
    <span class="kpi-delta">-&gt; ${esc(formatMs(worst.afterMs))}</span>`
      : `<span class="kpi-value">${esc(formatFreezeMs(worst.beforeMs))}</span>
    <span class="kpi-delta">-&gt; not fixed yet</span>`)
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
  const w = worstConfirmedCase(report);
  if (!w) {
    return "";
  }
  const proven = isProvenFix(w);
  const ratio = proven && w.afterMs > 0 ? (w.beforeMs / w.afterMs) : 0;
  const ratioNote = ratio > 0 ? ` (${esc(formatFreezeMs(w.beforeMs))} to ${esc(formatMs(w.afterMs))})` : "";
  const headline = proven
    ? `A ${w.attackLength}-character input froze it for ${esc(formatFreezeMs(w.beforeMs))}, now ${esc(formatMs(w.afterMs))}`
    : `A ${w.attackLength}-character input froze it for ${esc(formatFreezeMs(w.beforeMs))}, not fixed yet`;
  return `<div class="section sheet-section" id="worst-freeze">
  <div class="section-header">
    <p class="kicker">The night's worst regex</p>
    <h2>${headline}</h2>
    <p class="section-note">Case <a href="#case-${esc(w.id)}"><code>${esc(w.id)}</code></a>${ratioNote}. The Freeze Meter below shows the distance.</p>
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
    case "pending":
      return { label: "IN PROGRESS", cls: "needs-you" };
    default:
      return { label: "UNPROVEN", cls: "unproven" };
  }
}

function renderCaseRow(reportCase: ReportCase, options: RenderOptions): string {
  const verdict = verdictWord(reportCase.decision);
  const needsAttention = reportCase.decision === "needs-human" || reportCase.decision === "failed";
  const whyLabel = reportCase.decision === "failed" ? "Why it failed" : "Why it needs you";
  const isStopped = reportCase.decision === "needs-human" && reportCase.reasons.length === 0;
  const why = needsAttention && (reportCase.reasons.length > 0 || isStopped)
    ? `<p class="case-why"><strong>${whyLabel}:</strong> ${esc(reportCase.reasons.length > 0 ? reportCase.reasons.join("; ") : "Stopped before a decision.")}</p>`
    : "";
  const diffExamples = reportCase.equivalence.examples.length > 0
    ? `<div class="fact">
      <span class="fact-label">Example inputs</span>
      <div class="fact-value">
        <ul class="example-chips">
          ${reportCase.equivalence.examples.map((e) => `<li><span class="example-chip">"${esc(showInvisible(e))}"</span></li>`).join("\n          ")}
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
    return `<div class="section sheet-section" id="needs-you">
  <div class="section-header">
    <p class="kicker">Needs you</p>
    <h2>Nothing needs you</h2>
    <p class="section-note">No confirmed case is waiting for a human decision.</p>
  </div>
</div>`;
  }
  return `<div class="section sheet-section" id="needs-you">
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
  return `<div class="section sheet-section" id="failed">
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
    return `<div class="section sheet-section" id="merged">
  <div class="section-header">
    <p class="kicker">Merged with proof</p>
    <h2>No merges this night</h2>
    <p class="section-note">No case met the merge bar: fixed attack, equivalent behavior, tests pass, SonarQube gate OK.</p>
  </div>
</div>`;
  }
  return `<div class="section sheet-section" id="merged">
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
  return `<div class="section sheet-section" id="freeze-meter">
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
    return `<div class="section sheet-section" id="what-went-wrong">
  <div class="section-header">
    <p class="kicker">What went wrong</p>
    <h2>No failures recorded</h2>
    <p class="section-note">No failure or retry events were recorded this night.</p>
  </div>
</div>`;
  }
  const rows = interesting.map((event) => renderEventRow(event)).join("\n    ");
  return `<div class="section sheet-section" id="what-went-wrong">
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
    return `<div class="section sheet-section" id="crash-resume">
  <div class="section-header">
    <p class="kicker">Crash and resume</p>
    <h2>No crashes, no resumes</h2>
    <p class="section-note">The night finished without a recorded crash or resume event.</p>
  </div>
</div>`;
  }
  return `<div class="section sheet-section" id="crash-resume">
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
  return `<div class="section sheet-section" id="numbers">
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
  return `<div class="section sheet-section">
  <div class="section-header">
    <p class="kicker">Quiet night</p>
    <h2>Quiet night. SonarQube flagged no new regexes on ${esc(targets)}.</h2>
  </div>
  <div class="empty-state">
    <p>No S5852 or S8786 findings needed action. The next shift runs on the configured nightly schedule (<code>${esc(runCommand(report))}</code>).</p>
  </div>
</div>`;
}

function renderErrorState(report: NightReport): string {
  const err = report.error;
  const agent = err?.agent ?? "unknown";
  const message = err?.message ?? "The run stopped before the report was completed.";
  const resume = err?.resumeCommand ?? runCommand(report);
  const lastEvent = report.events.length > 0 ? report.events[report.events.length - 1] : undefined;
  return `<div class="section sheet-section">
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
  return `<div class="section sheet-section">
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
  const w = worstConfirmedCase(report);
  const worst = w
    ? (isProvenFix(w)
      ? `${formatFreezeMs(w.beforeMs)} -> ${formatMs(w.afterMs)}`
      : `${formatFreezeMs(w.beforeMs)} -> not fixed yet`)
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
    <p class="rail-value" style="margin-top:8px; color:var(--muted); font-family:var(--mono);">Length: <span class="num">${esc(shift)}</span></p>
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
  const header = `<header class="masthead sheet-section" style="padding-top:0;padding-bottom:0;">
  <div class="masthead-top">
    <p class="brand"><a href="${r}/index.html"><span class="brand-mark" aria-hidden="true"></span>Backtrack</a></p>
    ${navLinks(options)}
  </div>
  ${top}
</header>`;

  const label = nightLabel(report.night);
  const nightLabelHtml = label ? ` <span class="night-label">${esc(label)}</span>` : "";

  const logLink = options.logPageHref
    ? `<p style="margin-top:10px;"><a href="${esc(options.logPageHref)}">Full log</a></p>`
    : "";
  const intro = `<div class="report-intro sheet-section">
  <p class="kicker">Regex Autopsy</p>
  <p class="report-night-id" style="margin:6px 0 0;color:var(--muted);font-size:13px;"><code>${esc(report.night)}</code>${nightLabelHtml}</p>
  <h1>${esc(headline(report))}</h1>
  <p class="lede">A night shift that finds dangerous regexes, proves the danger with a real attack, rewrites them with Tirion, and merges only what is proven.</p>
  ${personal ? `<p class="deck">${esc(personal)}</p>` : ""}
  ${renderStatusLine(report)}
  ${renderKpiBand(report)}
  ${logLink}
</div>`;

  const sections: string[] = [];

  if (report.status === "permission") {
    sections.push(renderPermissionState(report));
    sections.push(renderEvents(report));
    sections.push(renderNumbers(report));
  } else if (report.status === "error") {
    sections.push(renderErrorState(report));
    sections.push(renderNeedsYou(report, options));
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

  sections.push(`<footer class="footer sheet-section">
  <p>Every claim links to evidence written during the run. Decisions are made by deterministic checks, not by a model's opinion.</p>
  <p>Report data: <span class="mono">runs/${esc(report.night)}/report.json</span></p>
</footer>`);

  return `<main id="main">
  ${header}
  ${renderJudgesBar()}
  <div class="sheet-section" style="padding-top:24px;">
    <div class="report-layout">
      ${renderRail(report)}
      <div class="main-col">
        ${intro.replace('class="report-intro sheet-section"', 'class="report-intro" style="padding-top:0;border-bottom:1px dashed var(--hairline);padding-bottom:24px;margin-bottom:0;"')}
${renderKpiTiles(report)}${renderCaseTable(report, { casePageHref: (id) => `${r}/cases/${encodeURIComponent(id)}.html` })}
${sections.join("\n")}
      </div>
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
  const body = `<main id="main">
  ${renderSiteMasthead(report, options)}
  ${renderJudgesBar()}
  ${renderTopStrip()}
  <div class="dot-field-wrap">
    <canvas id="dot-field" class="dot-field" aria-hidden="true"></canvas>
    <div class="dot-field-fallback" aria-hidden="true"></div>
    ${renderHero(report, options)}
    ${renderShiftPanel(report, options)}
  </div>
  ${renderAgentTabs(report)}
  ${renderProofMarquee(report)}
  ${renderProblemSection()}
  ${renderPullThePlug(report)}
  ${renderSiteFooter(options)}
</main>`;
  return pageShell({
    title: `Backtrack: Morning report ${report.night}`,
    description: headline(report),
    options,
    body,
    includeDotScript: true,
  });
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
          const label = nightLabel(entry.night);
          const labelHtml = label ? ` <span class="night-label">${esc(label)}</span>` : "";
          return `<tr>
  <td><a href="${r}/nights/${encodeURIComponent(entry.night)}.html"><code>${esc(entry.night)}</code></a>${labelHtml}</td>
  <td><span class="tag">${esc(statusLabel(entry.status))}</span></td>
  <td>${esc(entry.headline)}</td>
</tr>`;
        })
        .join("\n");

  const body = `<main id="main">
  <header class="masthead sheet-section" style="padding-top:0;padding-bottom:0;">
    <div class="masthead-top">
      <p class="brand"><a href="${root(options)}/index.html"><span class="brand-mark" aria-hidden="true"></span>Backtrack</a></p>
      ${navLinks(options)}
    </div>
  </header>
  <div class="sheet-section">
    <p class="kicker">Archive</p>
    <h1>Night reports</h1>
    <p class="lede">Every night Backtrack scanned, with the evidence it produced.</p>
  </div>
  <div class="sheet-section">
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
  <footer class="footer sheet-section">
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
  const nightLabelText = nightLabel(report.night);
  const nightLabelHtml = nightLabelText ? ` <span class="night-label">${esc(nightLabelText)}</span>` : "";
  const growth = reportCase.growth.length > 0
    ? `<div class="sheet-section">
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
    ? `<p><strong>Example inputs that changed:</strong> ${reportCase.equivalence.examples.map((e) => `<code>${esc(showInvisible(e))}</code>`).join(", ")}</p>`
    : "";

  const body = `<main id="main">
  <header class="masthead sheet-section" style="padding-top:0;padding-bottom:0;">
    <div class="masthead-top">
      <p class="brand"><a href="${root(options)}/index.html"><span class="brand-mark" aria-hidden="true"></span>Backtrack</a></p>
      ${navLinks(options)}
    </div>
  </header>
  <div class="sheet-section">
    <p class="back-link"><a href="${root(options)}/nights/${encodeURIComponent(report.night)}.html">Back to night ${esc(report.night)}</a></p>
    <p class="kicker">Case file</p>
    <h1>${esc(caseFileLabel(reportCase))}</h1>
    <p class="lede">Case <code>${esc(reportCase.id)}</code> from night <code>${esc(report.night)}</code>${nightLabelHtml}. <span class="signal ${signal.cls}"><span class="signal-label">${signal.label}</span></span></p>
  </div>
  ${options.pipelineHtml ?? ""}

  <div class="sheet-section narrow">
    <div class="section-header">
      <p class="kicker">Location</p>
      <h2>Where the regex lives</h2>
    </div>
    <p style="color:var(--muted);"><code>${esc(reportCase.repo)}</code> - <code>${esc(caseFileLabel(reportCase))}</code></p>
    <p style="color:var(--muted);">Sonar rule: <code>${esc(reportCase.sonarRule)}</code> - issue: <code>${esc(reportCase.sonarIssueKey || "n/a")}</code></p>
    <p style="color:var(--muted);">Reachability: <span class="signal ${reportCase.reachability.label === "user-input" ? "signal-froze" : "signal-unproven"}">${esc(reportCase.reachability.label)}</span> - ${esc(reportCase.reachability.reason)}</p>
  </div>

  <div class="sheet-section">
    <div class="section-header">
      <p class="kicker">The rewrite</p>
      <h2>Before and after</h2>
    </div>
    ${renderRegexBlock(reportCase)}
  </div>

  <div class="sheet-section narrow">
    <div class="section-header">
      <p class="kicker">Attack</p>
      <h2>Measured slowdown</h2>
    </div>
    <p style="color:var(--muted);">Attack length: <span class="mono">${reportCase.attackLength}</span> characters.</p>
    <p style="color:var(--muted);">Before: <span class="mono signal-froze">${esc(formatMs(reportCase.beforeMs))}</span>. After: <span class="mono signal-proven">${esc(formatMs(reportCase.afterMs))}</span>.</p>
  </div>

  ${growth}

  <div class="sheet-section narrow">
    <div class="section-header">
      <p class="kicker">Proof</p>
      <h2>Equivalence, tests, gate</h2>
    </div>
    <p style="color:var(--muted);">Equivalence verdict: <span class="mono">${esc(reportCase.equivalence.verdict)}</span>${reportCase.equivalence.reason ? ` - ${esc(reportCase.equivalence.reason)}` : ""}</p>
    ${examples}
    <p style="color:var(--muted);">Tests: <span class="mono">${esc(reportCase.tests)}</span>. SonarQube quality gate: <span class="mono">${esc(reportCase.gate)}</span>.</p>
    <p style="color:var(--muted);">Decision: <span class="signal ${signal.cls}">${signal.label}</span>${reportCase.reasons.length > 0 ? ` - ${renderReason(reportCase.reasons.join("; "))}` : ""}</p>
  </div>

  <div class="sheet-section narrow">
    <div class="section-header">
      <p class="kicker">Evidence</p>
      <h2>Raw artifacts</h2>
    </div>
    <p style="color:var(--muted);">Tirion session: <code>${esc(reportCase.tirionSessionId || "n/a")}</code> (${reportCase.tirionAttempts} attempt${reportCase.tirionAttempts === 1 ? "" : "s"})</p>
    <p style="color:var(--muted);">Evidence directory: <code>${esc(reportCase.evidenceDir)}</code></p>
    ${reportCase.pr ? `<p style="color:var(--muted);">Pull request: <a href="${esc(reportCase.pr.url)}">PR #${reportCase.pr.number}</a></p>` : "<p style=\"color:var(--muted);\">Pull request: none.</p>"}
  </div>

  <footer class="footer sheet-section">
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
  <header class="masthead sheet-section" style="padding-top:0;padding-bottom:0;">
    <div class="masthead-top">
      <p class="brand"><a href="${root(options)}/index.html"><span class="brand-mark" aria-hidden="true"></span>Backtrack</a></p>
      ${navLinks(options)}
    </div>
  </header>
  <div class="sheet-section">
    <p class="kicker">About</p>
    <h1>A security night shift for dangerous regexes</h1>
    <p class="lede">Backtrack finds catastrophic-backtracking regexes, proves the danger with a real attack, rewrites them with Tirion, and merges only what is proven.</p>
  </div>

  <div class="sheet-section">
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
        <span class="about-fact-source">Source: <a href="https://stackoverflow.blog/2016/07/20/outage-postmortem-july-20-2016/">Stack Overflow postmortem</a></span>
      </li>
      <li class="about-fact">
        <span class="about-fact-stat">As of 2026-12-22, the GitHub Advisory Database listed 445 reviewed ReDoS advisories (CWE-1333), 237 rated high, and 163 published in 2026. SonarQube rates S5852 as CRITICAL.</span>
        <span class="about-fact-source">Sources: GitHub Advisory Database (CWE-1333) and SonarQube rules S5852, S8786.</span>
      </li>
    </ul>
  </div>

  <div class="sheet-section">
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
        <div class="pipeline-arrow" aria-hidden="true">-&gt;</div>
        <div class="pipeline-step">
          <span class="pipeline-step-name">Prosecutor</span>
          <span class="pipeline-step-desc">Builds an attack and measures growth in a child process with a hard timeout.</span>
        </div>
        <div class="pipeline-arrow" aria-hidden="true">-&gt;</div>
        <div class="pipeline-step">
          <span class="pipeline-step-name">Fixer</span>
          <span class="pipeline-step-desc">Hands the case to Tirion in an isolated git worktree and branch.</span>
          <span class="pipeline-step-mark">Tirion</span>
        </div>
        <div class="pipeline-arrow" aria-hidden="true">-&gt;</div>
        <div class="pipeline-step">
          <span class="pipeline-step-name">Witness</span>
          <span class="pipeline-step-desc">Checks the rewrite: safe, fast, equivalent, and tests pass.</span>
        </div>
        <div class="pipeline-arrow" aria-hidden="true">-&gt;</div>
        <div class="pipeline-step">
          <span class="pipeline-step-name">Gatekeeper</span>
          <span class="pipeline-step-desc">Opens or reuses a PR and reads the SonarQube quality gate. Merges only on proof.</span>
          <span class="pipeline-step-mark">SonarQube</span>
        </div>
        <div class="pipeline-arrow" aria-hidden="true">-&gt;</div>
        <div class="pipeline-step">
          <span class="pipeline-step-name">Reporter</span>
          <span class="pipeline-step-desc">Writes the morning report from the journal and events, never from memory.</span>
        </div>
      </div>
    </div>
    <p class="section-note">Models only write explanations. Decisions that merge code are deterministic checks.</p>
  </div>

  <div class="sheet-section narrow prose">
    <div class="section-header">
      <p class="kicker">Pull the plug</p>
      <h2>Crash and resume</h2>
    </div>
    <p>Each case runs as a durable Omega task with a file journal under <code>runs/&lt;night&gt;/journal/</code>. Every step has an idempotency key. Side effects (branch push, PR open, merge, comment) check GitHub before acting.</p>
    <p>If the process crashes, Backtrack plans recovery and replays unfinished cases from the journal. Completed steps are skipped, not repeated. The morning report records the resume event.</p>
    <p>Real resume log line:</p>
    <pre class="command-block"><code>RESUMED case=b10c88ef2201 at step=witness skipped=4 completed steps</code></pre>
  </div>

  <div class="sheet-section narrow prose">
    <div class="section-header">
      <p class="kicker">Safety</p>
      <h2>Proof before merge</h2>
    </div>
    <p>Attacks run only in child processes with timeouts and only against local clones of forks. No upstream PRs. No live services. The report never calls a regex exploitable without a reachability reason.</p>
  </div>

  <footer class="footer sheet-section">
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
        lines.push(`- Examples that changed: ${c.equivalence.examples.map((e) => `\`${showInvisible(e)}\``).join(", ")}`);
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

  const worstCase = worstConfirmedCase(report);
  if (report.worst) {
    lines.push("## The night's worst regex");
    lines.push("");
    if (worstCase && isProvenFix(worstCase)) {
      lines.push(`A ${report.worst.inputLength}-character input froze case ${report.worst.caseId} for ${formatFreezeMs(report.worst.beforeMs)}, now ${formatMs(report.worst.afterMs)}.`);
    } else if (worstCase) {
      lines.push(`A ${report.worst.inputLength}-character input froze case ${report.worst.caseId} for ${formatFreezeMs(report.worst.beforeMs)}, not fixed yet.`);
    } else {
      lines.push(`A ${report.worst.inputLength}-character input froze case ${report.worst.caseId} for ${formatFreezeMs(report.worst.beforeMs)}, now ${formatMs(report.worst.afterMs)}.`);
    }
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
  const budgetNight = report.budget?.night ?? report.maxUsdPerNight;
  if (budgetNight !== undefined) {
    lines.push(`- Spent: $${report.costUsd.toFixed(2)} of $${budgetNight.toFixed(2)}`);
  } else {
    lines.push(`- Cost: ${report.costUsd > 0 ? `$${report.costUsd.toFixed(2)}` : "n/a"}`);
  }
  lines.push("");

  return lines.join("\n");
}
