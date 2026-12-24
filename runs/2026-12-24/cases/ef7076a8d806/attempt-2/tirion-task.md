# Fix catastrophic regex backtracking

## Case
- caseId: ef7076a8d806
- file: src/rules.ts
- line: 195
- sonarRule: typescript:S8786
- sonarIssueKey: AaKc8CHYuq-TZsyQTGYs
- exact source line (195): const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/;
- full regex literal to replace: /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/

## Attack evidence
- attack preview (first 120 chars): "\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.7344000000000008
- len=5000 ms=15.850699999999996
- len=20000 ms=270.10819999999995
- len=50000 ms=1634.6352000000002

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
previous error: tool: shell, npm run test:only tirion: incomplete after 2m 01s, 14 tool calls, 1 failed, 1 file, gemini-2.5-flash, 266,237 input and 969 output tokens, $0.02, session sess_6fa6495bd06644f9 warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `shell: npm run test:recheck` still fails, continue it in the session with `tirion --resume sess_6fa6495bd06644f9`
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
