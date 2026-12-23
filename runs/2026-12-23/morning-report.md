# Regex Autopsy: 2026-12-23

Night shift stopped: 0 merged with proof before the error, 3 still need you.

- Status: ERROR
- Started: 2026-12-23 11:59:51.155 UTC
- Ended: 2026-12-23 18:26:31.128 UTC
- Shift length: 6.4 hours
- Counts: found 35, confirmed 29, merged 0, need you 3, not reproduced 6, failed 26

## Error

- Agent: runner
- Message: gh pr edit label failed: 'needs-human' not found
- Resume: `backtrack run --until 07:00`

## Needs you

### src/report/growth-curve.ts:34 (da24b398d13b)

- Repo: nishantsingh0101/backtrack
- Decision: needs-human
- Why: n/a
- Before: `0+$`
- After: `(?=(0+))\1$`
- Equivalence: unprovable (backreferences are not supported for equivalence (refa can mis-model them))
- Evidence: runs\2026-12-23\cases\da24b398d13b

### src/report/report.test.ts:222 (2b045b49022c)

- Repo: nishantsingh0101/backtrack
- Decision: needs-human
- Why: n/a
- Before: `id="crash-resume">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>`
- After: `id="what-went-wrong">[^]*?<\/div>\s*<ul class="log-list">([^]*?)<\/ul>`
- Equivalence: unprovable (not analyzed)
- Evidence: runs\2026-12-23\cases\2b045b49022c

### src/report/report.test.ts:344 (5f7771e0d8c2)

- Repo: nishantsingh0101/backtrack
- Decision: needs-human
- Why: equivalence verdict is unprovable; SonarQube quality gate missing
- Before: `\.t-fact\s*\{[^}]*grid-row:\s*2;[^}]*grid-column:\s*3;[^}]*text-align:\s*left;[^}]*white-space:\s*normal`
- After: `\.t-fact\s*\{(?:(?!grid-row:\s*2;)[^}])*grid-row:\s*2;(?:(?!grid-column:\s*3;)[^}])*grid-column:\s*3;(?:(?!text-align:\s*left;)[^}])*text-align:\s*left;(?:(?!white-space:\s*normal)[^}])*white-space:\s*normal`
- Equivalence: unprovable (regex uses features not safely modelable for equivalence (lookaround, multiline anchors, or inner anchors))
- Evidence: runs\2026-12-23\cases\5f7771e0d8c2


## Failed

### src/report/freeze-meter.ts:52 (a6f781f734b9)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-23\cases\a6f781f734b9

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

