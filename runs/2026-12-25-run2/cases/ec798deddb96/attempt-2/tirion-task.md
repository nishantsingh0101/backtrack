# Fix catastrophic regex backtracking

## Case
- caseId: ec798deddb96
- file: src/constant.js
- line: 30
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8ECQI5wpabIpoAWD
- exact source line (30): export const REGEX_FORMAT = /\[([^\]]+)]|YYYY|YY|M{1,4}|D{1,2}|d{1,4}|H{1,2}|h{1,2}|a|A|m{1,2}|s{1,2}|Z{1,2}|SSS/g
- full regex literal to replace: /\[([^\]]+)]|YYYY|YY|M{1,4}|D{1,2}|d{1,4}|H{1,2}|h{1,2}|a|A|m{1,2}|s{1,2}|Z{1,2}|SSS/g

## Attack evidence
- attack preview (first 120 chars): "SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000SS[\u0000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.4884000000000128
- len=5000 ms=14.738600000000005
- len=20000 ms=211.92980000000003
- len=50000 ms=1710.491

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
previous error: YYY', 'YY', 'M', 'MM', 'MMM', 'MMMM', 'D', 'DD', 'd', 'dd', 'ddd', 'dddd', 'H', 'HH', 'h', 'hh', 'a', 'A', 'm', 'mm …[cut], failed: exit 1 warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 01s, 10 tool calls, 1 failed, 1 file, poolside/laguna-xs-2.1, 164,844 input and 3,001 output tokens, session sess_316f268da23554c2 error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_316f268da23554c2`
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
