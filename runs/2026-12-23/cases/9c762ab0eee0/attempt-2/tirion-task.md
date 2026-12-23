# Fix catastrophic regex backtracking

## Case
- caseId: 9c762ab0eee0
- file: src/report/report.test.ts
- line: 53
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (53):   assert.match(svg, /<svg[^>]*class="freeze-meter"/);
- full regex literal to replace: /<svg[^>]*class="freeze-meter"/

## Attack evidence
- attack preview (first 120 chars): "<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg<svg"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.4372000000000007
- len=5000 ms=9.998199999999997
- len=20000 ms=110.1772
- len=50000 ms=666.9347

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
previous error: 1 tool: read_slice, src/run/night.test.ts tirion: incomplete after 1m 16s, 12 tool calls, 3 failed, 3 files, gemini-2.5-flash, 254,100 input and 620 output tokens, $0.02, session sess_86fc89ef8a60ebe8 warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `shell: npm test` still fails, continue it in the session with `tirion --resume sess_86fc89ef8a60ebe8`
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
