# Fix catastrophic regex backtracking

## Case
- caseId: c98fbfb85002
- file: test/rules.js
- line: 73
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8CF5uq-TZsyQTGYc
- exact source line (73): output = output.replace(/^(\s*)"(.*)": {$/gm, `$1${COLOR.fgGreen}$2${COLOR.reset}: {`);
- full regex literal to replace: /^(\s*)"(.*)": {$/gm

## Attack evidence
- attack preview (first 120 chars): "  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n  \n"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.8236000000000026
- len=5000 ms=17.785499999999995
- len=20000 ms=141.4513
- len=50000 ms=912.6625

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
previous error: iption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h32m25.47595447s. · wait for Google's daily reset or ask Google for more quota next: wait for Google's daily reset or ask Google for more quota, then continue it in the session with `tirion --resume sess_23299673c2e0d164`, or now on another provider's model with `tirion --resume sess_23299673c2e0d164 --build-provider-profile <profile> --build-base-model <id>`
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
