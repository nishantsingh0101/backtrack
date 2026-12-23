# Fix catastrophic regex backtracking

## Case
- caseId: 1d22cd784aeb
- file: src/fixer/tirion.ts
- line: 230
- sonarRule: typescript:S8786
- sonarIssueKey: AaKhSZ-VdgmZkAIaV97Y
- exact source line (230):     /(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)/gi,
- full regex literal to replace: /(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)/gi

## Attack evidence
- attack preview (first 120 chars): "WROTE\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t\t"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=1.064499999999999
- len=5000 ms=23.355199999999996
- len=20000 ms=342.56500000000005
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
previous error: s tirion: incomplete after 5m 09s, 32 tool calls, 6 failed, 3 files, gemini-2.5-flash, 681,348 input and 1,930 output tokens, $0.05, session sess_101345551459e4cc warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `shell: node --import tsx --test src/run/night.test.ts` still fails, continue it in the session with `tirion --resume sess_101345551459e4cc`
previous changedFiles: src/fixer/tirion.ts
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
