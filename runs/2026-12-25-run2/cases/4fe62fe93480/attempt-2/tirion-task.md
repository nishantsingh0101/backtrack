# Fix catastrophic regex backtracking

## Case
- caseId: 4fe62fe93480
- file: src/plugin/duration/index.js
- line: 13
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8EBTI5wpabIpoAV_
- exact source line (13): const DURATION_REGEX_FORMAT = /\[([^\]]+)]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS/g
- full regex literal to replace: /\[([^\]]+)]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS/g

## Attack evidence
- attack preview (first 120 chars): "[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.382200000000001
- len=5000 ms=11.009999999999998
- len=20000 ms=169.788
- len=50000 ms=1312.8536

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
previous error: ]c]','[[]]','[x]b']; for(const s of cases){ const o=[...s.matchAll(oldR)].map(m=>m[0]+'|'+m[1]); const n=[...s.matc …[cut] warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 01s, 21 tool calls, 6 failed, 1 file, cheaperinference/glyph-cluster, 359,139 input and 32,464 output tokens, $0.00, session sess_aea9940f5abe9835 error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_aea9940f5abe9835`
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
