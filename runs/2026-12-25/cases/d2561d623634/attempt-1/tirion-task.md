# Fix catastrophic regex backtracking

## Case
- caseId: d2561d623634
- file: src/plugin/buddhistEra/index.js
- line: 10
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8EB_I5wpabIpoAWC
- exact source line (10):     const result = str.replace(/(\[[^\]]+])|BBBB|BB/g, (match, a) => {
- full regex literal to replace: /(\[[^\]]+])|BBBB|BB/g

## Attack evidence
- attack preview (first 120 chars): "B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.6197000000000017
- len=5000 ms=10.4069
- len=20000 ms=167.4519
- len=50000 ms=576.5075999999999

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
