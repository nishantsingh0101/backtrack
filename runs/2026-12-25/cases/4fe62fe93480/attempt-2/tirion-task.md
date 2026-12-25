# Fix catastrophic regex backtracking

## Case
- caseId: 4fe62fe93480
- file: src/plugin/duration/index.js
- line: 13
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8EBTI5wpabIpoAV_
- exact source line (13): const DURATION_REGEX_FORMAT = /\[([^\]]+)]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS/g
- full regex literal to replace: /\[([^\]]+)]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS/g

## Attack evidence
- attack preview (first 120 chars): "[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S[S"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.3689
- len=5000 ms=8.162200000000002
- len=20000 ms=165.7757
- len=50000 ms=888.7278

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
previous error: See https://aistudio.google.com/docs/rate-limits. Please retry in 59.735566098s.; the exhausted quota counts input tokens, with a stated limit of 250000. Every request carries tool schemas, instructions, and any AGENTS.md ahead of your prompt — Tirion budgets 12000 tokens for that framing alone — so if one request exceeds the limit, waiting cannot clear it and a model with a larger token quota is the fix next: wait 1m 00s, then retry it in the session with `tirion --resume sess_84b14d363bd61230`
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
