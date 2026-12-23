# Fix catastrophic regex backtracking

## Case
- caseId: eb72f942f31b
- file: src/report/report.test.ts
- line: 71
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (71):   assert.match(svg, /<svg[^>]*class="growth-curve"/);
- full regex literal to replace: /<svg[^>]*class="growth-curve"/

## Attack evidence
- attack preview (first 120 chars): "<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.3866000000000014
- len=5000 ms=5.458699999999997
- len=20000 ms=99.6943
- len=50000 ms=715.8575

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
previous error: ion tirion: incomplete after 1m 45s, 12 tool calls, 3 failed, 3 files, gemini-2.5-flash, 247,031 input and 803 output tokens, $0.03, session sess_0f38d1f09a4d02f9 warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `shell: node --import tsx --test src/run/night.test.ts` still fails, continue it in the session with `tirion --resume sess_0f38d1f09a4d02f9`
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
