# Fix catastrophic regex backtracking

## Case
- caseId: d2561d623634
- file: src/plugin/buddhistEra/index.js
- line: 10
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8EB_I5wpabIpoAWC
- exact source line (10):     const result = str.replace(/(\[[^\]]+])|BBBB|BB/g, (match, a) => {
- full regex literal to replace: /(\[[^\]]+])|BBBB|BB/g

## Attack evidence
- attack preview (first 120 chars): "B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000B[\u0000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.49499999999999744
- len=5000 ms=9.0227
- len=20000 ms=146.029
- len=50000 ms=850.6524

## Constraints
- Rewrite ONLY this regex so it runs in linear time and matches exactly the same strings.
- Change only that regex literal (same location in the flagged file).
- Prefer possessive-free JS-compatible patterns.
- Classic safe rewrites: remove nested or overlapping quantifiers, make adjacent repeats match disjoint character sets, or unroll the loop (`a+(?:b a+)*` style).
- Do not add a semver-major dependency.
- Keep the public API the same.
- Do not touch other code.
- Keep tests passing.

## Retry facts (previous attempt failed)
previous outcome: failed
previous exitCode: 143
previous error:  failed: exit 1 tool: shell, cd 'D:\backtrack-targets\.worktrees\dayjs\d2561d623634' && npx jest test/plugin/buddhistEra.test.js 2>&1 warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 01s, 15 tool calls, 2 incomplete, 3 files, poolside/laguna-xs-2.1, 229,966 input and 2,134 output tokens, session sess_6ac1d988b1309430 error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_6ac1d988b1309430`
previous changedFiles: src/plugin/buddhistEra/index.js
previous attempt did not produce a detectable new regex source.

## Tools
- Never run the original regex on the attack string or on any input longer than 30 characters: it freezes for minutes. That slowness is the bug you are fixing.
- Do not time anything. Backtrack's Witness measures the old and new regex after you finish, in a sandbox with a hard timeout.
- Make the edit first. If you want to check behaviour, compare old and new regex only on short inputs (under 30 characters), for example the strings in the target's tests.
- Aim to finish in under 5 minutes.
- You must not run `npm install`.
- You must not use the network.
- You must not commit.
- Finish with a one-line summary of what changed.

## Rewrite patterns that passed before (memory hints)
(none)

## Output
Edit the flagged regex in the target file only. Replace the full regex literal shown above with the safe equivalent. When done, print a short summary of what changed.
