# Fix catastrophic regex backtracking

## Case
- caseId: c32d39ae33a9
- file: src/plugin/customParseFormat/index.js
- line: 12
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8EABI5wpabIpoAV8
- exact source line (12): const matchWord = /\d*[^-_:/,()\s\d]+/ // Word
- full regex literal to replace: /\d*[^-_:/,()\s\d]+/

## Attack evidence
- attack preview (first 120 chars): "000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=1.770699999999998
- len=5000 ms=21.9616
- len=20000 ms=367.2962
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
previous error: uage.goog… tirion: incomplete after 5m 15s, 34 tool calls, 5 failed, 2 files, gemini-2.5-flash, 868,283 input and 2,037 output tokens, $0.06, session sess_4fbb4cb0223e4fb1 warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `shell: npx jest test/plugin/timezone.test.js` still fails, continue it in the session with `tirion --resume sess_4fbb4cb0223e4fb1`
previous changedFiles: src/plugin/customParseFormat/index.js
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
