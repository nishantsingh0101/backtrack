# Fix catastrophic regex backtracking

## Case
- caseId: 31b7b6519038
- file: src/report/report.test.ts
- line: 222
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (222):   const wrong = html.match(/id="what-went-wrong">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>/);
- full regex literal to replace: /id="what-went-wrong">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>/

## Attack evidence
- attack preview (first 120 chars): "id=\"what-went-wrong\">id=\"what-went-wrong\">id=\"what-went-wrong\">id=\"what-went-wrong\">id=\"what-went-wrong\">id=\"what-went-w"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.11359999999999815
- len=5000 ms=9.400500000000005
- len=20000 ms=280.58520000000004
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
previous error: ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h51m42.620448405s. · wait for Google's daily reset or ask Google for more quota next: wait for Google's daily reset or ask Google for more quota, then continue it in the session with `tirion --resume sess_6587b466f933d9df`, or now on another provider's model with `tirion --resume sess_6587b466f933d9df --build-provider-profile <profile> --build-base-model <id>`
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
