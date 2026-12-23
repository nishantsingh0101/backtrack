# Fix catastrophic regex backtracking

## Case
- caseId: f0d2646eefda
- file: src/report/report.test.ts
- line: 239
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (239):   assert.match(html, /log-row[\s\S]*?log-time[\s\S]*?log-kind-wrap[\s\S]*?log-body/);
- full regex literal to replace: /log-row[\s\S]*?log-time[\s\S]*?log-kind-wrap[\s\S]*?log-body/

## Attack evidence
- attack preview (first 120 chars): "ylog-rowylog-rowylog-rowylog-rowylog-rowylog-rowylog-rowylog-rowylog-rowylog-rowylog-rowylog-rowylog-rowylog-rowylog-row"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=6.888199999999998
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
previous exitCode: 1
previous error: ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h50m47.662056736s. · wait for Google's daily reset or ask Google for more quota next: wait for Google's daily reset or ask Google for more quota, then continue it in the session with `tirion --resume sess_4f0d460360052f87`, or now on another provider's model with `tirion --resume sess_4f0d460360052f87 --build-provider-profile <profile> --build-base-model <id>`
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
