# Task 06 — Fixer: hand every change to Tirion
src/fixer/tirion.ts using `SubagentSupervisor`, `createShellSubagentProfile`, `FileSubagentSessionStore`,
`LocalSandbox` (inheritEnv false; pass only TIRION/model vars it needs).
- Write a task file per case: the regex, file:line, the attack (truncated preview + file path), the growth curve,
  constraints: "rewrite ONLY this regex so it runs in linear time and matches exactly the same strings; prefer
  possessive-free JS-compatible patterns; do not change other code; keep tests passing", plus up to 3 rewrite
  patterns from Omega memory that passed before.
- Run `tirion --prompt @task.md --format result-json --prompt-permission-mode fail-on-ask --timeout 900 --cd <wt>`.
  Parse stdout JSON (final_text, outcome, session_id, usage). Handle exit codes: 0 ok, 1 failed, 75 retry once,
  143 timeout. Save tirion-result.json in the case folder.
- Reject the attempt if the diff touches anything except the flagged file, or changes more than the regex line(s).
- If the Witness fails, give Tirion ONE retry with the failure facts (examples that changed / still slow).
Test with a fake `tirion` shell script that edits a file.
