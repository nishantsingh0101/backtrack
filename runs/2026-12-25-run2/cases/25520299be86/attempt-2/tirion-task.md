# Fix catastrophic regex backtracking

## Case
- caseId: 25520299be86
- file: src/rules.ts
- line: 509
- sonarRule: typescript:S8786
- sonarIssueKey: AaKc8CHYuq-TZsyQTGYz
- exact source line (509):   .replace('email', /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/)
- full regex literal to replace: /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/

## Attack evidence
- attack preview (first 120 chars): "________________________________________________________________________________________________________________________"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.9544999999999995
- len=5000 ms=22.943399999999997
- len=20000 ms=411.05960000000005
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
previous error: retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 05s, no tool calls, cheaperinference/glyph-cluster, $0.00, session sess_9ed80886de22032d error: provider request failed: vLLM 502 Bad Gateway: <urlopen error [Errno 11001] getaddrinfo failed>; gave up after 5 reconnect attempts over 227s; try again next: retry it in the session with `tirion --resume sess_9ed80886de22032d`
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
