# Fix catastrophic regex backtracking

## Case
- caseId: 161ce95e78d4
- file: test/rules.js
- line: 74
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8CF5uq-TZsyQTGYd
- exact source line (74): output = output.replace(/^(\s*)"(.*)": "(.*)",?$/gm, (...p) => {
- full regex literal to replace: /^(\s*)"(.*)": "(.*)",?$/gm

## Attack evidence
- attack preview (first 120 chars): "\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n\t\n"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=21.484700000000004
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
