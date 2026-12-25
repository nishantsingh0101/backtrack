# Fix catastrophic regex backtracking

## Case
- caseId: 50bf3831ba5e
- file: src/rules.ts
- line: 558
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (558):   .replace('title', /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)/)
- full regex literal to replace: /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)/

## Attack evidence
- attack preview (first 120 chars): "(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\(\\"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=1.1355999999999966
- len=5000 ms=29.8292
- len=20000 ms=526.4607000000001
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
previous exitCode: 1
previous error: retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 10s, no tool calls, cheaperinference/glyph-cluster, $0.00, session sess_45840a862aba59a3 error: provider request failed: vLLM 502 Bad Gateway: <urlopen error [Errno 11001] getaddrinfo failed>; gave up after 5 reconnect attempts over 230s; try again next: retry it in the session with `tirion --resume sess_45840a862aba59a3`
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
