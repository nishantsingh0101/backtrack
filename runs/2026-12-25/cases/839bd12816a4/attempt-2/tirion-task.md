# Fix catastrophic regex backtracking

## Case
- caseId: 839bd12816a4
- file: src/plugin/advancedFormat/index.js
- line: 15
- sonarRule: javascript:S8786
- sonarIssueKey: AaKc8D-tI5wpabIpoAV7
- exact source line (15):     const result = str.replace(/\[([^\]]+)]|Q|wo|ww|w|WW|W|zzz|z|gggg|GGGG|Do|X|x|k{1,2}|S/g, (match) => {
- full regex literal to replace: /\[([^\]]+)]|Q|wo|ww|w|WW|W|zzz|z|gggg|GGGG|Do|X|x|k{1,2}|S/g

## Attack evidence
- attack preview (first 120 chars): "GGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[DGGG[D"
- attack string length: 50000
- growth curve (input length -> time):
- len=1000 ms=0.2881
- len=5000 ms=4.7742
- len=20000 ms=85.97370000000001
- len=50000 ms=493.5385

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
previous error:  2 failed, 1 file, gemini-2.5-flash, 265,311 input and 1,177 output tokens, $0.03, session sess_2c071c0fa9396b3e warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped: the check still fails after one request, with no file changed since. The check `shell: npx jest test/plugin/advancedFormat.test.js test/plugin/utc.test.js test/plugin/timezone.test.js` still fails, continue it in the session with `tirion --resume sess_2c071c0fa9396b3e`
previous changedFiles: src/plugin/advancedFormat/index.js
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
