# Fix catastrophic regex backtracking

## Case
- caseId: 8a4c8b81d282
- file: src/report/report.test.ts
- line: 343
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (343):   assert.match(css, /\.t-text\s*\{[^}]*grid-row:\s*1;[^}]*grid-column:\s*3;[^}]*overflow-wrap:\s*break-word/);
- full regex literal to replace: /\.t-text\s*\{[^}]*grid-row:\s*1;[^}]*grid-column:\s*3;[^}]*overflow-wrap:\s*break-word/

## Attack evidence
- attack preview (first 120 chars): ".t-text{grid-row:1;grid-column:3;rgrid-column:3;rgrid-column:3;rgrid-column:3;rgrid-column:3;rgrid-column:3;rgrid-column"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.23040000000000305
- len=5000 ms=3.0073000000000008
- len=20000 ms=41.0512
- len=50000 ms=251.43139999999997

## Constraints
- Rewrite ONLY this regex so it runs in linear time and matches exactly the same strings.
- Change only that regex literal (same location in the flagged file).
- Prefer possessive-free JS-compatible patterns.
- Do not add a semver-major dependency.
- Keep the public API the same.
- Do not touch other code.
- Keep tests passing.

## Tools
- You may run `node` to time the old and new regex on the attack string.
- You must not run `npm install`.
- You must not use the network.
- You must not commit.
- Finish with a one-line summary of what changed.

## Rewrite patterns that passed before (memory hints)
(none)

## Output
Edit the flagged regex in the target file only. Replace the full regex literal shown above with the safe equivalent. When done, print a short summary of what changed.
