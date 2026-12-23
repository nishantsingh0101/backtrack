# Regex Autopsy: 2026-12-23

Night shift in progress: 9 dangerous regexes confirmed so far, 0 merged with proof, 2 need you.

- Status: IN PROGRESS
- Started: 2026-12-23 11:59:51.155 UTC
- Shift length: 0 hours
- Counts: found 9, confirmed 9, merged 0, need you 2, not reproduced 0, failed 7

## Needs you

### src/report/report.test.ts:222 (2b045b49022c)

- Repo: nishantsingh0101/backtrack
- Decision: needs-human
- Why: n/a
- Before: `id="crash-resume">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>`
- After: `id="what-went-wrong">[^]*?<\/div>\s*<ul class="log-list">([^]*?)<\/ul>`
- Equivalence: unprovable (not analyzed)
- Evidence: runs\2026-12-23\cases\2b045b49022c

### src/fixer/tirion.ts:230 (1d22cd784aeb)

- Repo: nishantsingh0101/backtrack
- Decision: needs-human
- Why: n/a
- Before: `(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- After: `(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- Equivalence: unprovable (not analyzed)
- Evidence: runs\2026-12-23\cases\1d22cd784aeb


## Failed

### src/report/freeze-meter.ts:52 (a6f781f734b9)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-23\cases\a6f781f734b9

### src/report/growth-curve.ts:34 (da24b398d13b)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; equivalence verdict is unprovable; tests failed; SonarQube quality gate missing
- Before: `0+$`
- After: `(?=(0+))\1$`
- Evidence: runs\2026-12-23\cases\da24b398d13b

### examples/demo-signup/src/validate-email.mjs:3 (3fe91c408996)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `^([A-Z0-9_+-]+\.?)*[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$`
- After: `^([A-Z0-9_+-]+\.?)*[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$`
- Evidence: runs\2026-12-23\cases\3fe91c408996

### src/report/render.ts:81 (b3a7b95ccdb6)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; equivalence verdict is unprovable; SonarQube quality gate missing
- Before: `0+$`
- After: `(?=(0+$))\1`
- Evidence: runs\2026-12-23\cases\b3a7b95ccdb6

### src/report/report.test.ts:53 (9c762ab0eee0)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (Tirion made no detectable file changes)
- Before: `<svg[^>]*class="freeze-meter"`
- After: `<svg[^>]*class="freeze-meter"`
- Evidence: runs\2026-12-23\cases\9c762ab0eee0

### src/report/report.test.ts:71 (eb72f942f31b)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (t tirion: incomplete after 2m 43s, 31 tool calls, 5 failed, 3 files, gemini-2.5-flash, 614,597 input and 2,253 output tokens, $0.06, session sess_040e75d997303824 warning: stopped early because the mo)
- Before: `<svg[^>]*class="growth-curve"`
- After: `<svg[^>]*class="growth-curve"`
- Evidence: runs\2026-12-23\cases\eb72f942f31b

### src/report/report.test.ts:221 (805369881faa)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (n tirion: incomplete after 5m 16s, 33 tool calls, 8 failed, 3 files, gemini-2.5-flash, 818,830 input and 1,757 output tokens, $0.07, session sess_3a9dc740a5bdef55 warning: stopped early because the mo)
- Before: `id="what-went-wrong">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>`
- After: `id="what-went-wrong">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>`
- Evidence: runs\2026-12-23\cases\805369881faa


## Merged with proof

No merges this night.

## What went wrong

- 2026-12-23 12:31:06.498 UTC [failure] (case a6f781f734b9) Tirion did not produce a fix (timeout)
- 2026-12-23 13:05:06.851 UTC [failure] (case 3fe91c408996) Tirion did not produce a fix (timeout)
- 2026-12-23 13:44:26.352 UTC [failure] (case 9c762ab0eee0) Tirion did not produce a fix (Tirion made no detectable file changes)
- 2026-12-23 13:49:03.114 UTC [failure] (case eb72f942f31b) Tirion did not produce a fix (t tirion: incomplete after 2m 43s, 31 tool calls, 5 failed, 3 files, gemini-2.5-flash, 614,597 input and 2,253 output tokens, $0.06, session sess_040e75d997303824 warning: stopped early because the mo)
- 2026-12-23 13:57:48.931 UTC [failure] (case 805369881faa) Tirion did not produce a fix (n tirion: incomplete after 5m 16s, 33 tool calls, 8 failed, 3 files, gemini-2.5-flash, 818,830 input and 1,757 output tokens, $0.07, session sess_3a9dc740a5bdef55 warning: stopped early because the mo)

## Crash and resume

No crashes, no resumes.

## Numbers

- Shift length: 0 hours
- Cases found: 9
- Confirmed: 9
- Merged: 0
- Need you: 2
- Not reproduced: 0
- Failed: 7
- Cost: n/a
