# Task 16: the drill must use the real pipeline, never simulated steps

Read AGENTS.md, src/cli.ts (drillCommand) and src/run/night.ts (every `isDrillMode()` branch) first.

## Problem
`backtrack drill` is our pull-the-plug test. Today drill mode (`BACKTRACK_DRILL=1`) changes the pipeline: it skips the
real target clone and worktree (`getTargetGit` uses process.cwd(), the worktree is `../worktree-<id>`), and the
prosecute step writes a made-up prosecution (`reachability: 'drill simulated case'`, fixed timings). A pull-the-plug
test with simulated steps proves nothing, and the rules of our hackathon disqualify staged demos.
Also `drillCommand` waits only 60 seconds for the Witness, but a real Tirion fix takes 5 to 15 minutes.

## Required changes
1. Remove every behaviour change of drill mode from src/run/night.ts except one: when `BACKTRACK_DRILL=1`, the
   Witness step logs `DRILL_IN_WITNESS` and sleeps a few seconds before it starts, so the drill can kill the process
   during the Witness. Scout, prosecute, fix, worktree, PR and gate all run exactly as in a normal run.
2. `drillCommand` in src/cli.ts: wait up to 30 minutes (configurable with `--wait-minutes`) for `DRILL_IN_WITNESS`,
   then kill the whole process tree, start the same `run` again with the same `BACKTRACK_NIGHT`, and check from the
   journal and night.log that the resumed run logged a `RESUMED` line, did not run the fix step again, and opened no
   second PR. Print a short pass or fail summary with those facts. Keep `--simulate` only as the explicit, labelled
   offline mode used by tests.
3. Resume after a hard kill (real evidence from our pull-the-plug test on 23 Dec): the restarted run logged
   `RESUMED case=ec798deddb96 at step=fix skipped=1`, then failed the case with `Step fix is claimed by another
   driver until 2026-12-23T12:44:19.425Z; it was not executed. Retry after the claim lease ends, or reconcile`.
   The killed process still held the Omega claim lease for that step. In src/run/journal.ts (runCaseSteps) or
   src/run/night.ts, handle this case: when a step is claimed by another driver, log
   `CLAIM_WAIT case=<id> step=<step> until=<ISO time>`, wait until the lease ends (plus 5 seconds, at most 15
   minutes, using the injectable sleep so tests stay fast), then run the step. Never run a step while another live
   claim holds it, and never repeat a completed step.
4. Tests (node:test, with fakes, no real Tirion): drill mode no longer replaces the prosecution; the drill wait
   respects `--wait-minutes`; the summary reports RESUMED and the skipped fix step; a step claimed by another driver
   waits for the lease and then runs exactly once.

Rules: edit only src/. No em dashes, no emoji. Do not run npm install. Run `npx tsc --noEmit` and `npm test` and make
both pass. Short summary at the end.