### src/fixer/tirion.ts:230 (1d22cd784aeb)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (Tirion touched disallowed files: src/fixer/tirion.ts, src/run/night.test.ts)
- Before: `(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- After: `(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- Evidence: runs\2026-12-23\cases\1d22cd784aeb

### src/fixer/tirion.ts:231 (7373b9586f05)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (irion: incomplete after 6m 01s, 35 tool calls, 11 failed, 3 files, gemini-2.5-flash, 1,007,876 input and 2,660 output tokens, $0.08, session sess_784bf280dac4442b warning: stopped early because the mo)
- Before: `file\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- After: `file\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- Evidence: runs\2026-12-23\cases\7373b9586f05

### src/fixer/tirion.ts:245 (691ee2b2d8c2)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (iption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h52m27.23796813s. · wait for Google's daily reset or ask Goog)
- Before: `\/+$`
- After: `\/+$`
- Evidence: runs\2026-12-23\cases\691ee2b2d8c2

### src/report/render.ts:119 (073a255b51e7)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h51m57.704783489s. · wait for Google's daily reset or ask Goog)
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-23\cases\073a255b51e7

### src/report/report.test.ts:222 (31b7b6519038)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h51m37.357453852s. · wait for Google's daily reset or ask Goog)
- Before: `id="what-went-wrong">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>`
- After: `id="what-went-wrong">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>`
- Evidence: runs\2026-12-23\cases\31b7b6519038

### src/report/report.test.ts:223 (1455680d2ed1)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (ription: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h51m4.36118043s. · wait for Google's daily reset or ask Goog)
- Before: `id="crash-resume">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>`
- After: `id="crash-resume">[\s\S]*?<\/div>\s*<ul class="log-list">([\s\S]*?)<\/ul>`
- Evidence: runs\2026-12-23\cases\1455680d2ed1

### src/report/report.test.ts:239 (f0d2646eefda)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h50m37.687970216s. · wait for Google's daily reset or ask Goog)
- Before: `log-row[\s\S]*?log-time[\s\S]*?log-kind-wrap[\s\S]*?log-body`
- After: `log-row[\s\S]*?log-time[\s\S]*?log-kind-wrap[\s\S]*?log-body`
- Evidence: runs\2026-12-23\cases\f0d2646eefda

### src/report/report.test.ts:307 (54b7f82048e4)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h50m12.170727852s. · wait for Google's daily reset or ask Goog)
- Before: `<p class="terminal-line[^"]*">(?:<span[^>]*>.*?<\/span>\s*)*(?:\[([0-9:]+)\]\s*)?([^<]*)<\/p>`
- After: `<p class="terminal-line[^"]*">(?:<span[^>]*>.*?<\/span>\s*)*(?:\[([0-9:]+)\]\s*)?([^<]*)<\/p>`
- Evidence: runs\2026-12-23\cases\54b7f82048e4

### src/report/report.test.ts:341 (c84c87e25af2)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h49m51.348722359s. · wait for Google's daily reset or ask Goog)
- Before: `\.t-time\s*\{[^}]*grid-row:\s*1;[^}]*grid-column:\s*1;[^}]*overflow-wrap:\s*break-word`
- After: `\.t-time\s*\{[^}]*grid-row:\s*1;[^}]*grid-column:\s*1;[^}]*overflow-wrap:\s*break-word`
- Evidence: runs\2026-12-23\cases\c84c87e25af2

### src/report/report.test.ts:342 (cbac7ab12da6)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; equivalence verdict is unprovable; SonarQube quality gate missing
- Before: `\.t-dot\s*\{[^}]*grid-row:\s*1;[^}]*grid-column:\s*2`
- After: `\.t-dot\s*\{[^{}]*grid-row:\s*1;[^{}]*grid-column:\s*2`
- Evidence: runs\2026-12-23\cases\cbac7ab12da6

### src/report/report.test.ts:343 (8a4c8b81d282)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (ion: incomplete after 2m 50s, 11 tool calls, 5 failed, 2 files, cheaperinference/glyph-cluster, 187,731 input and 4,168 output tokens, $0.00, session sess_3bfd90a201ecb05e warning: stopped early becau)
- Before: `\.t-text\s*\{[^}]*grid-row:\s*1;[^}]*grid-column:\s*3;[^}]*overflow-wrap:\s*break-word`
- After: `\.t-text\s*\{[^}]*grid-row:\s*1;[^}]*grid-column:\s*3;[^}]*overflow-wrap:\s*break-word`
- Evidence: runs\2026-12-23\cases\8a4c8b81d282

### src/report/report.test.ts:354 (14daba85515c)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: gh pr edit label failed: 'needs-human' not found
- Before: `<svg[^>]*class="dial-svg freeze-dial"`
- After: `<svg(?:(?!<svg|class="dial-svg freeze-dial")[^>])*class="dial-svg freeze-dial"`
- PR: https://github.com/nishantsingh0101/backtrack/pull/2
- Evidence: runs\2026-12-23\cases\14daba85515c

### src/fixer/index.test.ts:31 (9ed2fded94a1)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (Tirion did not change the flagged regex)
- Before: `(a+)+$`
- After: `(a+)+$`
- Evidence: runs\2026-12-23\cases\9ed2fded94a1

### src/fixer/tirion.test.ts:49 (a16ddde5bdca)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `(a+)+$`
- After: `(a+)+$`
- Evidence: runs\2026-12-23\cases\a16ddde5bdca

### src/fixer/tirion.test.ts:50 (12f0f2b62370)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (luster, 163,095 input and 7,532 output tokens, $0.00, session sess_52ff96de85f715f1 warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped)
- Before: `(b+)+$`
- After: `(b+)+$`
- Evidence: runs\2026-12-23\cases\12f0f2b62370

### src/fixer/tirion.test.ts:66 (1e437ce5a230)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (rinference/glyph-cluster, 216,698 input and 14,801 output tokens, $0.00, session sess_6af997f336d45497 warning: stopped early because the model did not produce a usable result after retrying. Completi)
- Before: `(a+)+$`
- After: `(a+)+$`
- Evidence: runs\2026-12-23\cases\1e437ce5a230

### src/fixer/tirion.test.ts:72 (655ff338ba73)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `(a+)$`
- After: `(a+)$`
- Evidence: runs\2026-12-23\cases\655ff338ba73

### src/agents/index.test.ts:27 (8ac96c7519e4)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (Tirion did not change the flagged regex)
- Before: `^(a+)+$`
- After: `^(a+)+$`
- Evidence: runs\2026-12-23\cases\8ac96c7519e4

### src/agents/index.test.ts:36 (e9dab8724d47)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (Tirion did not change the flagged regex)
- Before: `^(a+)+$`
- After: `^(a+)+$`
- Evidence: runs\2026-12-23\cases\e9dab8724d47

### src/agents/index.test.ts:128 (71c96a782d57)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (plete after 7m 14s, 20 tool calls, 8 incomplete, 1 file, cheaperinference/glyph-cluster, 322,960 input and 12,201 output tokens, $0.00, session sess_64339b88868a0f6f warning: stopped early because the)
- Before: `(a+)+$`
- After: `(a+)+$`
- Evidence: runs\2026-12-23\cases\71c96a782d57


## Merged with proof

No merges this night.

## What went wrong

- 2026-12-23 12:31:06.498 UTC [failure] (case a6f781f734b9) Tirion did not produce a fix (timeout)
- 2026-12-23 13:05:06.851 UTC [failure] (case 3fe91c408996) Tirion did not produce a fix (timeout)
- 2026-12-23 13:44:26.352 UTC [failure] (case 9c762ab0eee0) Tirion did not produce a fix (Tirion made no detectable file changes)
- 2026-12-23 13:49:03.114 UTC [failure] (case eb72f942f31b) Tirion did not produce a fix (t tirion: incomplete after 2m 43s, 31 tool calls, 5 failed, 3 files, gemini-2.5-flash, 614,597 input and 2,253 output tokens, $0.06, session sess_040e75d997303824 warning: stopped early because the mo)
- 2026-12-23 13:57:48.931 UTC [failure] (case 805369881faa) Tirion did not produce a fix (n tirion: incomplete after 5m 16s, 33 tool calls, 8 failed, 3 files, gemini-2.5-flash, 818,830 input and 1,757 output tokens, $0.07, session sess_3a9dc740a5bdef55 warning: stopped early because the mo)
- 2026-12-23 14:44:43.208 UTC [failure] (case 1d22cd784aeb) Tirion did not produce a fix (Tirion touched disallowed files: src/fixer/tirion.ts, src/run/night.test.ts)
- 2026-12-23 14:54:33.454 UTC [failure] (case 7373b9586f05) Tirion did not produce a fix (irion: incomplete after 6m 01s, 35 tool calls, 11 failed, 3 files, gemini-2.5-flash, 1,007,876 input and 2,660 output tokens, $0.08, session sess_784bf280dac4442b warning: stopped early because the mo)
- 2026-12-23 15:07:34.280 UTC [failure] (case 691ee2b2d8c2) Tirion did not produce a fix (iption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h52m27.23796813s. · wait for Google's daily reset or ask Goog)
- 2026-12-23 15:08:03.581 UTC [failure] (case 073a255b51e7) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h51m57.704783489s. · wait for Google's daily reset or ask Goog)
- 2026-12-23 15:08:38.719 UTC [failure] (case 31b7b6519038) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h51m37.357453852s. · wait for Google's daily reset or ask Goog)
- 2026-12-23 15:08:56.959 UTC [failure] (case 1455680d2ed1) Tirion did not produce a fix (ription: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h51m4.36118043s. · wait for Google's daily reset or ask Goog)
- 2026-12-23 15:09:23.935 UTC [failure] (case f0d2646eefda) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h50m37.687970216s. · wait for Google's daily reset or ask Goog)
- 2026-12-23 15:09:49.102 UTC [failure] (case 54b7f82048e4) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h50m12.170727852s. · wait for Google's daily reset or ask Goog)
- 2026-12-23 15:10:09.986 UTC [failure] (case c84c87e25af2) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 16h49m51.348722359s. · wait for Google's daily reset or ask Goog)
- 2026-12-23 15:28:08.948 UTC [failure] (case 8a4c8b81d282) Tirion did not produce a fix (ion: incomplete after 2m 50s, 11 tool calls, 5 failed, 2 files, cheaperinference/glyph-cluster, 187,731 input and 4,168 output tokens, $0.00, session sess_3bfd90a201ecb05e warning: stopped early becau)
- 2026-12-23 15:45:55.493 UTC [failure] (case 14daba85515c) gh pr edit label failed: 'needs-human' not found
- 2026-12-23 16:16:21.145 UTC [failure] (case 9ed2fded94a1) Tirion did not produce a fix (Tirion did not change the flagged regex)
- 2026-12-23 16:41:07.558 UTC [failure] (case a16ddde5bdca) Tirion did not produce a fix (timeout)
- 2026-12-23 17:00:40.946 UTC [failure] (case 12f0f2b62370) Tirion did not produce a fix (luster, 163,095 input and 7,532 output tokens, $0.00, session sess_52ff96de85f715f1 warning: stopped early because the model did not produce a usable result after retrying. Completion recovery stopped)
- 2026-12-23 17:19:12.610 UTC [failure] (case 1e437ce5a230) Tirion did not produce a fix (rinference/glyph-cluster, 216,698 input and 14,801 output tokens, $0.00, session sess_6af997f336d45497 warning: stopped early because the model did not produce a usable result after retrying. Completi)
- 2026-12-23 17:49:25.039 UTC [failure] (case 655ff338ba73) Tirion did not produce a fix (timeout)
- 2026-12-23 17:57:18.871 UTC [failure] (case 8ac96c7519e4) Tirion did not produce a fix (Tirion did not change the flagged regex)
- 2026-12-23 18:06:38.495 UTC [failure] (case e9dab8724d47) Tirion did not produce a fix (Tirion did not change the flagged regex)
- 2026-12-23 18:26:31.004 UTC [failure] (case 71c96a782d57) Tirion did not produce a fix (plete after 7m 14s, 20 tool calls, 8 incomplete, 1 file, cheaperinference/glyph-cluster, 322,960 input and 12,201 output tokens, $0.00, session sess_64339b88868a0f6f warning: stopped early because the)

## Crash and resume

No crashes, no resumes.

## Numbers

- Shift length: 6.4 hours
- Cases found: 35
- Confirmed: 29
- Merged: 0
- Need you: 3
- Not reproduced: 6
- Failed: 26
- Cost: n/a
