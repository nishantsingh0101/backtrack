# First official run, stopped after 1 h 34 min (23 Dec 2026, 13:11 to 14:45 IST)

We keep this run because it shows a real failure and how we fixed it.

What happened: every Tirion fix in this run was cancelled. The fixer started Tirion with
`--prompt-permission-mode fail-on-ask`. Tirion edited the regex and then asked to time it with `node -e`. That one
approval request was denied automatically, and the whole Tirion turn was cancelled (exit code 1). The night runner
still ran the Witness on the unchanged regex, so the report blamed "attack not fixed" and "tests failed" instead of
the real cause.

What we changed (task 12, built with Tirion, see `docs/tirion-prompts/12-fixer-reliability.md`):
- Tirion now runs with `allow-and-record`: approvals are recorded in the Tirion session instead of cancelling it.
  It still only has workspace access in a throwaway worktree, and the Witness checks everything afterwards.
- A failed attempt is reset and retried once, with the reason of the first failure.
- When Tirion does not produce a fix, the Witness, the PR and the gate are skipped, and the report says why.
- `witness.json` keeps the test output and `tirion-result.json` keeps every attempt.

We stopped this run, merged the fix, and started a new full run. That run is in `runs/2026-12-23/`.
