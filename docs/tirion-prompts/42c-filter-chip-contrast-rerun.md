Fix the visibility of the case table filters on the website (src/report/evidence.ts: EVIDENCE_CSS and renderCaseTable with its inline script). On the live page the filter chips are almost unreadable: .evidence-filter-chip sets no `color`, so browsers draw their default dark button text on the dark panel. Also, choosing a filter with 0 cases shows only the table header with no message, and the search placeholder is cut off.

Changes (CSS uses the theme variables: --bg #0C0C0D, --panel, --panel-2, --ink #F5F5F5, --muted #A3A3AA, --hairline #2E2E31):
1. .evidence-filter-chip: add `color: var(--ink);`, `border: 1px solid var(--hairline);` and keep the rest. :hover: `border-color: var(--muted);`. Add a visible keyboard focus style: `.evidence-filter-chip:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }`.
2. .evidence-filter-chip-active: `background: var(--ink); color: var(--bg); border-color: var(--ink);` so the selected chip is clearly highlighted. Make sure the script toggles this class on click (and sets aria-pressed="true"/"false" on the chips).
3. Chips whose count is 0 stay clickable but use `opacity: 0.6` (class .evidence-filter-chip-empty added at render time when the count is 0).
4. Empty state: right after the table, render `<p class="evidence-empty" hidden>No cases match this filter.</p>`; the script shows it when no row is visible after filtering and hides it otherwise. Style: color var(--muted); padding 16px 0; font-family var(--mono).
5. .evidence-filter-input: `min-width: 280px;` and change its placeholder to "Filter by file, regex or reason" (keep the input's aria-label).
Tests in src/report/evidence.test.ts: the CSS string contains `color: var(--ink)` inside the .evidence-filter-chip rule; renderCaseTable output contains the evidence-empty element and aria-pressed on the chips; a chip with count 0 gets evidence-filter-chip-empty.
Run `npx tsc --noEmit` and `npm test`; both must pass with 0 failures. Do not edit other files, README.md, docs/ or runs/. Do not commit.

For the zero-count test: build a small report in the test (no fixture) so that the counts are failed 2, merged 0, needs-human 1, not-reproduced 0, in progress 0; render renderCaseTable; find each chip by its own data attribute or label and assert the Failed and Needs you chips do NOT have evidence-filter-chip-empty while Merged, Not reproduced and In progress DO. Do not search the whole HTML string for the class.
Never run git stash, git checkout, git reset or git restore: keep all your edits in the working tree.
