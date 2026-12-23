# Fix catastrophic regex backtracking

## Case
- caseId: 14daba85515c
- file: src/report/report.test.ts
- line: 354
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (354):   assert.match(html, /<svg[^>]*class="dial-svg freeze-dial"/);
- full regex literal to replace: /<svg[^>]*class="dial-svg freeze-dial"/

## Attack evidence
- attack preview (first 120 chars): "lass=\"dial-svg freeze-dial\"<svglass=\"dial-svg freeze-dial\"<svglass=\"dial-svg freeze-dial\"<svglass=\"dial-svg freeze-dial\""
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.1325999999999965
- len=5000 ms=2.4728999999999957
- len=20000 ms=43.6648
- len=50000 ms=204.34950000000003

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
