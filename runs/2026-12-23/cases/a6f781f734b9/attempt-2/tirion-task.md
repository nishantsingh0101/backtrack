# Fix catastrophic regex backtracking

## Case
- caseId: a6f781f734b9
- file: src/report/freeze-meter.ts
- line: 52
- sonarRule: typescript:S8786
- sonarIssueKey: AaKhL7Oq9ugyNcdahVz3
- exact source line (52):   return `${ms.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")} ms`;
- full regex literal to replace: /0+$/

## Attack evidence
- attack preview (first 120 chars): "000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.6966999999999999
- len=5000 ms=16.524800000000003
- len=20000 ms=297.4495
- len=50000 ms=1817.7564000000002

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
previous error:  2048 bytes repeated the same 6-byte text tool: shell tool: shell, failed: EOF while parsing a string at line 1 column 58760 warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 01s, 3 tool calls, 2 failed, 1 file, cheaperinference/glyph-cluster, 43,994 input and 21,498 output tokens, $0.00, session sess_6a67b7a7adc5799b error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_6a67b7a7adc5799b`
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
