# Fix catastrophic regex backtracking

## Case
- caseId: 71c96a782d57
- file: src/agents/index.test.ts
- line: 128
- sonarRule: S5852/S8786
- sonarIssueKey: 
- exact source line (128):     await fs.writeFile(file, 'export const r = /(a+)+$/;\n', 'utf8');
- full regex literal to replace: /(a+)+$/

## Attack evidence
- attack preview (first 120 chars): "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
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
previous outcome: failed
previous exitCode: 1
previous error: te after 12m 23s, 32 tool calls, 15 incomplete, 2 files, cheaperinference/glyph-cluster, 732,184 input and 16,277 output tokens, $0.00, session sess_e5d705cfc29e11e9 warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `shell: npm run -s test -- src/agents/index.test.ts` still fails, continue it in the session with `tirion --resume sess_e5d705cfc29e11e9`
previous changedFiles: src/agents/index.test.ts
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
