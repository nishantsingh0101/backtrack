# Fix catastrophic regex backtracking

## Case
- caseId: fe58c26a2008
- file: src/agents/index.ts
- line: 497
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (497):           const m = lineText.match(/\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)/);
- full regex literal to replace: /\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)/

## Attack evidence
- attack preview (first 120 chars): "/\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\\u0000\\"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=timeout
- len=5000 ms=timeout
- len=20000 ms=timeout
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
previous error: ' D:\backtrack-targets\.worktrees\backtrack\fe58c26a2008\src\agents\index.ts 2>nul && echo FOUND || echo NOTFOUND" warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 03s, 45 tool calls, 24 incomplete, 3 files, cheaperinference/glyph-cluster, 1,102,406 input and 17,557 output tokens, $0.00, session sess_4af84922072b278d error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_4af84922072b278d`
previous changedFiles: src/agents/index.ts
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
