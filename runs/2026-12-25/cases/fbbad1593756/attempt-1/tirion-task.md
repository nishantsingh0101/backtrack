# Fix catastrophic regex backtracking

## Case
- caseId: fbbad1593756
- file: build/index.js
- line: 14
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (14): const localeNameRegex = /\/\/ (.*) \[/
- full regex literal to replace: /\/\/ (.*) \[/

## Attack evidence
- attack preview (first 120 chars): "// // // // // // // // // // // // // // // // // // // // // // // // // // // // // // // // // // // // // // // // "
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.2836999999999996
- len=5000 ms=8.150200000000002
- len=20000 ms=127.8424
- len=50000 ms=652.585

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
