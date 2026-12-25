# Fix catastrophic regex backtracking

## Case
- caseId: e1dedc6ce2a1
- file: test/update-specs.js
- line: 50
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8CFhuq-TZsyQTGYT
- exact source line (50):       const section = $('.definition', ext).text().trim().replace(/^\d+\.\d+(.*?) \(extension\)[\s\S]*$/, '$1');
- full regex literal to replace: /^\d+\.\d+(.*?) \(extension\)[\s\S]*$/

## Attack evidence
- attack preview (first 120 chars): "0.0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.48779999999999646
- len=5000 ms=10.610200000000003
- len=20000 ms=133.6246
- len=50000 ms=687.6305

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
previous error: retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 07s, no tool calls, cheaperinference/glyph-cluster, $0.00, session sess_05f0bd92ef9d8a13 error: provider request failed: vLLM 502 Bad Gateway: <urlopen error [Errno 11001] getaddrinfo failed>; gave up after 5 reconnect attempts over 228s; try again next: retry it in the session with `tirion --resume sess_05f0bd92ef9d8a13`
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
