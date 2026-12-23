# Backtrack: demo video script (target 2:50, hard limit 3:00)

Format: the same system as the moni and Pondr videos. Cards and framed live clips on one paper background
(`#f4f3ef` with a warm glow top right and a teal glow bottom left), Archivo for display, Geist and Geist Mono for text.
Live clips sit in a rounded frame with a soft shadow and a small caption chip, never full bleed.
Narration is the user's own voice (see the teleprompter at the end). Music under the narration, ducked.
Burned-in captions come from the SRT that the assembly script writes.

Hard rules for the edit:
- Real output only. Speed-ups are fine and are labelled "8x". Nothing staged, no mock terminals.
- Every number on a card is in docs/FACTS.md or in a real run file. The source sits in small text on the card.
- In the first 10 seconds, say what was built and for whom.
- No em dashes anywhere, including captions.

## Scene list

| # | Time | Type | On screen | Narration |
|---|---|---|---|---|
| 1 | 0:00-0:09 | card | Kicker `BACKTRACK`. Big line: "A security night shift for your regexes." Sub: "For teams whose SonarQube shows CRITICAL regex warnings nobody has time to fix." | "This is Backtrack, a security night shift for teams whose SonarQube is full of critical regex warnings nobody has time to fix." |
| 2 | 0:09-0:24 | clip, framed | The demo signup server (`git worktree add ../demo-before demo-vulnerable`). Three requests with a live stopwatch. Chips: "21 chars: 0.006 s", "33 chars: 6 s", "37 chars: frozen". Then `/health` hangs too. | "Watch this signup form. Twenty-one characters: instant. Thirty-three: six seconds. Thirty-seven, and the whole server is frozen. Even the health check can't answer." |
| 3 | 0:24-0:30 | card, punchline | "One email address. One regex. The whole server." Source line: "zod, CVE-2023-4316". | "That regex shipped in zod, one of the most used libraries in TypeScript." |
| 4 | 0:30-0:46 | three stat cards, 5 s each | `2019` "Cloudflare, worldwide, about 27 minutes." / `2016` "Stack Overflow, 34 minutes offline." / `163` "ReDoS advisories published in 2026 so far." Sources in small text. | "It's called ReDoS. It took Cloudflare down worldwide in 2019 and Stack Overflow in 2016. A hundred and sixty-three of these were published this year alone." |
| 5 | 0:46-0:54 | clip, framed | SonarQube Cloud issue list on the marked fork, filtered to S5852. Chip: "SonarQube: CRITICAL". | "SonarQube already finds them and rates them critical. The hard part is fixing them without breaking anything." |
| 6 | 0:54-1:10 | card, "Under the hood" | Six rows with coloured left borders: Scout (reads SonarQube), Prosecutor (attacks in a child process), Fixer desk (Tirion rewrites), Witness (proves the fix), Gatekeeper (SonarQube gate), Reporter (the morning report). Under them: "Omega: handoffs and a durable journal per case." | "Backtrack is six agents on Omega. The Scout reads SonarQube. The Prosecutor attacks each regex to prove it is really slow. Tirion writes the fix. The Witness proves the new regex matches exactly the same strings and runs the tests. The Gatekeeper waits for SonarQube's quality gate. The Reporter writes the morning report." |
| 7 | 1:10-1:24 | clip, framed, 8x | Tirion in the terminal building a task from `docs/tirion-prompts/`, then the `docs/tirion-build/logs` folder and `git log`. Chip: "Built with Tirion, 8x". | "Tirion built Backtrack too. Every task is a prompt in the repo, and every session's log is committed next to it." |
| 8 | 1:24-1:52 | clip, framed, sped up | The real night run: `night.log` scrolling, one case end to end: the growth curve, Tirion's one-line diff, Witness "equivalent", the PR with the SonarQube gate Passed, merged. Chips follow each step. | "Here is last night's real run. The attack takes this regex from milliseconds to seconds. Tirion rewrites it. The Witness proves it matches exactly the same strings, now in linear time. SonarQube's gate passes, and only then does it merge." |
| 9 | 1:52-2:02 | clip, framed | A parked case: the Witness shows the example strings where the fix differs, and the PR stays open with "needs a human". Chip: "Not proven, so not merged". | "When a fix changes behaviour, Backtrack doesn't merge it. It shows the exact strings that differ and leaves it for a human." |
| 10 | 2:02-2:24 | clip, framed | Pull the plug: `backtrack drill` in its own folder, a real `taskkill /T /F` mid-case, restart, the `RESUMED ... skipped=N` line, and the PR list with no duplicate. | "Now I pull the plug in the middle of a case. On restart, Omega's journal resumes from the last finished step. Nothing runs twice, and no pull request is opened twice." |
| 11 | 2:24-2:38 | clip, framed | The website: the Shift panel, the Freeze Dial sweeping from seconds to milliseconds, the morning card with what needs you. Then back to the demo server on main: 37 characters answered instantly. | "In the morning you get a report: what was fixed, the proof, and what still needs you. Same attack as the start, now answered instantly." |
| 12 | 2:38-2:46 | card, two boxes | "Real today": JS and TS regexes, S5852 and S8786, proofs for regexes without backreferences, GitHub plus SonarQube Cloud. "Not yet": Python and Java, backreferences, regexes built from strings at runtime. | "It's honest about its limits, and it already runs on real repos." |
| 13 | 2:46-2:52 | end card | Logo, "Built with Tirion. Runs on Omega. Gated by SonarQube." and github.com/nishantsingh0101/backtrack | "Backtrack. One input should never freeze your server." |

