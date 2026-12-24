# Fix catastrophic regex backtracking

## Case
- caseId: 1db259f734c6
- file: src/util/strings.ts
- line: 3
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (3):  * No regex. Matches: s.replace(/0+$/, "").replace(/\.$/, "")
- full regex literal to replace: /0+$/

## Attack evidence
- attack preview (first 120 chars): "000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.6781000000000006
- len=5000 ms=19.963
- len=20000 ms=296.7244
- len=50000 ms=1929.0046

## Constraints
- Rewrite ONLY this regex so it runs in linear time and matches exactly the same strings.
- Change only that regex literal (same location in the flagged file).
- Prefer possessive-free JS-compatible patterns.
- Do not add a semver-major dependency.
- Keep the public API the same.
- Do not touch other code.
- Keep tests passing.

## Retry facts (previous attempt failed)
previous outcome: failed
previous exitCode: 1
previous error: incomplete after 11m 22s, 29 tool calls, 7 incomplete, 2 files, cheaperinference/glyph-cluster, 535,207 input and 23,741 output tokens, $0.00, session sess_5af61c059f827556 warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `shell: node --test src/util/strings.test.ts` still fails, continue it in the session with `tirion --resume sess_5af61c059f827556`
previous changedFiles: src/util/strings.ts
previous attempt did not produce a detectable new regex source.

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
