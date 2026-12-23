# Task 14: read the fix back correctly and keep Tirion's evidence (found in the second official run)

Read AGENTS.md, src/fixer/tirion.ts, src/fixer/index.ts, src/run/night.ts and `extractRegexLiteralFromSource` in
src/agents/index.ts first.

## What went wrong (real evidence from runs/2026-12-23, case eda4282d7079)
1. Tirion correctly rewrote the regex on src/fixer/tirion.ts line 222 to
   `/(?:modified|changed|edited|updated|wrote)(?:\s*:\s+|\s+)([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)/`.
   `readRegexFromFile` in src/fixer/tirion.ts reads the new regex back with a hand-written pattern
   (`/\/((?:\\.|[^/\\\n])+)\/([dgimsuvy]*)/g`) that stops at the `/` inside the character class `[A-Za-z0-9_./\\-]`.
   The Witness then tested a truncated regex (`... ([A-Za-z0-9_.`), which is not even valid, so it reported
   "attack not fixed" and "equivalence unprovable" for a fix that was probably fine.
2. When the flagged line has no changed regex, `readRegexFromFile` falls back to scanning every line of the file and
   returns the first regex that differs from the original. That can return an unrelated regex from another line.
3. `tirion-result.json` (all attempts with stdout, stderr, outcome, exit code) and `tirion-task.md` are written to
   `<worktree>/.backtrack/cases/<id>/attempt-N/`. The worktree is removed after the case, so this evidence is lost.
   `runs/<night>/cases/<id>/` has no tirion-result.json at all.

## Required changes
1. Rewrite `readRegexFromFile` to use `extractRegexLiteralFromSource` (TypeScript compiler API) on the edited file.
   Look at the flagged line first, then at most 3 lines above and below (Tirion may reformat). Return the regex
   literal from that window that differs from the original. If the regex in that window is unchanged or there is no
   regex literal, return `{ error: "Tirion did not change the flagged regex" }`. Never scan the rest of the file.
2. After the fix step (success or failure), copy `tirion-result.json` and every `attempt-N/tirion-task.md` from the
   worktree's `.backtrack/cases/<id>/` into `runs/<night>/cases/<id>/` (keep the attempt folders), before the
   worktree is removed. The night runner must not overwrite the copied tirion-result.json with a shorter summary.
   Keep the simulate-mode behaviour as it is.
3. Tests (node:test):
   - `readRegexFromFile` returns the full regex for the real line above, with a `/` inside a character class.
   - It returns the error when the flagged line is unchanged, even if another line in the file has a different regex.
   - It finds the new regex when Tirion moved it one line down.
   - After a fake fix in a temp worktree, `runs/<night>/cases/<id>/tirion-result.json` exists with the attempts.

Rules: edit only src/. No em dashes, no emoji. Run `npx tsc --noEmit` and `npm test` and make both pass.
Short summary at the end.
