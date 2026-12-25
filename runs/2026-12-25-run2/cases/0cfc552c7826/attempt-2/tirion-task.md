# Fix catastrophic regex backtracking

## Case
- caseId: 0cfc552c7826
- file: src/rules.ts
- line: 599
- sonarRule: typescript:S8786
- sonarIssueKey: AaKc8CHYuq-TZsyQTGY4
- exact source line (599): const _emailDomain = /[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/;
- full regex literal to replace: /[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/

## Attack evidence
- attack preview (first 120 chars): ""
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=1.509999999999998
- len=5000 ms=25.816099999999995
- len=20000 ms=420.2476
- len=50000 ms=2000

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
previous error: The subagent-sessions store at D:\backtrack-targets\.worktrees\marked\0cfc552c7826\.backtrack\cases\0cfc552c7826\attempt-1\tirion-session.json is encrypted with a different store key than this process has (OMEGA_STORE_KEY, else C:\Users\<user>\.omega\store.key). Nothing was changed. Set OMEGA_STORE_KEY to the key the store was written with (32 random bytes as base64, for example from `openssl rand -base64 32`), or restore the key file it was written with.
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
