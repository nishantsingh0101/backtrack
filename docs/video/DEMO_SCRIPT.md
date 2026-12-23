# Backtrack: demo video (2:55, hard limit 3:00)

Rules the video MUST satisfy: show Tirion building the project, the agents running, the pull-the-plug test,
both tools (Tirion + Omega) and SonarQube. Upload to YouTube (public or unlisted), check it plays signed out.
Record at 1080p, terminal font >= 18 pt, dark theme, no music over narration. Burn in captions.

## 0:00-0:15  COLD OPEN: the frozen server (no logo, no intro)
SETUP: `git worktree add ../demo-before demo-vulnerable` (the tagged commit before Backtrack fixed the regex), run the server from there.
SCREEN: three terminal panes, dark theme, large font. Left: `node examples/demo-signup/server.mjs` running.
Middle: the request. Right: a live stopwatch (or `time`).
ACTION (real, measured on 22 Dec):
1. `POST /signup {"email":"AAAAAAAAAAAAAAAAAAAAA"}` (21 characters) -> answers in 0.01 s. Viewers see it is fine.
2. Same request with 33 "A"s -> **about 6 seconds**.
3. Same request with 37 "A"s -> the stopwatch keeps running (over a minute). In the right pane `curl /health` -> **it hangs too**.
   Timings measured on the demo server on 22 Dec: 21 A 0.006 s, 31 A 1.6 s, 33 A 6.1 s, 33 A + "!" 13 s (about 2-4x per 2 extra characters).
   **Re-time on the recording machine before recording** and use the real numbers on screen.
ON-SCREEN TEXT (big, one line at a time): "21 characters: 0.006 s" / "33 characters: 6 s" / "37 characters: the whole server is frozen."
NARRATION: "This is a signup form. Twenty-one characters: instant. Thirty-three: six seconds. Thirty-seven, and the
whole server is frozen. Even the health check can't answer. This exact regex shipped in zod, one of the most used
validation libraries in TypeScript. It's CVE-2023-4316."

## 0:15–0:40  WHY JUDGES SHOULD CARE (the stakes)
SCREEN: three fast cards, each 6–7 s, with the source URL in small text at the bottom.
1. "2 July 2019, one regular expression took down **Cloudflare worldwide**."
2. "20 July 2016, one regex took **Stack Overflow** offline for 34 minutes."
3. "**163** of these vulnerabilities reported **so far in 2026**, in axios, joi, nodemailer, minimatch."
   (source: GitHub Advisory Database) → then show SonarQube's rule page: "S5852, **CRITICAL**".
NARRATION: "It's called ReDoS. It took down Cloudflare worldwide in 2019 and Stack Overflow in 2016. 163 of these
were reported this year alone, in packages almost everyone uses. SonarQube already flags them, and rates the rule
critical. But fixing them by hand is slow and scary, so the warnings pile up. Backtrack takes that night shift."

## 0:40–1:00  BUILT WITH TIRION
SCREEN: Tirion terminal replay (sped up 8x) building the Witness from docs/tirion-prompts/02; then the
docs/tirion-build/ folder with every prompt and session; `git log` showing "built with Tirion".
NARRATION: "Every line of Backtrack was written by Tirion, Sonar's coding agent, from the prompts in this repo."

## 1:00–1:45  THE NIGHT SHIFT (Omega agents at work)
SCREEN: `backtrack run` live log + an architecture strip: Scout → Prosecutor → Tirion → Witness → Gatekeeper → Reporter.
Show, in order (cut between them, ~8 s each):
- Scout pulls S5852/S8786 issues from SonarQube Cloud on a real fork (marked / dayjs).
- Prosecutor: growth curve "1k chars 3 ms · 5k 90 ms · 20k 1.4 s · 50k timeout".
- Omega hands the regex to Tirion (headless) → diff of the one-line rewrite.
- Witness: "attack now 0.2 ms ✓ · equivalence: PROVEN, matches exactly the same strings ✓ · tests ✓".
- A second case: "DIFFERENT, the fix now rejects `a@b..c`" → parked for a human (honesty moment).
- Gatekeeper: SonarQube PR gate **Passed** → merged. A SonarQube issue flips to Closed.
NARRATION: "Six Omega agents, each with one job. Omega hands every change to Tirion, and nothing merges until it's
proven safe and SonarQube's quality gate passes. When the fix changes behaviour, Backtrack shows the exact strings
and leaves it for a human."

## 1:45–2:15  PULL THE PLUG
SCREEN: `backtrack drill` or manual: mid-Witness, `taskkill /F` (show it). Restart. Log line:
`RESUMED case=3f9a… at step=witness skipped=4` and the PR list: still one PR, no duplicate.
NARRATION: "Now I kill it mid-job. Restart, Omega resumes from the last saved step. Nothing finished runs
twice, and no pull request is opened twice."

## 2:15–2:40  THE MORNING + THE PROOF IT WORKS
SCREEN: the Regex Autopsy report (scroll), then the 6-hour log header (start/end timestamps), then the backtest:
"Replayed N real advisories: detected X, fixed in linear time Y, proven equivalent Z."
Back to the cold-open server: the same 34-character request → **instant 400 response, 0.2 ms**; /health OK.
NARRATION: "In the morning: what was fixed, the proof, and exactly what needs you. Same request as the start , 
answered in a fraction of a millisecond."

## 2:40–2:55  CLOSE
ON-SCREEN: "Backtrack, a security night shift that stops one input from freezing your server."
"Built with Tirion · Runs on Omega · Gated by SonarQube" + repo URL.
NARRATION: "Backtrack. Your regexes get a night shift, so one input never takes your server down."

## Recording checklist
- [ ] Re-check the 2026 advisory count the day you record (docs/FACTS.md) and keep "so far in 2026".
- [ ] Use REAL output only, the rules disqualify staged demos. Speed-ups are fine; fake output is not.
- [ ] Show the actual 6-hour log timestamps, not a claim.
- [ ] Keep total <= 3:00; export, upload, test signed-out playback, paste link in README and submission.
