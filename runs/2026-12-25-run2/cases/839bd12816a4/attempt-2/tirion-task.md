# Fix catastrophic regex backtracking

## Case
- caseId: 839bd12816a4
- file: src/plugin/advancedFormat/index.js
- line: 15
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8D-tI5wpabIpoAV7
- exact source line (15):     const result = str.replace(/\[([^\]]+)]|Q|wo|ww|w|WW|W|zzz|z|gggg|GGGG|Do|X|x|k{1,2}|S/g, (match) => {
- full regex literal to replace: /\[([^\]]+)]|Q|wo|ww|w|WW|W|zzz|z|gggg|GGGG|Do|X|x|k{1,2}|S/g

## Attack evidence
- attack preview (first 120 chars): ""
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.3433999999999955
- len=5000 ms=5.5807
- len=20000 ms=86.2123
- len=50000 ms=524.3639000000001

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
previous error: )); console.log('[a]'.match(r));" tool: read_slice, D:\backtrack-targets\.worktrees\dayjs\839bd12816a4\src/plugin/advancedFormat/index.js warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 01s, 14 tool calls, 2 failed, 3 files, poolside/laguna-xs-2.1, 238,619 input and 2,843 output tokens, session sess_66671ea585b4c492 error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_66671ea585b4c492`
previous changedFiles: src/plugin/advancedFormat/index.js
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
