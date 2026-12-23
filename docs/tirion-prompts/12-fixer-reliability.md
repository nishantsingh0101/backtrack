# Task 12: fixer reliability (found in the first official run)

Read AGENTS.md, docs/SPEC.md, docs/CONTRACTS.md, src/fixer/tirion.ts, src/fixer/index.ts, src/agents/index.ts and src/run/night.ts first.

## What went wrong (real evidence from runs/2026-12-23)
Three cases out of three failed. In each one Tirion edited the regex, then tried to time it with a `node -e` command.
The fixer starts Tirion with `--prompt-permission-mode fail-on-ask`, so that single approval request was denied and
the whole Tirion turn was cancelled (exit code 1). The night runner then still ran the Witness, on the old regex and
on a half-edited worktree, so the report said "attack not fixed" and "tests failed". The real cause, "Tirion was
cancelled by a permission request", appears nowhere in the report.

## Required changes
1. `src/fixer/tirion.ts`: run Tirion with `--prompt-permission-mode allow-and-record` and `--access workspace`.
   Every approval is still recorded in the Tirion session, the worktree is a throwaway, and the Witness verifies
   everything independently afterwards. Keep `--format result-json`, `--timeout 900` and `--cd <worktree>`.
2. The task markdown that the fixer writes for Tirion: add a "Tools" section saying Tirion may run `node` to time
   the old and new regex on the attack string, must not run `npm install`, must not use the network, must not
   commit, and should finish with a one-line summary. Keep the rest of the task text.
3. Retry: if attempt 1 does not produce a valid single-regex-line edit, reset the flagged file in the worktree
   (`git checkout -- <file>`) and run Tirion once more (attempt 2) with the reason of the first failure added to the
   task. `FixResult.attempts` must report the real number of attempts. At most 2 attempts.
4. `src/run/night.ts`: if the fix is not ok after the attempts, do NOT run the Witness. Reset the worktree file,
   decide `failed` with a clear reason such as `Tirion did not produce a fix (cancelled after a permission request)`
   or `Tirion did not produce a fix (timeout)`, using the real outcome, and log an event for it. Never report
   "attack not fixed" or "tests failed" for a regex that Tirion did not change.
5. Evidence: `witness.json` must include the last 4000 characters of the test command output (`testsOutput`) and
   its exit code, and `tirion-result.json` must keep the `stdout`, `stderr`, `outcome`, `exitCode` and `error`
   fields for every attempt (`attempts: [...]`). The night runner must not overwrite that file with a shorter summary.
6. Tests (node:test): permission mode is allow-and-record; a failed attempt 1 followed by a good attempt 2 gives
   ok with attempts 2; two failed attempts give failed with the Tirion reason and the Witness is not called;
   witness.json contains testsOutput. Use fakes, never call real Tirion in tests.

Rules: edit only src/. No em dashes, no emoji. Run `npm test` and `npx tsc --noEmit` and make both pass.
Short summary at the end.
