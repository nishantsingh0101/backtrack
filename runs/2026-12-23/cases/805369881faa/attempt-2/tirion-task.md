# Fix catastrophic regex backtracking

## Case
- caseId: 805369881faa
- file: src/report/report.test.ts
- line: 221
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (221): (unavailable)
- full regex literal to replace: /id="what-went-wrong">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>/

## Attack evidence
- attack preview (first 120 chars): "id=\"what-went-wrong\">id=\"what-went-wrong\">id=\"what-went-wrong\">id=\"what-went-wrong\">id=\"what-went-wrong\">id=\"what-went-w"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.13509999999999778
- len=5000 ms=7.5234999999999985
- len=20000 ms=491.6385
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
previous outcome: ok
previous exitCode: 0
previous error: Tirion changed more than the regex location (4 changed hunks)
previous changedFiles: src/report/report.test.ts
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
