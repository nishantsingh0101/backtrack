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
- len=1000 ms=0.18939999999999912
- len=5000 ms=3.381899999999998
- len=20000 ms=89.0669
- len=50000 ms=466.1812

## Constraints
- Rewrite ONLY this regex so it runs in linear time and matches exactly the same strings.
- Change only that regex literal (same location in the flagged file).
- Prefer possessive-free JS-compatible patterns.
- Classic safe rewrites: remove nested or overlapping quantifiers, make adjacent repeats match disjoint character sets, or unroll the loop (`a+(?:b a+)*` style).
- Do not add a semver-major dependency.
- Keep the public API the same.
- Do not touch other code.
- Keep tests passing.

## Tools
- Never run the original regex on the attack string or on any input longer than 30 characters: it freezes for minutes. That slowness is the bug you are fixing.
- Do not time anything. Backtrack's Witness measures the old and new regex after you finish, in a sandbox with a hard timeout.
- Make the edit first. If you want to check behaviour, compare old and new regex only on short inputs (under 30 characters), for example the strings in the target's tests.
- Aim to finish in under 5 minutes.
- You must not run `npm install`.
- You must not use the network.
- You must not commit.
- Finish with a one-line summary of what changed.

## Rewrite patterns that passed before (memory hints)
(none)

## Output
Edit the flagged regex in the target file only. Replace the full regex literal shown above with the safe equivalent. When done, print a short summary of what changed.
