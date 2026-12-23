# Task 18: the Witness must never crash the night runner

Read AGENTS.md, src/agents/index.ts (witness), src/regex/equivalence.ts, src/regex/differential.ts and
src/regex/timeAttack.ts (it already runs work in a child process) first.

## What happened (official run, 23 Dec, 19:30 IST)
The night runner died with `FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed - JavaScript
heap out of memory` after 2 hours. It was in the Witness for case 2b045b49022c, a long regex with `[\s\S]*?` parts
(`id="crash-resume">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>`). The equivalence proof (refa DFA)
and the differential check run inside the runner process, so one pathological regex used the whole 4 GB heap and
killed the night.

## Required changes
1. Run the equivalence proof and the differential check in a child node process, like timeAttack does: pass the two
   regex literals (and fuzz settings) through a temp JSON file, give the child `--max-old-space-size=1024`, and kill
   it after 60 seconds (named constants). Parse its JSON result.
2. If the child times out, runs out of memory, or exits with an error, the verdict is
   `{ verdict: "unprovable", examples: [], reason: "equivalence proof stopped: <timeout|out of memory|error>" }` and
   the Witness goes on. The runner process must never run refa or the differential fuzz itself.
3. Keep the public `equivalence(...)` function for tests and add `equivalenceIsolated(...)` (or make the Witness use
   the isolated runner); the Witness and night runner must use the isolated one.
4. Tests (node:test): the isolated runner returns the same verdict as the in-process one for `^(a+)+$` vs `^a+$`;
   a child that exceeds the time limit (inject a tiny limit or a fake child) returns `unprovable` with the reason;
   the Witness keeps going after an unprovable result.

Rules: edit only src/. No em dashes, no emoji. Do not run npm install. Run `npx tsc --noEmit` and `npm test` and make
both pass. Short summary at the end.
