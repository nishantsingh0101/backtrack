# Fix catastrophic regex backtracking

## Case
- caseId: 691ee2b2d8c2
- file: src/fixer/tirion.ts
- line: 245
- sonarRule: typescript:S8786
- sonarIssueKey: AaKhSZ-VdgmZkAIaV97a
- exact source line (245):   const worktreeSlashed = worktree.replace(/\\/g, "/").replace(/\/+(?!.*[^\/])/, "");
- full regex literal to replace: /\/+$/

## Attack evidence
- attack preview (first 120 chars): "////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.9604999999999997
- len=5000 ms=23.336000000000002
- len=20000 ms=505.0842999999999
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
previous error: s, 69 tool calls, 18 incomplete, 1 file, gemini-2.5-flash, 1,684,352 input and 11,578 output tokens, $0.14, session sess_f133f4ec3a175aae warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `shell: node --import tsx --test src/fixer/tirion.test.ts src/run/night.test.ts` still fails, continue it in the session with `tirion --resume sess_f133f4ec3a175aae`
previous changedFiles: src/fixer/tirion.ts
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
