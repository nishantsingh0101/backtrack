# Fix catastrophic regex backtracking

## Case
- caseId: b3a7b95ccdb6
- file: src/report/render.ts
- line: 81
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (81):   return `${ms.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")} ms`;
- full regex literal to replace: /0+$/

## Attack evidence
- attack preview (first 120 chars): "000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=1.0573000000000015
- len=5000 ms=25.7798
- len=20000 ms=371.6313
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
previous error: -st)/1e6;} for(const n of [1000,5000,20000,50000]) console.log(n,'old',t(n,old).toFixed(2),'neu2',t(n,neu2).toFixed(2));" warning: --timeout elapsed; cancelling the run and finalizing the session tirion: cancelled after 15m 01s, 13 tool calls, 3 failed, 2 files, cheaperinference/glyph-cluster, 204,953 input and 33,790 output tokens, $0.00, session sess_847ce93c5f7774e4 error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_847ce93c5f7774e4`
previous changedFiles: src/report/render.ts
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
