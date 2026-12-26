# Backtrack

[![CI](https://github.com/nishantsingh0101/backtrack/actions/workflows/ci.yml/badge.svg)](https://github.com/nishantsingh0101/backtrack/actions/workflows/ci.yml)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=nishantsingh0101_backtrack&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=nishantsingh0101_backtrack)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Backtrack is a security night shift for teams whose SonarQube Cloud keeps flagging dangerous regular expressions.
Overnight, six agents find each flagged regex, prove it can freeze a server, let Tirion rewrite it, prove the rewrite
matches exactly the same strings, and merge only when SonarQube's quality gate passes. Anything unproven waits for a
human in the morning report.**

Built with **Tirion**, runs on **Omega**, gated by **SonarQube Cloud**. WeMakeDevs Night Shift hackathon, 17 to 23 Dec 2026.

| | |
|---|---|
| Demo video (2:53) | https://youtu.be/GhbOKkMqFXs |
| Website and morning report | https://nishantsingh0101.github.io/backtrack/ |
| SonarQube Cloud (gate passing on `main`) | https://sonarcloud.io/project/overview?id=nishantsingh0101_backtrack |
| Official run log | [runs/2026-12-23/night.log](runs/2026-12-23/night.log) |
| Second run (24 Dec) | [results](#second-run-24-dec-2026) · [runs/2026-12-24/night.log](runs/2026-12-24/night.log) |
| Third and fourth runs (25 Dec) | [results](#third-and-fourth-runs-25-dec-2026) · [runs/2026-12-25-run2/night.log](runs/2026-12-25-run2/night.log) |
| A pull request opened by Backtrack | https://github.com/nishantsingh0101/backtrack/pull/2 |

## Judges, start here

| You score | Open this |
|---|---|
| Use of Tirion and SonarQube (25) | [How Tirion built Backtrack and fixes at night](#tirion-it-built-backtrack-and-it-is-the-fixer-at-night), the [numbered prompts Tirion built it from](docs/tirion-prompts/) and [their logs](docs/tirion-build/logs/), the [SonarQube gate on `main`](https://sonarcloud.io/project/overview?id=nishantsingh0101_backtrack), and [a proven fix, end to end](#a-proven-fix-end-to-end) |
| Use of Omega (25) | [Agents, handoffs and the durable journal](#omega-the-agents-the-handoffs-and-the-durable-journal): the crew in [`src/agents/index.ts`](src/agents/index.ts), the journal and resume in [`src/run/journal.ts`](src/run/journal.ts), each Tirion run as a supervised Omega session in [`src/fixer/tirion.ts`](src/fixer/tirion.ts) |
| How the two work together (20) | [How they work together](#how-they-work-together): SonarQube finds the regex, Omega's crew proves the attack, Tirion rewrites it, the Witness proves the rewrite, and SonarQube's gate decides the merge |
| Would a real team leave this running? (20) | [`npm run demo`](#quickstart) (pull the plug yourself, no keys), the [official run log](runs/2026-12-23/night.log) with a real crash and resume, the [pull-the-plug test](#the-pull-the-plug-test), [tamper-evident logs you can verify](#tamper-evident-logs), and the Witness that [refused every unproven rewrite](#second-run-24-dec-2026) |
| Demo video (10) | https://youtu.be/GhbOKkMqFXs |

## What's new

Backtrack keeps improving from what each real night teaches it. Every item below was built by Tirion from a numbered
prompt in [docs/tirion-prompts/](docs/tirion-prompts/) and tested on the real forks in the
[25 Dec runs](#third-and-fourth-runs-25-dec-2026).

| Since | What Backtrack does now | Code |
|---|---|---|
| 25 Dec | **The Witness teaches Tirion.** A rejected rewrite goes back to Tirion with the exact reason, the attack and the strings that differ, up to 2 more rounds (`REFIX`). In production one rewrite went from 933 ms to 0.17 ms this way, and the proof still caught that it rejects `[[]`. | [`src/run/refix.ts`](src/run/refix.ts) |
| 25 Dec | **Model fallback.** Tirion's model comes from an ordered list; quota errors and repeated timeouts move to the next model (`MODEL_SWITCH`, 9 times on 25 Dec). | [`src/fixer/models.ts`](src/fixer/models.ts) |
| 25 Dec | **Leave it running.** `npm run night` checks the setup, keeps the machine awake and restarts the run after a crash; `npm run status` shows the live night. | [`src/run/supervisor.ts`](src/run/supervisor.ts), [`src/run/status.ts`](src/run/status.ts) |
| 25 Dec | **Tamper-evident logs.** Every event is hash-chained; `npm run verify-log` proves no line was edited or removed. | [`src/run/verify-log.ts`](src/run/verify-log.ts) |
| 25 Dec | **Spending caps** per night and per case, and the cost of each Tirion run in the report. | [`src/run/night.ts`](src/run/night.ts) |
| 25 Dec | **Keyless demo.** `npm run demo` runs a whole night with fakes, pulls the plug halfway and proves the resume, no keys needed. | [`src/run/demo.ts`](src/run/demo.ts) |
| 25 Dec | **CI** on Ubuntu and Windows with a coverage check, plus the demo on every push. | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |
| 26 Dec | **Salvaged edits.** If Tirion runs out of time after editing, the Witness still judges the edit instead of throwing it away. | [`src/run/night.ts`](src/run/night.ts) |
| 26 Dec | **Respects target hooks.** When a target repository's pre-commit hook cannot run, the case is parked for a human; Backtrack never uses `--no-verify`. | [`src/run/night.ts`](src/run/night.ts) |
| 26 Dec | **A clearer website.** Evidence links on every page, count tiles, a case table you can filter, the six agents on every case page, a page of every Tirion session and Omega event, and a light, readable design that puts the report first on phones. | [`src/report/`](src/report/) |

---

## The problem

Some regular expressions answer instantly for normal input but take seconds, minutes or hours for one crafted input,
because the regex engine backtracks through an exponential number of paths. One request is enough to freeze a whole
Node.js server, because the event loop is blocked while the regex runs. This is ReDoS (CWE-1333).

- **2 July 2019:** one regex in a WAF rule took **Cloudflare** down worldwide
  ([Cloudflare's postmortem](https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/)).
- **20 July 2016:** one whitespace-trimming regex took **Stack Overflow** offline for 34 minutes
  ([Stack Overflow's postmortem](https://stackstatus.tumblr.com/post/147710624694/outage-postmortem-july-20-2016)).
- **163** ReDoS advisories were published **so far in 2026** in the GitHub Advisory Database, up from 51 in 2025, in
  packages such as axios, joi, nodemailer and minimatch
  ([live list](https://github.com/advisories?query=cwe%3A1333)).

**Who has this problem:** any team that runs SonarQube Cloud on a JavaScript or TypeScript codebase. SonarQube already
flags these regexes (`S5852`, security, and `S8786`, super-linear runtime). But fixing them is slow and risky: a
rewrite that looks equivalent can quietly accept or reject different input, so nobody wants to touch them and the
warnings pile up. On the forks we tested, SonarQube reports 24 such regexes in `marked` and 7 in `dayjs`.

**What Backtrack does about it:** it takes that chore overnight, proves every claim with measurements and a formal
equivalence check, and only merges what it can prove. Sources for every number above: [docs/FACTS.md](docs/FACTS.md).

---

## Demo

**Video (2:53):** https://youtu.be/GhbOKkMqFXs. It shows the problem live, the architecture, Tirion building
Backtrack, the official night run, a rejected fix, a pull-the-plug test and a proven fix.

**The problem, live.** The demo signup server in [examples/demo-signup](examples/demo-signup) uses the email regex
that zod shipped before CVE-2023-4316. Twenty-one characters answer in 0.02 s, thirty-three take 4 s, and at
thirty-seven characters the server stops answering, even on `/health`:

![The vulnerable signup server freezing](docs/media/before-frozen.png)

**After the fix** (proven equivalent by Backtrack's Witness, see [Evidence](#a-proven-fix-end-to-end)), the same
requests answer in milliseconds:

![The fixed signup server answering instantly](docs/media/after-fixed.png)

**The website** is generated from the real run data in `runs/` and published on GitHub Pages. The home page shows
the latest night, with links to the video, the SonarQube gate, the official run log and every pull request:

![The Backtrack website](docs/media/website.png)

**Every case gets its own page** with the six agents' steps, the regex before and after, the measured attack, the
growth curve, the equivalence verdict, the tests, the gate and the decision. This one is from 25 Dec: after one refix
round Tirion's rewrite answered the attack in 0.17 ms instead of 933 ms:

![A case page: before and after, the measured attack and the growth curve](docs/media/case-page.png)

...and the Witness still refused it, because the DFA proof found strings the two regexes treat differently:

![The proof section of the same case page](docs/media/case-proof.png)

**Pull requests carry the evidence.** When the Witness has a fix, the Gatekeeper opens a pull request with the attack,
the timings and the growth curve:

<img src="docs/media/pull-request.png" alt="A pull request opened by Backtrack" width="520">

---

## How it works

```mermaid
flowchart LR
    SQ[(SonarQube Cloud<br/>S5852 / S8786 issues)] --> S[1 Scout]
    S -->|case| P[2 Prosecutor]
    P -->|confirmed slow| F[3 Fixer desk]
    P -->|not slow| R
    F -->|task + evidence| T[[Tirion, headless<br/>in a git worktree]]
    T -->|rewritten regex| W[4 Witness]
    W -->|proven| G[5 Gatekeeper]
    W -->|rejected: reason and counterexample<br/>up to 2 more rounds| F
    W -->|not proven| R
    G -->|pull request| GH[(GitHub)]
    GH -->|PR analysis| SQ
    G -->|gate passed: merge<br/>otherwise: park for a human| R[6 Reporter]
    R --> MR[Morning report<br/>and website]
    J[(Omega durable journal<br/>one per case)] -.- S & P & F & W & G & R
```

Each flagged regex becomes one **case**, and each case is an **Omega durable task**. The six agents hand the case to
each other with Omega handoffs:

| Agent | What it does | Why it exists |
|---|---|---|
| **1. Scout** | Reads the open `S5852` and `S8786` issues from SonarQube Cloud for each target repository and finds the exact regex literal at the flagged line with the TypeScript compiler API. | Starts from real findings, not guesses. |
| **2. Prosecutor** | Builds an attack string with `recheck` and times it in a **child process** with a hard timeout, at growing lengths (1,000 to 50,000 characters), and records the growth curve. It also notes whether the regex is reachable from user input. If the regex is not really slow, the case stops here. | Every claim is measured, and an attack can never freeze Backtrack itself. |
| **3. Fixer desk** | Runs **Tirion** headless in a fresh git worktree with the attack evidence and strict rules: rewrite only that regex, keep it equivalent, make it linear. It retries once with the reason of the first failure, and it picks Tirion's model from an ordered list, moving to the next model on a quota error or repeated timeouts. | Tirion does the code change; Backtrack never edits code itself. |
| **4. Witness** | Checks the rewrite without trusting Tirion: the same attack must now take under 10 ms, `recheck` must rate it linear, `refa` must prove (minimized DFAs) that it matches **exactly the same strings**, 20,000 random inputs must agree, and the repository's own tests must pass. The proof runs in a memory-capped child process. If the new regex behaves differently, it lists the exact example strings. When it rejects a rewrite (still slow, different strings, or failing tests), it sends Tirion the exact reason, the attack and the strings that differ, and Tirion tries again, up to 2 more rounds (`REFIX` in the log, every round's evidence kept as `witness-round-N.json`). | A fix that changes behaviour is worse than no fix, and a rejected fix should teach the next attempt. |
| **5. Gatekeeper** | Opens a pull request with the evidence and waits for SonarQube Cloud's quality gate on it. It merges **only** when the attack is fixed, equivalence is proven, tests pass and the gate passes. Everything else is labelled `needs-human` and left open. | Nothing merges until SonarQube passes it. |
| **6. Reporter** | Writes `report.json`, the morning report (HTML and Markdown) and the website from the run's journal. | So a human can see in the morning what was fixed, the proof, and what needs them. |

**Pull the plug.** Every step of a case (prosecute, fix, witness, pr, gate, decide, merge) is journaled by Omega
under `runs/<night>/journal/<case>.jsonl` with an idempotency key. If the process is killed at any moment, the next
start plans recovery from the journal, skips finished steps and repeats no side effects: no second Tirion run for a
finished fix, no second pull request, no second comment. If the killed process still holds a step's claim lease, the
new run waits for it to expire instead of running the step twice.

Detailed design: [docs/SPEC.md](docs/SPEC.md) · module contracts: [docs/CONTRACTS.md](docs/CONTRACTS.md) ·
website design: [docs/DESIGN-v3.md](docs/DESIGN-v3.md).

---

## How we used Tirion, Omega and SonarQube

### Tirion: it built Backtrack, and it is the fixer at night
- **Every feature of Backtrack was written by Tirion.** Each task starts as a prompt in
  [docs/tirion-prompts/](docs/tirion-prompts/) (01 scaffold to 46 invisible characters and long reasons), and every Tirion session's result
  and log is committed in [docs/tirion-build/logs/](docs/tirion-build/logs/), including the follow-up tasks (13, 16b
  to 16e, 17b to 17d, 19, 20) that fixed what the official run uncovered, and the later tasks (23 to 34:
  the refix loop, model fallback, keyless demo, supervisor, hash-chained logs, spending caps and the website's
  evidence pages). Commits made from Tirion's work say "(built with Tirion)".
- **At night, Tirion is the Fixer desk:** `tirion --prompt @task.md --mode build --access workspace
  --prompt-permission-mode allow-and-record --format result-json`, one session per case, in its own worktree.
  `allow-and-record` lets Tirion work unattended while every approval is still recorded in its session.
- Tirion is run as a **supervised Omega subagent** with a sandbox that does not inherit the environment, so Tirion
  never sees the SonarQube or GitHub tokens.

### Omega: the agents, the handoffs and the durable journal
From `@future-agi/omega-core`:
- `agent({ handoffs })` defines the six agents and their handoff order ([src/agents/index.ts](src/agents/index.ts)).
- `runOmegaDurableTaskEpoch`, `FileOmegaDurableTaskJournalStore`, `planOmegaDurableTaskRecovery` and
  `replayOmegaDurableTaskEpoch` make every case crash-safe and idempotent ([src/run/journal.ts](src/run/journal.ts)).
- `SubagentSupervisor`, `createShellSubagentProfile`, `FileSubagentSessionStore` and `LocalSandbox` run Tirion as a
  supervised worker with timeouts ([src/fixer/tirion.ts](src/fixer/tirion.ts)).

### SonarQube Cloud: the input and the gate
- **Input:** the Scout works only from SonarQube issues (`S5852`, `S8786`) on each target.
- **Gate:** the Gatekeeper never merges a pull request until SonarQube Cloud's quality gate on it passes.
- **Our own code:** the quality gate on `main` passes with the default gate, not weakened. Getting there meant real
  fixes: the demo regex (`S5852`, commit [ad64ade](https://github.com/nishantsingh0101/backtrack/commit/ad64ade)),
  child processes started by absolute path (`S4036`, commit
  [e5db88f](https://github.com/nishantsingh0101/backtrack/commit/e5db88f)), and declaring test files as tests and not
  analysing generated run output for SonarCloud automatic analysis ([.sonarcloud.properties](.sonarcloud.properties)).

### How they work together
**Every code change goes through Tirion, and nothing merges until SonarQube passes it.** SonarQube finds the
problem, Tirion writes the change, Backtrack's Witness proves it, SonarQube gates it, and Omega keeps every step
durable so a crash never repeats work.

---

## Evidence: does it work?

Every night ran on real forks with real SonarQube findings, and every log is published unedited. Newest first:

| Night | Found | Confirmed slow | Fixes rejected or failed | Merged | Log |
|---|---|---|---|---|---|
| [25 Dec, marked and dayjs](#third-and-fourth-runs-25-dec-2026) | 38 | 30 | 30 | 0 | [night.log](runs/2026-12-25-run2/night.log) |
| [24 Dec, marked](#second-run-24-dec-2026) | 60 | 51 | 48 | 0 | [night.log](runs/2026-12-24/night.log) |
| [23 Dec, official run](#the-official-run-23-dec-2026) | 35 | 29 | 26 | 0 | [night.log](runs/2026-12-23/night.log) |

Nothing was merged on any night because no rewrite was both fast and proven to match exactly the same strings. Each
night found bugs in Backtrack itself, and Tirion fixed them the same day (listed under each night).

<!-- run-2026-12-25:begin -->
### Third and fourth runs (25 Dec 2026)

They tested the features built on 25 Dec (refix loop, model fallback, resume with a stable session key) on the real
forks. Logs: [runs/2026-12-25/night.log](runs/2026-12-25/night.log) (a scheduled dayjs run on the old build) and
[runs/2026-12-25-run2/night.log](runs/2026-12-25-run2/night.log) (marked, then dayjs, on the new build).

| Time (IST) | What happened |
|---|---|
| 13:35 to 15:00 | Scheduled dayjs run on the build from before these features: 8 cases, all failed. Stopped on purpose so the new build could run. |
| 15:00 | Second run starts on `marked` with the new build. After two timeouts nothing switched models: Tirion's results never reached the rotation. Fixed by Tirion (task 28d); restarted at 15:44 and the journal resumed the interrupted case (`RESUMED ... at step=fix skipped=1`). |
| 16:17 | First `MODEL_SWITCH` in production: Laguna to glyph-cluster after two timeouts. Nine switches over the night, in both directions. |
| 16:32 | First `REFIX` in production: the Witness measured a rewrite as still slow (1,206 ms under attack) and sent it back with the evidence. |
| 18:16 to 21:17 | The internet connection kept dropping for about three hours; many Tirion attempts failed with "getaddrinfo failed" because no model could be reached. The run kept going and finished its window. |
| 21:54 | `marked` part ends at its stop time (`NIGHT_STOP reason=until`). |
| 21:56 | `dayjs` part starts in the same night folder. |
| 23:35 | Restarted with the fixed task prompt (task 35): Tirion had been freezing itself by timing the original regex on the 50,000-character attack string, because our prompt invited it to. |
| 01:57 | `NIGHT_END`. |

| Flagged regexes found | Confirmed slow under attack | Not really slow (left alone) | Fixes rejected or failed | Merged |
|---|---|---|---|---|
| 38 | 30 | 8 | 30 | 0 |

**Every rewrite that reached the Witness was rejected, with evidence.**

| Case | Regex | What happened |
|---|---|---|
| `9af0501c21f9` | dayjs `src/plugin/localizedFormat/utils.js:14` | After one refix round the rewrite answered the attack in 0.17 ms instead of 933 ms (about 5,400 times faster) and dayjs's tests passed, but the DFA proof showed it **matches different strings**: it rejects `[[]`, which the original accepts. Not merged. Opening its review pull request then failed because dayjs's own pre-commit hook (`npm run lint`) cannot run on Windows; Backtrack respects target hooks (task 38 parks such cases for a human instead of marking them failed). |
| `d2561d623634` | dayjs `src/plugin/buddhistEra/index.js:10` | First rewrite matched different strings, the second was still slow; after two refix rounds still slow (1,513 ms). Not merged. |
| `a0183234e8ae` | marked `src/rules.ts:259` | Still slow (1,206 ms) and marked's tests failed after one refix round. Not merged. |

Why the rest failed: both free models (`poolside/laguna-xs-2.1` on NVIDIA's free API and `cheaperinference/glyph-cluster`)
ran out of the 15-minute limit on most cases; NVIDIA's endpoint was slow and dropped connections that night.

**Bugs these runs found in Backtrack, all fixed by Tirion the same night** (prompts and logs in
[docs/tirion-prompts/](docs/tirion-prompts/)):
- the model rotation was never told the outcome of a run, and a run killed by Backtrack's own time limit did not count
  as a timeout (tasks 28d, 28e);
- a restart made a new Omega session-store key, so a resumed case could not open Tirion's saved session (task 28e);
- the local scan picked up build output that git ignores (`lib/marked.esm.js`) (task 34);
- the task prompt invited Tirion to time the slow regex on the attack string, which froze it (task 35);
- an edit Tirion made before running out of time was thrown away instead of being judged by the Witness (task 36).
<!-- run-2026-12-25:end -->

<!-- run-2026-12-24:begin -->
### Second run (24 Dec 2026)

We ran Backtrack again with the scanner fix from task 23 to see how it does over a full shift. Log: [runs/2026-12-24/night.log](runs/2026-12-24/night.log) · report: [runs/2026-12-24/report.json](runs/2026-12-24/report.json) · morning report: [runs/2026-12-24/morning-report.md](runs/2026-12-24/morning-report.md)

Status: **Finished** at 19:33 IST: it reached its stop time (`NIGHT_STOP reason=until`) and wrote `NIGHT_END`. The report says `status=error` because Backtrack marks a night as an error when any case throws; here that was the build-bundle bug described below, not a crash. The 17.8 h shift length in the morning report counts from the first start at 01:47 and includes the power-off; the night shift actually worked about 3 h 50 min before the power-off and 6 h after the restart.

| Time (IST) | What happened |
|---|---|
| 01:47 | Run started. Its first cases were regexes inside our own test files, kept on purpose to test the old slow versions. |
| 03:54 | Tirion changed the Scout to skip test files and comments (task 23, commit [dd7bcbe](https://github.com/nishantsingh0101/backtrack/commit/dd7bcbe)); run restarted at 03:57. |
| 05:37 | **The laptop powered off** (Windows event 1074, power off). The run had no chance to write `NIGHT_END`. |
| 13:32 | Same command again. The Omega journal resumed the interrupted case: `RESUMED case=5bc9375bc663 at step=fix skipped=1`. Tirion's model switched to `gemini-2.5-flash` after its free quota reset. |
| 14:57 | Gemini's free daily request limit ran out; 9 cases failed within two minutes before Tirion was switched back to `glyph-cluster` (our quota watcher looked for the wrong error text). |
| 19:33 | `NIGHT_END`. |

| Flagged regexes found | Confirmed slow under attack | Not really slow (left alone) | Fixes failed | Pull requests parked for a human | Merged | Still to do |
|---|---|---|---|---|---|---|
| 60 | 51 | 8 | 48 | 3 | 0 | 1 |

Cases per target so far: `backtrack` 9, `marked` 51.

Why fixes failed: Tirion timed out (14); flagged file is a build output not tracked by git (13); Gemini free-tier daily limit reached (10); Tirion stopped without a usable fix (6); Gemini API rejected a tool call (3); Tirion left the regex unchanged (2).

**Fixes that passed the tests, and why none was merged.** Three rewrites passed `marked`'s own tests. All three were held because the Witness could not prove the new regex matches the same strings (each uses a lookahead, a backreference or a `$` inside a group, which the equivalence checker does not model). Looking at them by hand shows the Witness was right to hold every one:

| Case | Regex | What Tirion changed | Verdict |
|---|---|---|---|
| [marked #1](https://github.com/nishantsingh0101/marked/pull/1) | `src/rules.ts:176`, code fences | Replaced a lookahead (which also accepts the end of the input) with a match that requires a newline | **Changes behaviour**: a fence on the last line of a document without a trailing newline no longer matches. Correctly not merged. |
| [marked #2](https://github.com/nishantsingh0101/marked/pull/2) | `src/rules.ts:179`, hr | `[\t ]` became `[ \t]` | **No change at all**: the same character set, so the regex is exactly as slow as before. Correctly not merged. |
| `14dc16a6a44d` (no pull request; parked before one was opened) | `src/rules.ts:376`, inline code | The middle part (one or more non-backtick characters, `+`) became zero or more, lazily (`*?`) | **Changes behaviour**: an empty code span now matches, for example two backticks followed by a letter. Correctly not merged. |

**A bug this run found in Backtrack itself.** The lines of #1 and #2 hold two regex literals (`.replace(/hr/g, / {0,3}(?:...)/)`). When reading the rewrite back, Backtrack takes the first literal (`/hr/`, `/fences/`), so the "after" timing in these two pull requests (0.004 ms and 0.008 ms) was measured on the wrong regex and is not real. The decision was still right, because the merge rule also needs proven equivalence. **Fixed by Tirion after the run** (task 24, commit [a5fda1c](https://github.com/nishantsingh0101/backtrack/commit/a5fda1c)): the read-back now takes the literal at the same position on the line.

**A second bug.** SonarQube also flags regexes in `marked`'s built bundle `lib/marked.esm.js`. That folder is in `.gitignore`, so the file is not in git. Tirion still gets its full attempt (up to 15 minutes), and the case only fails afterwards, when the Fixer desk tries to reset the file. The Scout should have skipped them. **Fixed by Tirion after the run** (task 25, commit [b4a112a](https://github.com/nishantsingh0101/backtrack/commit/b4a112a)): the Scout now skips them.
<!-- run-2026-12-24:end -->

### The official run (23 Dec 2026)
Log: [runs/2026-12-23/night.log](runs/2026-12-23/night.log) · report: [runs/2026-12-23/report.json](runs/2026-12-23/report.json)
· morning report: [runs/2026-12-23/morning-report.md](runs/2026-12-23/morning-report.md)

| Time (IST) | What happened |
|---|---|
| 17:29:51 | Official run started (`NIGHT_START`), targets: this repository, our forks of `marked` and `dayjs`. |
| 19:00 | Tirion's first model (`cheaperinference/glyph-cluster`) timed out on every fix, so we switched Tirion's build role to `gemini-2.5-flash` in Tirion's own settings. No code changed; the run kept going. |
| 19:30 | **Real crash:** the runner died with `JavaScript heap out of memory` inside the equivalence proof of one long regex ([crash log](docs/run-history/official-run-crash-1930.err.log)). |
| 20:03:58 | Tirion moved the proof into a memory-capped child process (task 18). The run was started again on the same night and the Omega journal resumed it: finished cases logged `RESUMED ... at step=prosecute skipped=6` and were not redone. |
| 20:40 | Gemini's free daily quota ran out, so Tirion went back to `glyph-cluster`. |
| 21:15 | The Gatekeeper opened [pull request #2](https://github.com/nishantsingh0101/backtrack/pull/2) with the attack evidence. |
| 23:56:31 | `--until 23:55` reached; the run finished its last case and stopped (`NIGHT_END`). 55 headless Tirion fix attempts in total. |

Final results (the run stopped at 23:56:31 IST with `NIGHT_STOP reason=until` and `NIGHT_END`):

| Flagged regexes found | Confirmed slow under attack | Not really slow (left alone) | Fixes rejected or failed | Pull requests opened | Merged during the night |
|---|---|---|---|---|---|
| 35 | 29 | 6 | 26 | 1 | 0 |

No fix was merged during the night, because the Witness rejected every rewrite that was still slow, could not be
proven equivalent, or touched other files. That is the point of the Witness: a plausible fix is not merged. The
night shift worked for about 2 h 00 min before the crash and about 3 h 51 min after the restart, over a span of
6 h 25 min. No log was edited or trimmed.

Before this run, two earlier attempts found real bugs in our own pipeline (a permission mode that cancelled every
Tirion fix, missing dependencies, a regex read-back that cut fixes short, and a Windows cleanup that deleted shared
packages through a junction). We stopped them, fixed the bugs with Tirion and kept their logs in
[docs/run-history/](docs/run-history/).

### A proven fix, end to end
The demo regex (`examples/demo-signup/src/validate-email.mjs`, SonarQube `S5852`) was rewritten by Tirion (task 19,
commit [ad64ade](https://github.com/nishantsingh0101/backtrack/commit/ad64ade)) and checked with Backtrack's own
Witness functions:

```
before: /^([A-Z0-9_+-]+\.?)*[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i
after:  /^[A-Z0-9_+-]+(\.[A-Z0-9_+-]+)*@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i

equivalence: equivalent (minimized DFAs are structurally equal)
complexity:  linear
attack, 37 characters:     before = timeout (over 30 s)   after = 0.43 ms
attack, 50,000 characters:                                after = 0.60 ms
```

SonarQube closed the `S5852` issue after this commit.

### The pull-the-plug test
- **On purpose:** a real run on a real `dayjs` case, killed with `taskkill /PID <pid> /T /F` in the middle of
  Tirion's fix (five processes terminated), then the same command again. The log shows
  `RESUMED case=ec798deddb96 at step=fix skipped=1`: the finished attack step was not repeated, only the interrupted
  fix ran again. This is in the demo video.
- **By accident:** the 19:30 out-of-memory crash of the official run, resumed from the Omega journal at 20:03 (see
  above).
- **Automated:** tests kill a worker mid-case and assert that the side-effect count stays the same after recovery
  (`src/run/journal.test.ts`, `src/run/claim.test.ts`, `src/run/drill.test.ts`).

### Tamper-evident logs
Every line Backtrack writes to `runs/<night>/events.jsonl` carries `seq`, `prev` and `hash`: the SHA-256 of the
previous line's hash plus this line. Editing or deleting any line breaks the chain from that point on. Anyone can
check it:

```bash
npm run build
node dist/cli.js verify-log --all runs    # one line per night; exit code 1 if any chain is broken
```

Hash chaining was added on 25 Dec 2026, so the logs of 23 and 24 Dec report
`NOT CHAINED: N lines written before hash chaining`; nights from 25 Dec on are fully chained. Code:
[`src/run/log.ts`](src/run/log.ts), [`src/run/verify-log.ts`](src/run/verify-log.ts).

### Tests
304 automated tests (`node:test`) cover regex parsing, attack timing, equivalence and differential checks, the
journal and resume, claim waits, the fixer and its retry, the GitHub and SonarQube clients, the decision rules, and
the report and website rendering. Run them with:

```bash
npm test
```

No services or keys are needed: SonarQube, GitHub and Tirion are faked in the tests.

Measured coverage on `main` (26 Dec 2026, Node's built-in coverage, test files excluded): **90.98%** of lines,
77.50% of branches, 86.60% of functions. CI fails if line coverage drops below 80%.

---

## Quickstart

**Try it in two minutes, with no keys** (needs only Node.js 22.18+ and git):

```bash
git clone https://github.com/nishantsingh0101/backtrack.git
cd backtrack
npm ci
npm run demo
```

The demo makes a throwaway git repository with one dangerous regex, starts a night on it, kills the run in the
middle of the Witness step, starts it again and checks that the Omega journal resumed it instead of starting over.
It needs no network, no Tirion and no SonarQube, prints each phase with a timestamp and ends with `DEMO PASSED`
(exit code 0) or `DEMO FAILED: <reason>` (exit code 1). The report it wrote stays in the temp folder it prints.

**Run it for real: prerequisites**
- Node.js 22.18 or later, and git
- GitHub CLI, logged in (`gh auth login`) with push access to your target forks
- Tirion installed (`tirion --version`) with a working model profile
- A SonarQube Cloud project for each target repository, and a SonarQube Cloud token

**Install and check**
```bash
git clone https://github.com/nishantsingh0101/backtrack.git
cd backtrack
npm ci
cp .env.example .env                                     # then fill in the values below
cp backtrack.config.example.json backtrack.config.json   # then list your targets
npm run build
node dist/cli.js doctor        # checks Node, Tirion, gh auth and the SonarQube token
```

**Run**
```bash
npm run night -- --until 07:00                 # the unattended night: doctor checks, then the run under a supervisor
npm run status                                 # what the newest night is doing now; safe while it runs
node dist/cli.js run --until 07:00             # the night shift without the supervisor; safe to kill at any time
node dist/cli.js run --dry-run --max-cases 2   # try it: no push, no pull requests
node dist/cli.js drill                         # pull-the-plug test: kills a run mid-case and resumes it
node dist/cli.js report 2026-12-23             # rebuild the morning report for a night
node dist/cli.js site                          # build the website from runs/ into site/
node dist/cli.js verify-log --all runs         # check the hash chain of every night's events.jsonl
```

**Leave it running.** `npm run night` is what to start before going to bed. It runs `doctor` first and stops if
anything is missing. It fixes the night's name once, so a restart after midnight continues the same night folder,
and starts the run as a child process. If the run crashes or is killed before the stop time, the supervisor waits
15 seconds and starts it again (up to 20 times), and the Omega journal resumes it without redoing finished steps
(`SUPERVISOR_RESTART` in the log). It also keeps the computer from sleeping while it runs (Windows
`SetThreadExecutionState`, `caffeinate` on macOS, `systemd-inhibit` on Linux) and changes no system settings.

### Configuration

**Environment variables** (`.env`)

| Variable | Required | What it is for |
|---|---|---|
| `SONAR_TOKEN` | yes | Reads issues and quality gate status from SonarQube Cloud. |
| `TIRION_BIN` | yes | Path to the Tirion executable (default `tirion`). |
| `GITHUB_TOKEN` | no | Only if you do not use `gh auth login`. |
| `GIT_BIN`, `GH_BIN` | no | Absolute paths to git and gh if they are not found automatically. |
| `FREEAI_API_KEY`, `FREEAI_BASE_URL`, `OMEGA_MODEL` | no | An OpenAI-compatible endpoint for the agents' short explanations. Without it, Backtrack writes deterministic explanations. |

Tirion's model: without a `models` list, Tirion uses the model in its own settings (`roles.build`). With a `models`
list (below), Backtrack passes the model to every Tirion run itself and switches to the next one on a quota error or
after two timeouts in a row (`MODEL_SWITCH` in the log). A case whose fix failed only because of a quota error is
tried once more on the next model (`QUOTA_RETRY`). Each case records the models it used.

**Targets** (`backtrack.config.json`)

| Field | Meaning |
|---|---|
| `targets[].repo` | GitHub repository (`owner/name`), usually your fork. |
| `targets[].branch` | Branch to fix and merge into. |
| `targets[].sonarProjectKey` | The SonarQube Cloud project key for that repository. |
| `targets[].localPath` | Where Backtrack keeps its clone of the target. |
| `targets[].testCmd` | The command the Witness runs to check the target's own tests. |
| `attackTimeoutMs` | Hard timeout for one attack (default 2000). |
| `slowMs` | A regex slower than this on the attack is confirmed as dangerous (default 100). |
| `fixedMs` | A fix must answer the attack faster than this (default 10). |
| `fuzzCount` | Random inputs for the differential check (default 20000). |
| `refixRounds` | How many times a rewrite the Witness rejected goes back to Tirion with the reason (0 to 5, default 2). |
| `models` | Optional ordered list of `{ "profile", "model" }` for Tirion (Tirion provider profile and model name). The example config lists four free models. |
| `maxUsdPerNight`, `maxUsdPerCase` | Optional spending caps, from the cost Tirion reports for each run. Over the case cap the case is parked for a human (`CASE_BUDGET`); over the night cap no new case starts and the night ends normally (`NIGHT_STOP reason=budget`). The morning report shows spent against the cap. |

---

## Deployment

- **The night shift** runs on any machine with the prerequisites above. Ours ran on a Windows laptop; there is no
  cloud deployment of the runner.
- **The website and morning report** are static files built from `runs/` with `node dist/cli.js site` and published
  to GitHub Pages from the `gh-pages` branch: https://nishantsingh0101.github.io/backtrack/
  - every night page starts with a bar of evidence links (demo video, SonarQube gate, official run log, pull requests,
    source), count tiles, and a case table you can filter by decision or text;
  - every case page shows the six agents as a strip with each step's status from the Omega journal;
  - **Tirion and Omega** (`tirion-omega.html`) lists every Tirion session (model, outcome, time, tool calls, session
    id) and every Omega journal event (resumes, claim waits, refix rounds, model switches) across all nights;
  - each night has a **full log** page with a filter and the hash-chain status;
  - the archive labels the 23 Dec night as the official run and every later night as a later run.

---

## Project structure

```
src/
  cli.ts              commands: run, drill, report, site, doctor
  doctor.ts           environment checks
  agents/             the six agents, their handoffs, Prosecutor and Witness
  regex/              literal parsing, attack timing, growth curve, equivalence and differential checks (isolated)
  fixer/              the Fixer desk: Tirion as a supervised Omega subagent, retries, evidence
  gate/               the merge decision rules
  run/                the night runner, Omega journal and resume, claim waits, logs, network retries
  sonar/              SonarQube Cloud client
  git/                git and GitHub client (worktrees, pull requests, labels)
  report/             morning report, website and Freeze Dial
  util/               absolute paths for child processes
examples/demo-signup/ the vulnerable signup server used in the demo (now fixed on main)
runs/<night>/         night.log, events.jsonl, Omega journal, evidence per case, report.json, morning report
docs/                 design, contracts, facts, Tirion prompts and session logs, run history, screenshots
```

---

## Decisions and trade-offs

| Decision | Instead of | Cost | Why we accept it |
|---|---|---|---|
| Merge only with a **proof** that the new regex matches exactly the same strings (minimized DFAs), plus 20,000 random inputs and the repository's tests | Trusting the tests alone | Rewrites that use lookarounds or backreferences cannot be proven and wait for a human, so far nothing has merged on its own | A fix that silently changes behaviour is worse than a slow regex. On 24 Dec all three rewrites that passed `marked`'s tests turned out to change or not fix behaviour ([table](#second-run-24-dec-2026)). |
| Time every attack in a **child process with a hard timeout** | Timing in the runner's own process | Slower runs | An attack can never freeze Backtrack itself. |
| Give Tirion a **fresh git worktree** per case | Editing the main checkout | Disk space and setup time per case | A bad edit or a crash cannot leak into the next case. |
| Keep the **Omega journal on disk** and resume from it | Starting the night again | A little I/O per step | A crash, a power cut or a restart costs only the step in progress ([official run](#the-official-run-23-dec-2026), [24 Dec](#second-run-24-dec-2026)). |
| Use **free models with fallback** | One paid model | More timeouts, which caused most failed fixes on 25 Dec | Anyone can run a night without paying; the spending caps keep paid models bounded when used. |
| **Respect the target's hooks** and never use `--no-verify` | Forcing the commit | Cases whose hooks cannot run on this machine wait for a human | Backtrack must never bypass a team's own checks. |

## Limitations and next steps

- **No fix has been merged on its own yet.** Across three real nights the Witness rejected every rewrite that reached
  it, with evidence. The checks are working as designed; the bottleneck is fixes that are both fast and provable.
- **The equivalence proof does not model lookarounds, backreferences or `$` inside a group.** Rewrites that use
  them are parked for a human. Next step: a bounded exhaustive check for these regexes, so more rewrites can be proven.
- **JavaScript and TypeScript only.** The Scout finds regex literals with the TypeScript compiler API.
- **One machine, mostly tested on Windows.** The runner is not deployed to the cloud, and a target whose pre-commit
  hook assumes a POSIX shell (dayjs) cannot commit there. Next step: a Linux runner in a container.
- **Free models time out often** on the 15-minute limit per case. Next step: a stronger model first in the fallback
  list for teams that can pay, inside the spending caps.

## AI tools used
- **Tirion** (Sonar) is the main build tool. It wrote Backtrack's source code from the task prompts in
  [docs/tirion-prompts/](docs/tirion-prompts/); every session's result is in [docs/tirion-build/logs/](docs/tirion-build/logs/).
  Models used inside Tirion: `cheaperinference/glyph-cluster` (FreeAI), Google `gemini-2.5-flash`, and from 25 Dec
  `poolside/laguna-xs-2.1` and `qwen/qwen4-35b-a3b` on NVIDIA's free API.
- **Claude Code** (Anthropic) helped with research, planning and reviews. It did not write Backtrack's source code.

## License
[MIT](LICENSE)
