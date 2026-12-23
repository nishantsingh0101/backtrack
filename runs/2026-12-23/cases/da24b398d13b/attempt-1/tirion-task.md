# Fix catastrophic regex backtracking

## Case
- caseId: da24b398d13b
- file: src/report/growth-curve.ts
- line: 34
- sonarRule: typescript:S8786
- sonarIssueKey: AaKhL7Pp9ugyNcdahVz4
- exact source line (34):   return `${ms.toFixed(2).replace(/(?<!0)0+$/, "").replace(/\.$/, "")} ms`;
- full regex literal to replace: /0+$/

## Attack evidence
- attack preview (first 120 chars): "000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.6716000000000015
- len=5000 ms=21.0445
- len=20000 ms=345.07370000000003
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
