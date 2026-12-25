# Regex Autopsy: 2026-12-25

Night shift stopped: 0 merged with proof before the error, 0 still need you.

Tonight's slowest regex took 2 s to say no.

- Status: ERROR
- Started: 2026-12-25 08:05:14.831 UTC
- Shift length: 0 hours
- Counts: found 8, confirmed 8, merged 0, need you 0, not reproduced 0, failed 8

## Error

- Agent: runner
- Message: git worktree add failed: Preparing worktree (checking out 'backtrack/ec798deddb96')
fatal: 'backtrack/ec798deddb96' is already used by worktree at 'D:/backtrack-dryruns/drill/worktrees/dayjs/ec798deddb96'
- Resume: `backtrack run --until 07:00`

## Needs you

Nothing needs you.

## Failed

### src/constant.js:30 (ec798deddb96)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: git worktree add failed: Preparing worktree (checking out 'backtrack/ec798deddb96')
fatal: 'backtrack/ec798deddb96' is already used by worktree at 'D:/backtrack-dryruns/drill/worktrees/dayjs/ec798deddb96'
- Before: `\[([^\]]+)]|YYYY|YY|M{1,4}|D{1,2}|d{1,4}|H{1,2}|h{1,2}|a|A|m{1,2}|s{1,2}|Z{1,2}|SSS`
- After: `\[([^\]]+)]|YYYY|YY|M{1,4}|D{1,2}|d{1,4}|H{1,2}|h{1,2}|a|A|m{1,2}|s{1,2}|Z{1,2}|SSS`
- Evidence: runs\2026-12-25\cases\ec798deddb96

### src/plugin/duration/index.js:13 (4fe62fe93480)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: Tirion did not produce a fix (ctrl+c stops waiting and closes the session tirion: incomplete after 1m 35s, 5 tool calls, 1 failed, 1 file, gemini-2.5-flash, 108,362 input and 642 output tokens, $0.01, session sess_8b1a9f2c753c767c)
- Before: `\[([^\]]+)]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS`
- After: `\[([^\]]+)]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS`
- Evidence: runs\2026-12-25\cases\4fe62fe93480

### src/plugin/customParseFormat/index.js:12 (c32d39ae33a9)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: Tirion did not produce a fix (mat.test.js tirion: incomplete after 5m 39s, 46 tool calls, 5 failed, 1 file, gemini-2.5-flash, 886,701 input and 2,661 output tokens, $0.06, session sess_c4d56a0d0034994c warning: stopped early becau)
- Before: `\d*[^-_:/,()\s\d]+`
- After: `\d*[^-_:/,()\s\d]+`
- Evidence: runs\2026-12-25\cases\c32d39ae33a9

### src/plugin/advancedFormat/index.js:15 (839bd12816a4)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: Tirion did not produce a fix (test.js tirion: incomplete after 3m 45s, 31 tool calls, 7 incomplete, 1 file, gemini-2.5-flash, 584,551 input and 3,402 output tokens, $0.06, session sess_7471d743054deaf9 warning: stopped early becau)
- Before: `\[([^\]]+)]|Q|wo|ww|w|WW|W|zzz|z|gggg|GGGG|Do|X|x|k{1,2}|S`
- After: `\[([^\]]+)]|Q|wo|ww|w|WW|W|zzz|z|gggg|GGGG|Do|X|x|k{1,2}|S`
- Evidence: runs\2026-12-25\cases\839bd12816a4

### src/plugin/localizedFormat/utils.js:14 (9af0501c21f9)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: attack not fixed; SonarQube quality gate missing
- Before: `(\[[^\]]+])|(LTS?|l{1,4}|L{1,4})`
- After: `(\[[^\]]*])|(LTS?|l{1,4}|L{1,4})`
- Evidence: runs\2026-12-25\cases\9af0501c21f9

### src/plugin/localizedFormat/utils.js:3 (dd9610f5785b)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: attack not fixed; SonarQube quality gate missing
- Before: `(\[[^\]]+])|(MMMM|MM|DD|dddd)`
- After: `\[[^\]]+]|MMMM|MM|DD|dddd`
- Evidence: runs\2026-12-25\cases\dd9610f5785b

### src/plugin/buddhistEra/index.js:10 (d2561d623634)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: attack not fixed; SonarQube quality gate missing
- Before: `(\[[^\]]+])|BBBB|BB`
- After: `(\[[^\]]*])|BBBB|BB`
- Evidence: runs\2026-12-25\cases\d2561d623634

### build/index.js:14 (fbbad1593756)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: Tirion did not produce a fix (s --short tirion: incomplete after 7m 58s, 14 tool calls, 7 incomplete, 1 file, gemini-2.5-flash, 279,150 input and 672 output tokens, $0.05, session sess_3251122a1da40a51 warning: stopped early becau)
- Before: `\/\/ (.*) \[`
- After: `\/\/ (.*) \[`
- Evidence: runs\2026-12-25\cases\fbbad1593756


## Merged with proof

No merges this night.

## The night's worst regex

A 50000-character input froze case c32d39ae33a9 for > 2 s, not fixed yet.

## What went wrong

- 2026-12-25 08:05:21.409 UTC [failure] (case ec798deddb96) git worktree add failed: Preparing worktree (checking out 'backtrack/ec798deddb96')
fatal: 'backtrack/ec798deddb96' is already used by worktree at 'D:/backtrack-dryruns/drill/worktrees/dayjs/ec798deddb96'
- 2026-12-25 08:08:42.183 UTC [failure] (case 4fe62fe93480) Tirion did not produce a fix (ctrl+c stops waiting and closes the session tirion: incomplete after 1m 35s, 5 tool calls, 1 failed, 1 file, gemini-2.5-flash, 108,362 input and 642 output tokens, $0.01, session sess_8b1a9f2c753c767c)
- 2026-12-25 08:19:49.757 UTC [failure] (case c32d39ae33a9) Tirion did not produce a fix (mat.test.js tirion: incomplete after 5m 39s, 46 tool calls, 5 failed, 1 file, gemini-2.5-flash, 886,701 input and 2,661 output tokens, $0.06, session sess_c4d56a0d0034994c warning: stopped early becau)
- 2026-12-25 08:25:28.440 UTC [failure] (case 839bd12816a4) Tirion did not produce a fix (test.js tirion: incomplete after 3m 45s, 31 tool calls, 7 incomplete, 1 file, gemini-2.5-flash, 584,551 input and 3,402 output tokens, $0.06, session sess_7471d743054deaf9 warning: stopped early becau)
- 2026-12-25 08:46:31.749 UTC [failure] (case fbbad1593756) Tirion did not produce a fix (s --short tirion: incomplete after 7m 58s, 14 tool calls, 7 incomplete, 1 file, gemini-2.5-flash, 279,150 input and 672 output tokens, $0.05, session sess_3251122a1da40a51 warning: stopped early becau)

## Crash and resume

No crashes, no resumes.

## Numbers

- Shift length: 0 hours
- Cases found: 8
- Confirmed: 8
- Merged: 0
- Need you: 0
- Not reproduced: 0
- Failed: 8
- Cost: n/a
