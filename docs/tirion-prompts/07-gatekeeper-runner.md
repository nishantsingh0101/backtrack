# Task 07 — gatekeeper + nightly runner
- src/gate/decide.ts: merge iff attackFixed && equivalence==equivalent && testsPass && gate==OK; else park with a
  reason list. Pure function + tests for every combination.
- PR body template: before/after regex, attack length, timings table, growth curve, equivalence verdict + example
  strings, tests result, SonarQube gate link, Tirion session id. Hidden marker for idempotency.
- src/cli.ts `run`: load config, scout all targets, then process cases one by one through the journal until
  `--until` or `--max-cases`; safe to kill at any moment. Nightly schedule via `runDueOmegaDurableTaskSchedules`
  (schedule file runs/nightly.schedule.json).
- `drill`: starts `run`, waits until a case is inside the Witness step, kills the process (SIGKILL / taskkill /F),
  restarts, and prints the RESUMED line + proof that no PR was duplicated.
