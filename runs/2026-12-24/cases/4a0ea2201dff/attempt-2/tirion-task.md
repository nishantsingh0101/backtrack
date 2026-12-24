# Fix catastrophic regex backtracking

## Case
- caseId: 4a0ea2201dff
- file: src/rules.ts
- line: 525
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (525): const _inlineLabelBrackets = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
- full regex literal to replace: /\[(?:\\[\s\S]|[^\[\]\\])*\]/

## Attack evidence
- attack preview (first 120 chars): "[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\[\\"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.5749999999999993
- len=5000 ms=11.855700000000002
- len=20000 ms=218.6669
- len=50000 ms=1217.356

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
previous error: ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h31m26.969731083s. · wait for Google's daily reset or ask Google for more quota next: wait for Google's daily reset or ask Google for more quota, then continue it in the session with `tirion --resume sess_31843d4a6bf913e4`, or now on another provider's model with `tirion --resume sess_31843d4a6bf913e4 --build-provider-profile <profile> --build-base-model <id>`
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
