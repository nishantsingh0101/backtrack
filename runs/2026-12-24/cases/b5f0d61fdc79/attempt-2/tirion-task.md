# Fix catastrophic regex backtracking

## Case
- caseId: b5f0d61fdc79
- file: src/rules.ts
- line: 600
- sonarRule: typescript:S8786
- sonarIssueKey: AaKc8CHYuq-TZsyQTGY5
- exact source line (600): const _extendedEmail = edit(/[A-Za-z0-9._+-]+@domain/).replace('domain', _emailDomain).getRegex();
- full regex literal to replace: /[A-Za-z0-9._+-]+@domain/

## Attack evidence
- attack preview (first 120 chars): "domaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomaindomain"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=1.0394000000000005
- len=5000 ms=20.772699999999997
- len=20000 ms=332.47409999999996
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
previous exitCode: 143
previous error: st2 result:', res, 'in', performance.now() - start, 'ms'); " tool: task_output, 7 tool: task_output, 7 warning: --timeout elapsed; cancelling the run and finalizing the session tool: task_output, 7, cancelled tirion: cancelled after 15m 01s, 9 tool calls, 2 incomplete, 1 file, gemini-2.5-flash, 152,943 input and 1,875 output tokens, $0.02, session sess_bb847792909b50f1 error: interrupted by termination signal (SIGTERM) next: continue it in the session with `tirion --resume sess_bb847792909b50f1`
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
