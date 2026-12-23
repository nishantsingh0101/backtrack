# Fix catastrophic regex backtracking

## Case
- caseId: 655ff338ba73
- file: src/fixer/tirion.test.ts
- line: 72
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (72):     '  const re = /(a+)$/;\n' +
- full regex literal to replace: /(a+)$/

## Attack evidence
- attack preview (first 120 chars): "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.6753
- len=5000 ms=24.7519
- len=20000 ms=305.93149999999997
- len=50000 ms=1785.0897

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
previous error: njs tirion: provider retry 1, stream reconnect, retrying in 0s warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 01s, 31 tool calls, 13 failed, 2 files, cheaperinference/glyph-cluster, 531,864 input and 29,785 output tokens, $0.00, session sess_90338537b8db2d97 error: the run's time limit ended it while the provider was being retried (--timeout 15m 00s): stream reconnect next: retry it in the session with `tirion --resume sess_90338537b8db2d97`
previous changedFiles: src/fixer/tirion.test.ts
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
