# Submission checklist (fill in on the WeMakeDevs project page before Wed 23 Dec, 11:59 PM IST)

## Part 1: Project details
| Form field | Where it comes from | Value |
|---|---|---|
| Project title |, | **Backtrack, a security night shift that stops one input from freezing your server** |
| Demo video (YouTube/Loom, <= 3 min) | docs/video/DEMO_SCRIPT.md | _paste link_ |
| GitHub repository (public, started during hackathon) | this repo (public since 22 Dec) | https://github.com/nishantsingh0101/backtrack |
| SonarQube Cloud project (gate passing on main) | SonarQube Cloud → project overview | https://sonarcloud.io/project/overview?id=nishantsingh0101_backtrack |
| Run log (runs/ folder, >= 6 h, timestamps) | `runs/<night>/night.log` | _paste link to the file on GitHub_ |
| What chore do your agents take care of, and how do they work? | draft below | |
| How far did you take Tirion, Omega and SonarQube? | draft below | |

### Draft: What chore do your agents take care of, and how do they work?
_Fill after the official run. Cover: the chore (ReDoS regexes SonarQube flags as S5852/S8786), the six agents and their
handoffs (Scout → Prosecutor → Fixer desk/Tirion → Witness → Gatekeeper → Reporter), how Tirion writes every fix
headless, how SonarQube detects and gates, and how the durable journal resumes after a crash (quote a real
`RESUMED` line from the log)._

### Draft: How far did you take Tirion, Omega and SonarQube?
_Fill after the run with real numbers: PRs opened/merged, SonarQube issues closed, gate results, Omega features used
(agents + handoffs, durable task journal + idempotency keys, recovery, schedule, memory, supervised Tirion workers),
and the "Best" tier rule (every change through Tirion, nothing merges until SonarQube passes)._

## Part 2: Best Morning Report (optional, AirPods for every member)
Link: `runs/<night>/morning-report.html` (or a GitHub Pages/raw link). Must admit what went wrong.

## Part 3: Feedback (required) → copy from docs/submission/FEEDBACK_NOTES.md

## Part 4: Keychron giveaway (optional)
Post on **both X and LinkedIn**, say it is for the Night Shift hackathon, tag **@SonarSource**, **@FutureAGI_**,
**@WeMakeDevs**. Posts must be live before the deadline. Paste both links.

## Before pressing submit
- [ ] Repo public, has LICENSE, README explains agents + how to run + **lists AI tools besides Tirion**
- [ ] No secrets committed (`.env` ignored)
- [ ] SonarQube quality gate **Passed** on main (default gate, not weakened)
- [ ] Run log >= 6 h continuous, during the hackathon, timestamps visible
- [ ] Video <= 3:00 shows Tirion building, agents working, pull-the-plug test; plays signed out
- [ ] Every team member registered on the hackathon page
- [ ] Omega starred (HomeView draw)
