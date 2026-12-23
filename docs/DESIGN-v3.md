# Backtrack site, design v3 (supersedes the visual rules in DESIGN.md; keep its data rules, states and copy rules)

Reference for quality and visual language: a dark "sheet" layout with dashed hairline frames, a serif display face over
a monospace UI, low-opacity animated dot fields, and one framed hero panel. Backtrack has its OWN concept and content;
do not copy any other product's text, logo, layout one-to-one or assets.

## Fonts (both SIL Open Font License 1.1, shipped with the site, no external requests)
- Display: **Source Serif 4** variable (`node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-opsz-normal.woff2`),
  weight 400, tight tracking: hero 72px / -0.03em / line-height 1.01; section titles 48px / -0.025em; card titles 28px.
- Everything else: **Geist Mono** variable (`node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2`):
  body 15px / line-height 26px / letter-spacing -0.03em; small 12px; kickers 12px UPPERCASE in muted colour.
- `backtrack site` copies both woff2 files and both LICENSE files into `site/fonts/`; CSS loads them with `@font-face`
  and `font-display: swap`, fallbacks Georgia and ui-monospace.

## Palette (dark only: it is a night shift)
bg #0C0C0D · panel #141416 · panel-2 #19191C · ink #F5F5F5 · muted #A3A3AA · hairline #2E2E31 (dashed 1px) ·
panel border #232326. Signal colours, always paired with a word: FROZE #E5534B · PROVEN #3DD68C ·
NEEDS YOU #F5A524 · UNPROVEN #8B8D98. Contrast for muted text on bg must be at least 7:1.

## Frame system ("sheet")
- Page container max 1680px with **dashed vertical hairlines** on its left and right edges, and each section separated by
  a **dashed horizontal hairline** that runs edge to edge; a 5px #2E2E31 dot sits at every intersection of section lines and
  side lines (absolutely positioned pseudo-elements).
- Header: wordmark "Backtrack" (Source Serif 4, 26px) with a small square glyph mark drawn in CSS (no logo images); nav links in
  Geist Mono 15px muted (Last night · Archive · How it works · GitHub); on the right a segmented button group with 1px panel
  borders: [status dot + "Last shift: 6 h 06 m"] [Morning report] [GitHub ->] (last one filled ink-on-bg).

## Home page (site/index.html), sections in order
1. **Hero (two columns on desktop)**: left kicker "A SECURITY NIGHT SHIFT FOR YOUR REGEXES", serif headline
   "One input should never freeze your server." Right: a mono paragraph (what the six agents do overnight, with
   **Tirion**, **Omega** and **SonarQube** in ink, rest muted), two buttons: primary filled "Read last night's report",
   secondary outlined "How it works", and a small muted line with the real numbers of the latest night.
   Behind the hero: an animated **dot field** canvas (see Motion).
2. **The Shift panel**: one large framed panel (radius 28px, panel background, 1px border, an inner top highlight made with a
   linear-gradient border, soft outer shadow) holding three columns:
   - left card "Night" (time range of the shift in IST): a timeline list of the night's real events with mono timestamps,
     status dots (pine done, amber needs you, red froze) and right-aligned small facts; footer chip "DONE 4 merged with proof".
   - centre: the **Freeze Dial**, an SVG stopwatch dial (tick marks every 6 degrees, longer every 30) with a needle that sweeps
     on page load from the worst "before" time to the "after" time of the night's worst case (log scale around the dial),
     a red arc for the before value, a green arc for after, and under it a mono label card: "41 s -> 0.2 ms / the night's
     worst regex, proven equivalent".
   - right card "Morning": what needs you (cases with decision needs-human) as rows, footer chip "REVIEW 2 cases".
3. **Six agents, a segmented strip** (01 Scout, 02 Prosecutor, 03 Tirion fixer, 04 Witness, 05 Gatekeeper, 06 Reporter):
   CSS-only tabs (radio inputs + labels, no JS); each tab panel shows what that agent did last night with real numbers
   from report.json, plus the tool it used (SonarQube API, recheck, Tirion, refa, SonarQube quality gate, Omega journal).
4. **Proof marquee**: a slow horizontally scrolling strip of real evidence lines (merged PRs, RESUMED lines, gate passes),
   each "time · event"; pauses on hover; static row under prefers-reduced-motion.
5. **The problem**: three large serif numbers with short mono captions and source links: "2019 Cloudflare, worldwide",
   "2016 Stack Overflow, 34 min", "163 ReDoS advisories so far in 2026"; plus "SonarQube rates S5852 CRITICAL".
6. **Pull the plug**: a terminal-style panel showing the real RESUMED log line and "no step repeated, no PR opened twice".
7. **Footer**: "Built with Tirion · Runs on Omega · Gated by SonarQube Cloud", repo link, report archive link.

## Report pages (night and case pages)
Keep the v2.1 structure (left rail, KPI band, Needs you / Failed / Freeze Meter / Merged / timelines / Numbers, case cards with
Before/After panel and fact grid), restyled with this font system and palette: case cards become panels (#141416, 1px
#232326 border, radius 16px), section dividers are dashed hairlines, KPI numbers in Source Serif 4 56px.

## Motion (all disabled under prefers-reduced-motion: reduce)
- Dot field: one small inline script (no libraries) draws a grid of dots on a canvas behind the hero and the Shift panel;
  dot size follows a slow moving radial "shadow" (like light drifting), canvas opacity 0.15, 30 fps max, paused when the
  tab is hidden. Pure CSS fallback: a radial-gradient dot pattern.
- Page load: hero text and panel fade in (opacity 0 to 1, 500 ms, staggered 80 ms).
- Freeze Dial needle sweep: 1.6 s ease-out on load.
- Proof marquee: 60 s linear infinite.
- The status dot in the header pulses gently (2 s).
No other motion. Total inline JS under 4 KB; the page must still read correctly with JS disabled.

## Copy rules
Same as DESIGN.md: real numbers, plain sentences, no hype words, no emoji, **no em dashes**.
