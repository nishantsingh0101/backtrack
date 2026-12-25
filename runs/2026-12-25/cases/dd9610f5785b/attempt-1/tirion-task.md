# Fix catastrophic regex backtracking

## Case
- caseId: dd9610f5785b
- file: src/plugin/localizedFormat/utils.js
- line: 3
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8EAnI5wpabIpoAV9
- exact source line (3):   format.replace(/(\[[^\]]+])|(MMMM|MM|DD|dddd)/g, (_, a, b) => a || b.slice(1))
- full regex literal to replace: /(\[[^\]]+])|(MMMM|MM|DD|dddd)/g

## Attack evidence
- attack preview (first 120 chars): "ddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[Mddd[M"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.3589999999999982
- len=5000 ms=3.3114999999999988
- len=20000 ms=75.38399999999999
- len=50000 ms=454.8732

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
