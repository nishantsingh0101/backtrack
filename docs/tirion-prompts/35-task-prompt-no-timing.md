Fix the Tirion task prompt so Tirion stops freezing itself.

Evidence from a real night: on every timed-out case, Tirion spent its 15 minutes in `node -e` commands that ran the ORIGINAL vulnerable regex against the 5,000+ character attack string. Each such command hangs for minutes because of the very backtracking it is asked to fix, so only about 8 tool calls fit into 15 minutes and the attempt is cancelled before any edit. The task text in src/fixer/tirion.ts buildTaskMarkdown currently says: "You may run `node` to time the old and new regex on the attack string." That line causes it.

Change only buildTaskMarkdown in src/fixer/tirion.ts:
1. Replace that Tools line with these rules (keep the other Tools lines):
   - "Never run the original regex on the attack string or on any input longer than 30 characters: it freezes for minutes. That slowness is the bug you are fixing."
   - "Do not time anything. Backtrack's Witness measures the old and new regex after you finish, in a sandbox with a hard timeout."
   - "Make the edit first. If you want to check behaviour, compare old and new regex only on short inputs (under 30 characters), for example the strings in the target's tests."
   - "Aim to finish in under 5 minutes."
2. Add to Constraints: "Classic safe rewrites: remove nested or overlapping quantifiers, make adjacent repeats match disjoint character sets, or unroll the loop (`a+(?:b a+)*` style)."
3. Do not change anything else in the prompt or the file.
Update the existing test that checks buildTaskMarkdown (search src/fixer/*.test.ts for buildTaskMarkdown or tirion-task text) so it asserts the new "Never run the original regex" rule is present and the old "time the old and new regex on the attack string" text is gone.
Run `npx tsc --noEmit` and `npm test`; both must pass with 0 failures. Do not edit README.md, docs/ or runs/. Do not commit.
