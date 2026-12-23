# Task 17: honest timings under load, and a site that tells the truth about a night in progress

Read AGENTS.md, src/regex/timeAttack.ts, src/agents/index.ts (prosecute, witness), src/run/night.ts (case entry,
counts), src/report/types.ts and src/report/render.ts first. Real evidence is in runs/2026-12-23/.

## Part A: timings under CPU load
`timeAttack` spawns a node child with `spawnSync(..., { timeout: timeoutMs })`. The child measures only `re.test`
with performance.now(), which is right, but the hard kill timeout also has to cover node's startup. On a busy machine
node startup alone can pass 2000 ms, so a fast regex comes back as "timeout". That makes the Prosecutor confirm safe
regexes and the Witness reject good fixes (our test `prosecute does not confirm a safe regex` fails under load).
Fix: kill the child only after `timeoutMs + STARTUP_ALLOWANCE_MS` (3000 ms, a named constant). Report "timeout" when
the child was killed, and otherwise the child's own measured time; if that measured time is above timeoutMs, report
"timeout" too. Add a test with a fake slow start (inject the spawn function) that a fast regex still returns its real
small time.

## Part B: the site and morning report on real data
1. In-progress cases: today a case that has not been decided yet has `decision: "needs-human"` and no reasons, so the
   site shows it as "Parked ... for review". Add `"pending"` to the decision type; the night runner writes
   `"pending"` when a case starts and the real decision at the end. In render.ts, show pending cases (and, for old
   data, needs-human cases with no reasons in a night whose status is in_progress) as "In progress", never as parked,
   and do not count them in "need you". In a finished night, a needs-human case with no reasons shows as
   "Stopped before a decision".
2. Timeline order and times: Night card timeline items must be sorted by time, and each case item must use the time of
   its decision (the latest event for that case, or the report's case `decidedAt` if you add it), not the shift start.
3. Worst freeze: the hero line and the Freeze Dial must use the worst confirmed `beforeMs`; a value equal to the
   attack timeout means "over 2 s" and must be shown as "> 2 s", not "n/a". Only show "n/a" when no case was confirmed.
4. "Last shift" in the header: for a night in progress, show the time elapsed since the start ("running, 1 h 05 m"),
   not "0 m".
5. Tests for each of these with small fixtures.

Rules: edit only src/. No em dashes, no emoji. Do not run npm install. Run `npx tsc --noEmit` and `npm test` and make
both pass. Short summary at the end.
