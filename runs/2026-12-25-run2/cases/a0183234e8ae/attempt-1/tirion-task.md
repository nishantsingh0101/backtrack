# Fix catastrophic regex backtracking

## Case
- caseId: a0183234e8ae
- file: src/rules.ts
- line: 259
- sonarRule: typescript:S8786
- sonarIssueKey: AaKc8CHYuq-TZsyQTGYv
- exact source line (259):   .replace('first', edit(blockquoteLine).replace('blank', /[ \t]*(?:\n|$)| {4}/).getRegex())
- full regex literal to replace: /[ \t]*(?:\n|$)| {4}/

## Attack evidence
- attack preview (first 120 chars): "\t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   \t   "
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=2.8301000000000016
- len=5000 ms=79.92799999999998
- len=20000 ms=1454.9124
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
