# Task 04 — cases, durable journal, logs
- src/cases/model.ts: Case {id, repo, file, line, pattern, flags, sonarIssueKey?, source: sonar|scan}, caseId().
- src/run/journal.ts: wrap Omega `runOmegaDurableTaskEpoch` with `FileOmegaDurableTaskJournalStore` at
  runs/<night>/journal. Steps: prosecute, fix, witness, pr, gate, decide, (merge|park). Activity steps pass
  `idempotencyKey = <caseId>:<step>` to side effects. On start, use `planOmegaDurableTaskRecovery` /
  `replayOmegaDurableTaskEpoch` so finished steps are replayed from the journal, never re-run.
- src/run/log.ts: night.log (ISO UTC timestamp + event, human readable) + events.jsonl; write
  `RESUMED case=<id> at step=<step> skipped=<n>` on recovery.
Test: a fake case with 4 steps; kill (throw) after step 2; re-run -> steps 1-2 replayed (side-effect counter stays
1), steps 3-4 run once.
