# Fix catastrophic regex backtracking

## Case
- caseId: 66d78d2d6acc
- file: test/update-specs.js
- line: 44
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8CFhuq-TZsyQTGYS
- exact source line (44):     const version = $('.version').text().match(/\d+\.\d+/)[0];
- full regex literal to replace: /\d+\.\d+/

## Attack evidence
- attack preview (first 120 chars): "000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=1.1058000000000021
- len=5000 ms=17.539900000000003
- len=20000 ms=287.48159999999996
- len=50000 ms=1896.9553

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
