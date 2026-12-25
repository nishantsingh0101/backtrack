# Fix catastrophic regex backtracking

## Case
- caseId: ef7076a8d806
- file: src/rules.ts
- line: 195
- sonarRule: typescript:S8786
- sonarIssueKey: AaKc8CHYuq-TZsyQTGYs
- exact source line (195): const _blockLabel = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/;
- full regex literal to replace: /(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/

## Attack evidence
- attack preview (first 120 chars): "\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.7571000000000012
- len=5000 ms=16.5308
- len=20000 ms=312.3567
- len=50000 ms=1762.0303000000001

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
previous error: D:\backtrack-targets\.worktrees\marked\ef7076a8d806/src/rules.ts tool: read_slice, D:\backtrack-targets\.worktrees\marked\ef7076a8d806/src/rules.ts warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 01s, 15 tool calls, 2 files, poolside/laguna-xs-2.1, 312,767 input and 3,683 output tokens, session sess_3ce0b83fe683d010 error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_3ce0b83fe683d010`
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
