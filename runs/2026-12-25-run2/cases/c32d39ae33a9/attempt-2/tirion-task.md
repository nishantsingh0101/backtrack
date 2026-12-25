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
- len=1000 ms=2.142800000000001
- len=5000 ms=38.6334
- len=20000 ms=582.8687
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
previous exitCode: 143
previous error: *[^-_:/,()\s\d]+/.exec(attack); const elapsed = Date.now() - start; console.log('Size:', s, 'Result:', result, 'Time:', elapsed, 'ms'); } " warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 01s, 8 tool calls, 1 failed, 1 file, poolside/laguna-xs-2.1, 149,023 input and 2,572 output tokens, session sess_d7671b98d6d718c9 error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_d7671b98d6d718c9`
previous changedFiles: (none)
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
