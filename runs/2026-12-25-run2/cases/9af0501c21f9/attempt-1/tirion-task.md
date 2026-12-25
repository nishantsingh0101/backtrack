# Fix catastrophic regex backtracking

## Case
- caseId: 9af0501c21f9
- file: src/plugin/localizedFormat/utils.js
- line: 14
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8EAnI5wpabIpoAV-
- exact source line (14): export const u = (formatStr, formats) => formatStr.replace(/(\[[^\]]+])|(LTS?|l{1,4}|L{1,4})/g, (_, a, b) => {
- full regex literal to replace: /(\[[^\]]+])|(LTS?|l{1,4}|L{1,4})/g

## Attack evidence
- attack preview (first 120 chars): "[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T[T"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.3796999999999997
- len=5000 ms=8.318199999999997
- len=20000 ms=138.1227
- len=50000 ms=860.7729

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
