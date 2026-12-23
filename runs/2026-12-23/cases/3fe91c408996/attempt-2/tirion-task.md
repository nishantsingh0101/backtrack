# Fix catastrophic regex backtracking

## Case
- caseId: 3fe91c408996
- file: examples/demo-signup/src/validate-email.mjs
- line: 3
- sonarRule: javascript:S5852
- sonarIssueKey: AaKdJn3WFasSVWSFIUrs
- exact source line (3): const EMAIL_REGEX = /^[A-Z0-9_+-]+(?:\.[A-Z0-9_+-]+)*@(?:[A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;
- full regex literal to replace: /^([A-Z0-9_+-]+\.?)*[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i

## Attack evidence
- attack preview (first 120 chars): "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=timeout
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
previous outcome: ok
previous exitCode: 0
previous error: Tirion made no detectable file changes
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
