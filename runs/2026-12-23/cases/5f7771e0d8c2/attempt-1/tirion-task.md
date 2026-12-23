# Fix catastrophic regex backtracking

## Case
- caseId: 5f7771e0d8c2
- file: src/report/report.test.ts
- line: 344
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (344):   assert.match(css, /\.t-fact\s*\{[^}]*grid-row:\s*2;[^}]*grid-column:\s*3;[^}]*text-align:\s*left;[^}]*white-space:\s*normal/);
- full regex literal to replace: /\.t-fact\s*\{[^}]*grid-row:\s*2;[^}]*grid-column:\s*3;[^}]*text-align:\s*left;[^}]*white-space:\s*normal/

## Attack evidence
- attack preview (first 120 chars): ".t-fact{grid-row:2;grid-column:3;text-align:left;igrid-row:2;grid-column:3;text-align:left;igrid-row:2;grid-column:3;tex"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=4.932399999999987
- len=5000 ms=timeout
- len=20000 ms=timeout
- len=50000 ms=timeout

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
