# Fix catastrophic regex backtracking

## Case
- caseId: d6d97c36d33d
- file: src/rules.ts
- line: 260
- sonarRule: typescript:S8786
- sonarIssueKey: AaKc8CHYuq-TZsyQTGYw
- exact source line (260):   .replace('next', edit(blockquoteLine).replace('blank', /[ \t]*(?:\n|$)/).getRegex())
- full regex literal to replace: /[ \t]*(?:\n|$)/

## Attack evidence
- attack preview (first 120 chars): "\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.9267000000000003
- len=5000 ms=23.1633
- len=20000 ms=370.1158
- len=50000 ms=timeout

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
previous error: es the session tirion: incomplete after 14m 50s, 17 tool calls, 8 failed, 3 files, cheaperinference/glyph-cluster, 360,401 input and 43,735 output tokens, $0.00, session sess_dbb7dc52a3c67f6a warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `shell: npm run test:unit` still fails, continue it in the session with `tirion --resume sess_dbb7dc52a3c67f6a`
previous changedFiles: src/rules.ts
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
