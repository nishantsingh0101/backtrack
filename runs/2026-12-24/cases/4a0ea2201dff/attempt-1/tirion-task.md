# Fix catastrophic regex backtracking

## Case
- caseId: 4a0ea2201dff
- file: src/rules.ts
- line: 525
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (525): const _inlineLabelBrackets = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
- full regex literal to replace: /\[(?:\\[\s\S]|[^\[\]\\])*\]/

## Attack evidence
- attack preview (first 120 chars): "[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.5749999999999993
- len=5000 ms=11.855700000000002
- len=20000 ms=218.6669
- len=50000 ms=1217.356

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
