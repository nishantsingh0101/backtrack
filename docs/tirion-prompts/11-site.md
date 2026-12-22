# Task 11: morning report design system + project site
Read docs/DESIGN.md completely and follow it exactly; it overrides any default style you would choose.
- src/report/theme.css: the visual system as CSS variables (paper + night via prefers-color-scheme).
- src/report/freeze-meter.ts: inline SVG Freeze Meter (log scale 0.01 ms–10 s, before/after ticks per case) and
  src/report/growth-curve.ts (inline SVG, log-scale y), pure functions from data, with unit tests (snapshot the SVG).
- src/report/render.ts: templates for index / night / case / about pages and all five content states in the table.
- `backtrack site` writes `site/` from runs/; `backtrack report <night>` writes the night's morning-report.html with the
  same templates. No client-side JS required, no external fonts, no CSS framework.
- Add fixtures for each content state (tests render them and check key text, e.g. "Quiet night", "IN PROGRESS").
Acceptance: `npm test` passes; `node dist/cli.js site` produces the pages from fixture runs; no text overflows on a
390px viewport with a 200-character regex (use overflow-wrap:anywhere).