## Clips to record (all real, 1080p, terminal font 18 pt or larger)

1. **Cold open:** the demo server from the `demo-vulnerable` tag. Re-time it on the recording machine first, and put the real numbers in the chips.
2. **SonarQube:** the issue list on the marked fork, filtered to S5852, and the rule page showing CRITICAL.
3. **Tirion building:** a short real Tirion session, for example the site fix task, sped up 8x. Then the logs folder.
4. **The night:** `runs/2026-12-23/night.log` plus `report.json`, one merged PR on GitHub with the SonarQube check passed.
5. **Parked case:** a real needs-human case from the night, if the run produced one. If it didn't, cut scene 9 rather than fake it.
6. **Pull the plug:** `backtrack drill` in `D:\backtrack-dryruns\drill`. Never in `D:\backtrack\runs`.
7. **Website:** the site built from the real night, scrolled at 1440 px.
8. **After:** the demo server on main, with the same 37-character request answered instantly.

## Recording checklist
- [ ] Re-check the 2026 advisory count on the day (docs/FACTS.md) and keep the words "so far".
- [ ] Show the real 6-hour log timestamps.
- [ ] Total length 3:00 or less. Upload to YouTube, check that it plays signed out, and paste the link in README and the submission.

## Teleprompter (read at a calm pace, about 150 words per minute)

> This is Backtrack, a security night shift for teams whose SonarQube is full of critical regex warnings nobody has time to fix.
>
> Watch this signup form. Twenty-one characters: instant. Thirty-three: six seconds. Thirty-seven, and the whole server is frozen. Even the health check can't answer.
>
> That regex shipped in zod, one of the most used libraries in TypeScript.
>
> It's called ReDoS. It took Cloudflare down worldwide in 2019 and Stack Overflow in 2016. A hundred and sixty-three of these were published this year alone.
>
> SonarQube already finds them and rates them critical. The hard part is fixing them without breaking anything.
>
> Backtrack is six agents on Omega. The Scout reads SonarQube. The Prosecutor attacks each regex to prove it is really slow. Tirion writes the fix. The Witness proves the new regex matches exactly the same strings and runs the tests. The Gatekeeper waits for SonarQube's quality gate. The Reporter writes the morning report.
>
> Tirion built Backtrack too. Every task is a prompt in the repo, and every session's log is committed next to it.
>
> Here is last night's real run. The attack takes this regex from milliseconds to seconds. Tirion rewrites it. The Witness proves it matches exactly the same strings, now in linear time. SonarQube's gate passes, and only then does it merge.
>
> When a fix changes behaviour, Backtrack doesn't merge it. It shows the exact strings that differ and leaves it for a human.
>
> Now I pull the plug in the middle of a case. On restart, Omega's journal resumes from the last finished step. Nothing runs twice, and no pull request is opened twice.
>
> In the morning you get a report: what was fixed, the proof, and what still needs you. Same attack as the start, now answered instantly.
>
> It's honest about its limits, and it already runs on real repos.
>
> Backtrack. One input should never freeze your server.
