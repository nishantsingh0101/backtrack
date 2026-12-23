# Backtrack

**A security night shift that stops one input from freezing your server.**

Built with **Tirion**, runs on **Omega**, gated by **SonarQube Cloud**. WeMakeDevs Night Shift hackathon, 17 to 23 Dec 2026.

| | |
|---|---|
| Demo video | _link added at submission_ |
| SonarQube Cloud | https://sonarcloud.io/project/overview?id=nishantsingh0101_backtrack |
| Official run log | _link to `runs/<night>/night.log` added after the run_ |
| Morning report | _link added after the run_ |

## The problem
Some regular expressions answer instantly for normal input and take seconds or minutes for one crafted input. One
request can freeze a whole server (ReDoS, CWE-1333).

- On 2 July 2019 one regex took **Cloudflare** down worldwide.
- On 20 July 2016 one regex took **Stack Overflow** offline for 34 minutes.
- **163** ReDoS advisories have been published **so far in 2026** in the GitHub Advisory Database, in packages almost
  everyone uses: axios, joi, nodemailer, minimatch.
- SonarQube already flags these regexes (`S5852` is rated **CRITICAL**, `S8786` covers non-linear cases), but fixing
  them by hand is slow and risky, so the warnings pile up.

Sources and exact figures: [docs/FACTS.md](docs/FACTS.md). The demo app in [examples/demo-signup](examples/demo-signup)
uses the email regex from zod before its fix for CVE-2023-4316: a 33-character email takes about 6 seconds to check.

## What the agents do, and how they hand off
Six Omega agents, each with one job:

1. **Scout** reads the regex issues SonarQube Cloud reports (`S5852`, `S8786`) on each target repository and turns each
   one into a case.
2. **Prosecutor** proves the danger: it builds an attack string with `recheck` and times it in a child process with a
   hard timeout, at growing lengths, so every claim has a measured growth curve. It also notes whether the regex is
   reachable from user input.
3. **Fixer desk** hands the rewrite to **Tirion** as a supervised Omega worker
   (`tirion --prompt @task.md --format result-json`) in a separate git worktree. Tirion may change only the flagged
   regex.
4. **Witness** checks the rewrite in code, not by opinion: the same attack must now be fast, the new regex must be
   linear-time, and `refa` must prove it matches **exactly the same strings**. If it does not, the Witness lists the
   exact example strings that now behave differently. The repository's own tests must pass.
5. **Gatekeeper** opens a pull request and waits for SonarQube Cloud's quality gate on it. It merges **only** when the
   attack is fixed, equivalence is proven, tests pass and the gate passes. Everything else waits for a human, with the
   evidence in the pull request.
6. **Reporter** writes the morning report from the run's journal.

**Every code change goes through Tirion, and nothing merges until SonarQube passes it.**

### Pull the plug
Every case is an Omega durable task with a journal under `runs/<night>/journal/`. Each step (prosecute, fix, witness,
pr, gate, decide, merge) carries an idempotency key `<caseId>:<step>`. Kill the process at any moment and start it
again: finished steps are replayed from the journal, never run twice, and no pull request is opened twice. The log shows
a line such as `RESUMED case=3f9a1c2b7d10 at step=witness skipped=4`.

Design: [docs/SPEC.md](docs/SPEC.md) · module contracts: [docs/CONTRACTS.md](docs/CONTRACTS.md) ·
UI design: [docs/DESIGN.md](docs/DESIGN.md).

## How to run
Requirements: Node.js 22.18 or later, git, the GitHub CLI (`gh auth login`), Tirion installed, a SonarQube Cloud token.

```bash
npm install
cp .env.example .env          # set SONAR_TOKEN, TIRION_BIN, model settings
cp backtrack.config.example.json backtrack.config.json   # list your target forks and SonarQube project keys
npm run build
node dist/cli.js doctor        # checks Node, Tirion, gh auth and the SonarQube token
node dist/cli.js run --until 07:00            # the night shift (safe to kill at any time)
node dist/cli.js run --dry-run --max-cases 2  # no push, no pull requests
node dist/cli.js drill         # the pull-the-plug test: kills a run mid-case and resumes it
node dist/cli.js site          # writes the morning report site to site/
```

## Run logs and morning reports
[runs/](runs/): one folder per night with `night.log`, `events.jsonl`, the Omega journal, evidence per case,
`report.json` and the morning report.

## AI tools used
- **Tirion** (Sonar) is the main build tool. It wrote Backtrack's code from the task prompts in
  [docs/tirion-prompts/](docs/tirion-prompts/). Every Tirion session's result and log is in
  [docs/tirion-build/logs/](docs/tirion-build/logs/). Models used inside Tirion: `cheaperinference/glyph-cluster`
  (FreeAI) for most tasks and Google `gemini-2.5-flash` for short ones.
- **Claude Code** (Anthropic) was used for research, the specification and contracts, writing the Tirion task prompts,
  reviewing and testing Tirion's output, documentation (this README) and the demo video script. It did not write
  Backtrack's source code. It also wrote a small local HTTP relay (not part of this repository) that retries our free
  model provider's intermittent errors for Tirion.
- **Runtime models** used by the agents' explanations: _filled in after the run_.

## License
MIT
