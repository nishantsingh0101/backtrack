# Backtrack

**A security night shift that stops one input from freezing your server.**

> Status: in progress — being built with **Tirion** and run on **Omega** for the WeMakeDevs **Night Shift**
> hackathon (17–23 Dec 2026). Sections marked _TBD_ are filled in as the build lands.

## The problem
Some regular expressions answer instantly for normal input but take seconds or minutes for one crafted input
(ReDoS, CWE-1333). One request can freeze a whole server.
- On 2 July 2019 one regex took **Cloudflare** down worldwide.
- On 20 July 2016 one regex took **Stack Overflow** offline for 34 minutes.
- **163** ReDoS advisories have been published **so far in 2026** in the GitHub Advisory Database, in packages
  almost everyone uses: axios, joi, nodemailer, minimatch.
- SonarQube already flags these (`S5852`, rated **CRITICAL**) — but fixing them by hand is slow, so the warnings pile up.

Sources and exact figures: [docs/FACTS.md](docs/FACTS.md).

## What Backtrack does overnight
Six Omega agents work every regex SonarQube flags:
**Scout** (reads SonarQube S5852/S8786) → **Prosecutor** (proves the danger with a real attack in a sandbox) →
**Fixer desk** (hands the rewrite to **Tirion**) → **Witness** (proves the fix is linear-time and matches exactly the
same strings — or shows exactly which strings changed) → **Gatekeeper** (merges only when proven *and* the SonarQube
quality gate passes) → **Reporter** (the morning "Regex Autopsy").
Every step is journalled by Omega, so pulling the plug mid-job resumes from the last saved step without redoing work
or opening a pull request twice. Design: [docs/SPEC.md](docs/SPEC.md).

## How to run
_TBD — lands with the build (`backtrack doctor`, `backtrack run --until 07:00`, `backtrack drill`)._

## Run logs and morning reports
[runs/](runs/) — _TBD: link to the official 6-hour run._

## AI tools used
- **Tirion** (Sonar) — the main build tool: writes all of Backtrack's code from the task prompts in
  [docs/tirion-prompts/](docs/tirion-prompts/); session records in [docs/tirion-build/](docs/tirion-build/).
- **Claude Code** (Anthropic) — used for research, the specification, writing the Tirion task prompts, reviewing
  Tirion's changes, documentation (this README) and the demo video script. It does not write Backtrack's code.
- _Runtime models used by the agents: TBD._

## License
MIT
