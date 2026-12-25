# Fix catastrophic regex backtracking

## Case
- caseId: b5f0d61fdc79
- file: src/rules.ts
- line: 600
- sonarRule: typescript:S8786
- sonarIssueKey: AaKc8CHYuq-TZsyQTGY5
- exact source line (600): const _extendedEmail = edit(/[A-Za-z0-9._+-]+?(?=@)@domain/).replace('domain', _emailDomain).getRegex();
- full regex literal to replace: /[A-Za-z0-9._+-]+@domain/

## Attack evidence
- attack preview (first 120 chars): "domaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomain"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=2.172700000000006
- len=5000 ms=60.64919999999999
- len=20000 ms=1002.3341999999999
- len=50000 ms=timeout

## Constraints
- Rewrite ONLY this regex so it runs in linear time and matches exactly the same strings.
- Change only that regex literal (same location in the flagged file).
- Prefer possessive-free JS-compatible patterns.
- Do not add a semver-major dependency.
- Keep the public API the same.
- Do not touch other code.
- Keep tests passing.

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
