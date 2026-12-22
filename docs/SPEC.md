# Backtrack — specification

**One line:** a security night shift that stops one input from freezing your server.

Every night Backtrack reads the regexes SonarQube flags as catastrophic backtracking (S5852, CRITICAL) or
non-linear (S8786), proves each danger with a real attack in a sandbox, has **Tirion** rewrite it, proves the
rewrite is safe and says exactly what (if anything) it now treats differently, and merges only what is proven
and passes the SonarQube quality gate. In the morning the team reads one page.

## Judging map (keep every task pointed at this)
| Criterion | How Backtrack earns it |
|---|---|
| Tirion + SonarQube (25) | SonarQube is the detector (S5852/S8786) and the referee (PR quality gate). Tirion writes every fix, headless. Issues close visibly on real forks. |
| Omega (25) | Named agents with handoffs; every case is a durable journalled task; crash → resume, no step or PR repeated; nightly schedule; memory of fixes that worked. |
| Work together (20) – Best | Omega hands every code change to Tirion; nothing merges until SonarQube's gate passes. |
| Real team (20) | A real security chore (445 advisories, 163 in 2026, Cloudflare/Stack Overflow outages) with machine-checked evidence per change. |
| Video (10) | Opens on a frozen server (zod CVE-2023-4316, 34 characters). |

## Pipeline per case (a "case" = one regex at one location)
1. **Scout** – `sonar.issues(projectKey, rules=[javascript:S5852, typescript:S5852, javascript:S8786, typescript:S8786])`
   plus a local scan (acorn regex literals + `new RegExp("...")`) checked with `scslre`/`recheck` to catch misses.
   Case id = sha256(repo + file + line + pattern + flags), first 12 hex chars.
2. **Prosecutor** – `recheck` builds an attack; run it in a child process with a hard timeout (default 2000 ms)
   at lengths 1k/5k/20k/50k to show the growth curve. Verdict `CONFIRMED` (>=100 ms) or `NOT_REPRODUCED` (skip).
   Exploitability note (deterministic heuristics): is the regex reachable from request/body/headers/query/env/file
   input? Label `user-input`, `internal`, `unknown`. Never claim exploitability without a reason string.
3. **Fixer** – Omega hands the case to **Tirion** via `SubagentSupervisor` + `createShellSubagentProfile`:
   `tirion --prompt @<task.md> --format result-json --prompt-permission-mode fail-on-ask --timeout 900 --cd <worktree>`.
   One git worktree + branch per case (`backtrack/<caseId>`). Tirion may edit only the flagged file.
4. **Witness** – deterministic checks, each recorded with its raw output:
   a. new regex is `safe` per recheck; b. the same attack now runs < 10 ms; c. **equivalence** with refa:
   `equivalent` | `different` (+ up to 5 example strings whose result changed, from the symmetric difference) |
   `unprovable` (backreferences/lookarounds/too large → differential test on 20k generated short strings);
   d. the repo's own test command passes in the worktree.
5. **Gatekeeper** – push branch, open PR (idempotent: reuse an existing PR for the same head), wait for the
   SonarQube Cloud PR analysis, read `api/qualitygates/project_status?projectKey=..&pullRequest=N`.
   **Merge only if** attack fixed AND equivalence == equivalent AND tests pass AND gate == OK.
   Otherwise leave the PR open labelled `needs-human` with the evidence in the PR body. Never push to main directly.
6. **Reporter** – morning report "Regex Autopsy" (HTML + Markdown, optional Discord webhook).

## Omega design
- Agents (each `agent({...})` with a clear role and `handoffs`): `scout` → `prosecutor` → `fixer-desk` → `witness` →
  `gatekeeper` → `reporter`. Models only write explanations (why it matters, what changed). Decisions are code.
- Durability: each case runs as `runOmegaDurableTaskEpoch` with `FileOmegaDurableTaskJournalStore` under
  `runs/<night>/journal/`. Steps are activities with `idempotencyKey = <caseId>:<step>`. Side effects (branch push,
  PR open, merge, comment) pass the key on and check GitHub before acting, so a re-run replays, never repeats.
- Recovery: on start, `planOmegaDurableTaskRecovery` + `replayOmegaDurableTaskEpoch` for unfinished cases.
- Schedule: `runDueOmegaDurableTaskSchedules` with a `nightly` schedule file; `backtrack run --until 07:00`.
- Memory: `@future-agi/omega-memory` stores rewrite patterns that passed the Witness, fed to the next Tirion task.

## Logs and evidence (judges read these)
- `runs/<night>/night.log` – one timestamped line per event (ISO 8601 UTC), human readable.
- `runs/<night>/events.jsonl` – machine events. `runs/<night>/cases/<caseId>/` – attack.json, timings.json,
  tirion-result.json, witness.json, pr.json.
- Every resume writes `RESUMED case=<id> at step=<step> skipped=<n completed steps>`.

## CLI
`backtrack run [--until HH:MM] [--max-cases N]` · `backtrack drill` (pull-the-plug demo helper) ·
`backtrack backtest` (replay real advisories) · `backtrack report <night>` · `backtrack doctor` (checks env).

## Config `backtrack.config.json`
`{ "targets": [{ "repo": "owner/fork", "branch": "main", "sonarProjectKey": "...", "testCmd": "npm test" }],
   "attackTimeoutMs": 2000, "slowMs": 100, "fixedMs": 10, "fuzzCount": 20000 }`
Env (`.env.example`): `SONAR_TOKEN`, `GITHUB_TOKEN` (or gh auth), `TIRION_BIN` (default `tirion`), model keys for Omega agents.

## Safety
Attacks run only in child processes with timeouts and only against local clones of forks. No upstream PRs.
No live services. The report never calls a regex "exploitable" without a reachability reason.
