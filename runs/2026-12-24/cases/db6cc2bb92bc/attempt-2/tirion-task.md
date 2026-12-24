# Fix catastrophic regex backtracking

## Case
- caseId: db6cc2bb92bc
- file: src/util/strings.test.ts
- line: 7
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (7):   return s.replace(/0+$/, "").replace(/\.$/, "");
- full regex literal to replace: /0+$/

## Attack evidence
- attack preview (first 120 chars): "000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=3.778899999999993
- len=5000 ms=55.2619
- len=20000 ms=842.2891000000001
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
previous error: l: shell, npm test -- --test-name-pattern "stripTrailingZerosAndDot", failed: exit 1 tool: shell, git status --short warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 01s, 41 tool calls, 12 incomplete, 4 files, cheaperinference/glyph-cluster, 979,125 input and 24,888 output tokens, $0.00, session sess_f6891004060e0749 error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_f6891004060e0749`
previous changedFiles: src/util/strings.test.ts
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
