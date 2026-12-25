# Fix catastrophic regex backtracking

## Case
- caseId: 5bc9375bc663
- file: src/rules.ts
- line: 176
- sonarRule: typescript:S8786
- sonarIssueKey: AaKc8CHYuq-TZsyQTGYq
- exact source line (176):     .replace(/fences/g, / {0,3}(?:`{3,}[^`\n]*\n|~{3,})/)
- full regex literal to replace: / {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/

## Attack evidence
- attack preview (first 120 chars): "\n```````````````````````````````````````````````````````````````````````````````````````````````````````````````````````"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=1.8669999999999973
- len=5000 ms=44.2589
- len=20000 ms=742.4535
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
