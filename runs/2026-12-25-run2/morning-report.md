# Regex Autopsy: 2026-12-25-run2

Night shift stopped: 0 merged with proof before the error, 0 still need you.

Tonight's slowest regex took 2 s to say no.

- Status: ERROR
- Started: 2026-12-25 09:30:35.970 UTC
- Ended: 2026-12-25 20:27:09.312 UTC
- Shift length: 10.9 hours
- Counts: found 38, confirmed 30, merged 0, need you 0, not reproduced 8, failed 30

## Error

- Agent: runner
- Message: git commit failed: '.' is not recognized as an internal or external command,
operable program or batch file.
pre-commit: 
pre-commit: We've failed to pass the specified git pre-commit hooks as the `lint`
pre-commit: hook returned an exit code (1). If you're feeling adventurous you can
pre-commit: skip the git pre-commit hooks by adding the following flags to your commit:
pre-commit: 
pre-commit:   git commit -n (or --no-verify)
pre-commit: 
pre-commit: This is ill-advised since the commit is broken.
pre-commit:
- Resume: `backtrack run --until 07:00`

## Needs you

Nothing needs you.

## Failed

### src/rules.ts:176 (5bc9375bc663)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: ` {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})`
- After: ` {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})`
- Evidence: runs\2026-12-25-run2\cases\5bc9375bc663

### src/rules.ts:179 (bfe7e7e7bd60)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: ` {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)`
- After: ` {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)`
- Evidence: runs\2026-12-25-run2\cases\bfe7e7e7bd60

### src/rules.ts:599 (0cfc552c7826)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])`
- After: `[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])`
- Evidence: runs\2026-12-25-run2\cases\0cfc552c7826

### src/rules.ts:600 (b5f0d61fdc79)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `[A-Za-z0-9._+-]+@domain`
- After: `[A-Za-z0-9._+-]+@domain`
- Evidence: runs\2026-12-25-run2\cases\b5f0d61fdc79

### src/rules.ts:259 (a0183234e8ae)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: attack not fixed; equivalence verdict is unprovable; tests failed; SonarQube quality gate missing
- Before: `[ \t]*(?:\n|$)| {4}`
- After: `(?:(?=([ \t]*))\1(?:\n|$))| {4}`
- Evidence: runs\2026-12-25-run2\cases\a0183234e8ae

### src/rules.ts:260 (d6d97c36d33d)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `[ \t]*(?:\n|$)`
- After: `[ \t]*(?:\n|$)`
- Evidence: runs\2026-12-25-run2\cases\d6d97c36d33d

### src/rules.ts:222 (15f3a005cdde)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?`
- After: `[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?`
- Evidence: runs\2026-12-25-run2\cases\15f3a005cdde

### src/rules.ts:195 (ef7076a8d806)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 11m 31s, 7 tool calls, 1 failed, 1 file, cheaperinference/glyph-cluster, 113,990 in)
- Before: `(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`
- After: `(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`
- Evidence: runs\2026-12-25-run2\cases\ef7076a8d806

### src/rules.ts:376 (14dc16a6a44d)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 05s, no tool calls, che)
- Before: `(?<b>`+)[^`]+\k<b>(?!`)`
- After: `(?<b>`+)[^`]+\k<b>(?!`)`
- Evidence: runs\2026-12-25-run2\cases\14dc16a6a44d

### src/rules.ts:509 (25520299be86)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 09s, no tool calls, che)
- Before: `[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])`
- After: `[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])`
- Evidence: runs\2026-12-25-run2\cases\25520299be86

### src/rules.ts:521 (1f5b89f9369f)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 07s, no tool calls, che)
- Before: `\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?`
- After: `\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?`
- Evidence: runs\2026-12-25-run2\cases\1f5b89f9369f

### test/rules.js:74 (161ce95e78d4)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 05s, no tool calls, che)
- Before: `^(\s*)"(.*)": "(.*)",?$`
- After: `^(\s*)"(.*)": "(.*)",?$`
- Evidence: runs\2026-12-25-run2\cases\161ce95e78d4

### test/rules.js:72 (7c4d445ff396)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 08s, no tool calls, che)
- Before: `^(\s*)"(.*)": null,?$`
- After: `^(\s*)"(.*)": null,?$`
- Evidence: runs\2026-12-25-run2\cases\7c4d445ff396

### test/rules.js:73 (c98fbfb85002)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 06s, no tool calls, che)
- Before: `^(\s*)"(.*)": {$`
- After: `^(\s*)"(.*)": {$`
- Evidence: runs\2026-12-25-run2\cases\c98fbfb85002

### test/update-specs.js:44 (66d78d2d6acc)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 05s, no tool calls, che)
- Before: `\d+\.\d+`
- After: `\d+\.\d+`
- Evidence: runs\2026-12-25-run2\cases\66d78d2d6acc

### test/update-specs.js:50 (e1dedc6ce2a1)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 08s, no tool calls, che)
- Before: `^\d+\.\d+(.*?) \(extension\)[\s\S]*$`
- After: `^\d+\.\d+(.*?) \(extension\)[\s\S]*$`
- Evidence: runs\2026-12-25-run2\cases\e1dedc6ce2a1

### src/rules.ts:201 (6f925db88722)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 07s, no tool calls, che)
- Before: `(?:"(?:\\[^\n]|\\(?=\n)|[^"\\\n]|\n(?![ \t]*\n))*"|'(?:\\[^\n]|\\(?=\n)|[^'\\\n]|\n(?![ \t]*\n))*'|\((?:\\[^\n]|\\(?=\n)|[^()\\\n]|\n(?![ \t]*\n))*\))`
- After: `(?:"(?:\\[^\n]|\\(?=\n)|[^"\\\n]|\n(?![ \t]*\n))*"|'(?:\\[^\n]|\\(?=\n)|[^'\\\n]|\n(?![ \t]*\n))*'|\((?:\\[^\n]|\\(?=\n)|[^()\\\n]|\n(?![ \t]*\n))*\))`
- Evidence: runs\2026-12-25-run2\cases\6f925db88722

### src/rules.ts:525 (4a0ea2201dff)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 06s, no tool calls, che)
- Before: `\[(?:\\[\s\S]|[^\[\]\\])*\]`
- After: `\[(?:\\[\s\S]|[^\[\]\\])*\]`
- Evidence: runs\2026-12-25-run2\cases\4a0ea2201dff

### src/rules.ts:556 (0d5852a7cd11)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 07s, no tool calls, che)
- Before: `<(?:\\.|[^\n<>\\])*>|bareHref|(?=\))`
- After: `<(?:\\.|[^\n<>\\])*>|bareHref|(?=\))`
- Evidence: runs\2026-12-25-run2\cases\0d5852a7cd11

### src/rules.ts:558 (50bf3831ba5e)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 10s, no tool calls, che)
- Before: `"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)`
- After: `"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)`
- Evidence: runs\2026-12-25-run2\cases\50bf3831ba5e

### lib/marked.esm.js:13 (e5c6316fff52)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- Before: ` {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})`
- After: ` {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})`
- Evidence: runs\2026-12-25-run2\cases\e5c6316fff52

### lib/marked.esm.js:13 (0d220772b4f7)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: ` {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)`
- After: ` {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)`
- Evidence: runs\2026-12-25-run2\cases\0d220772b4f7

### lib/marked.esm.js:13 (d6c50dff2330)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (Tirion touched disallowed file: src/rules.ts (expected lib/marked.esm.js))
- Before: `(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`
- After: `(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`
- Evidence: runs\2026-12-25-run2\cases\d6c50dff2330

### src/constant.js:30 (ec798deddb96)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\[([^\]]+)]|YYYY|YY|M{1,4}|D{1,2}|d{1,4}|H{1,2}|h{1,2}|a|A|m{1,2}|s{1,2}|Z{1,2}|SSS`
- After: `\[([^\]]+)]|YYYY|YY|M{1,4}|D{1,2}|d{1,4}|H{1,2}|h{1,2}|a|A|m{1,2}|s{1,2}|Z{1,2}|SSS`
- Evidence: runs\2026-12-25-run2\cases\ec798deddb96

### src/plugin/duration/index.js:13 (4fe62fe93480)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\[([^\]]+)]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS`
- After: `\[([^\]]+)]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS`
- Evidence: runs\2026-12-25-run2\cases\4fe62fe93480

### src/plugin/customParseFormat/index.js:12 (c32d39ae33a9)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\d*[^-_:/,()\s\d]+`
- After: `\d*[^-_:/,()\s\d]+`
- Evidence: runs\2026-12-25-run2\cases\c32d39ae33a9

### src/plugin/advancedFormat/index.js:15 (839bd12816a4)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\[([^\]]+)]|Q|wo|ww|w|WW|W|zzz|z|gggg|GGGG|Do|X|x|k{1,2}|S`
- After: `\[([^\]]+)]|Q|wo|ww|w|WW|W|zzz|z|gggg|GGGG|Do|X|x|k{1,2}|S`
- Evidence: runs\2026-12-25-run2\cases\839bd12816a4

### src/plugin/localizedFormat/utils.js:14 (9af0501c21f9)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: git commit failed: '.' is not recognized as an internal or external command,
operable program or batch file.
pre-commit: 
pre-commit: We've failed to pass the specified git pre-commit hooks as the `lint`
pre-commit: hook returned an exit code (1). If you're feeling adventurous you can
pre-commit: skip the git pre-commit hooks by adding the following flags to your commit:
pre-commit: 
pre-commit:   git commit -n (or --no-verify)
pre-commit: 
pre-commit: This is ill-advised since the commit is broken.
pre-commit:
- Before: `(\[[^\]]+])|(LTS?|l{1,4}|L{1,4})`
- After: `(\[[^\[\]]+])|(LTS?|l{1,4}|L{1,4})`
- Evidence: runs\2026-12-25-run2\cases\9af0501c21f9

### src/plugin/localizedFormat/utils.js:3 (dd9610f5785b)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `(\[[^\]]+])|(MMMM|MM|DD|dddd)`
- After: `(\[[^\]]+])|(MMMM|MM|DD|dddd)`
- Evidence: runs\2026-12-25-run2\cases\dd9610f5785b

### src/plugin/buddhistEra/index.js:10 (d2561d623634)

- Repo: nishantsingh0101/dayjs
- Decision: failed
- Why: attack not fixed; equivalence verdict is unprovable; SonarQube quality gate missing
- Before: `(\[[^\]]+])|BBBB|BB`
- After: `(\[(?=([^\]]+)\])\2\])|BBBB|BB`
- Evidence: runs\2026-12-25-run2\cases\d2561d623634


## Merged with proof

No merges this night.

## The night's worst regex

A 50000-character input froze case 5bc9375bc663 for > 2 s, not fixed yet.

## What went wrong

- 2026-12-25 09:46:47.327 UTC [failure] (case 5bc9375bc663) Tirion did not produce a fix (timeout)
- 2026-12-25 10:02:04.182 UTC [failure] (case bfe7e7e7bd60) Tirion did not produce a fix (timeout)
- 2026-12-25 10:31:56.758 UTC [failure] (case 0cfc552c7826) Tirion did not produce a fix (timeout)
- 2026-12-25 10:47:28.586 UTC [failure] (case b5f0d61fdc79) Tirion did not produce a fix (timeout)
- 2026-12-25 11:47:42.736 UTC [failure] (case d6d97c36d33d) Tirion did not produce a fix (timeout)
- 2026-12-25 12:02:56.270 UTC [failure] (case 15f3a005cdde) Tirion did not produce a fix (timeout)
- 2026-12-25 12:29:41.648 UTC [failure] (case ef7076a8d806) Tirion did not produce a fix (failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 11m 31s, 7 tool calls, 1 failed, 1 file, cheaperinference/glyph-cluster, 113,990 in)
- 2026-12-25 12:46:06.427 UTC [failure] (case 14dc16a6a44d) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 05s, no tool calls, che)
- 2026-12-25 13:02:33.960 UTC [failure] (case 25520299be86) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 09s, no tool calls, che)
- 2026-12-25 13:19:03.185 UTC [failure] (case 1f5b89f9369f) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 07s, no tool calls, che)
- 2026-12-25 13:35:38.630 UTC [failure] (case 161ce95e78d4) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 05s, no tool calls, che)
- 2026-12-25 13:52:05.477 UTC [failure] (case 7c4d445ff396) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 08s, no tool calls, che)
- 2026-12-25 14:08:30.130 UTC [failure] (case c98fbfb85002) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 06s, no tool calls, che)
- 2026-12-25 14:24:54.971 UTC [failure] (case 66d78d2d6acc) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 05s, no tool calls, che)
- 2026-12-25 14:41:19.684 UTC [failure] (case e1dedc6ce2a1) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 08s, no tool calls, che)
- 2026-12-25 14:57:47.561 UTC [failure] (case 6f925db88722) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 07s, no tool calls, che)
- 2026-12-25 15:14:24.044 UTC [failure] (case 4a0ea2201dff) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 06s, no tool calls, che)
- 2026-12-25 15:31:04.510 UTC [failure] (case 0d5852a7cd11) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 07s, no tool calls, che)
- 2026-12-25 15:47:45.659 UTC [failure] (case 50bf3831ba5e) Tirion did not produce a fix (retrying in 0s, <urlopen error [Errno 11001] getaddrinfo failed> tirion: Waiting for the memory pass to end; ctrl+c stops waiting and closes the session tirion: failed after 8m 10s, no tool calls, che)
- 2026-12-25 15:56:18.567 UTC [failure] (case e5c6316fff52) git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- 2026-12-25 16:11:42.942 UTC [failure] (case 0d220772b4f7) Tirion did not produce a fix (timeout)
- 2026-12-25 16:24:23.541 UTC [failure] (case d6c50dff2330) Tirion did not produce a fix (Tirion touched disallowed file: src/rules.ts (expected lib/marked.esm.js))
- 2026-12-25 16:56:38.313 UTC [failure] (case ec798deddb96) Tirion did not produce a fix (timeout)
- 2026-12-25 17:26:49.919 UTC [failure] (case 4fe62fe93480) Tirion did not produce a fix (timeout)
- 2026-12-25 17:57:06.425 UTC [failure] (case c32d39ae33a9) Tirion did not produce a fix (timeout)
- 2026-12-25 18:36:09.722 UTC [failure] (case 839bd12816a4) Tirion did not produce a fix (timeout)
- 2026-12-25 19:05:27.140 UTC [failure] (case 9af0501c21f9) git commit failed: '.' is not recognized as an internal or external command,
operable program or batch file.
pre-commit: 
pre-commit: We've failed to pass the specified git pre-commit hooks as the `lint`
pre-commit: hook returned an exit code (1). If you're feeling adventurous you can
pre-commit: skip the git pre-commit hooks by adding the following flags to your commit:
pre-commit: 
pre-commit:   git commit -n (or --no-verify)
pre-commit: 
pre-commit: This is ill-advised since the commit is broken.
pre-commit:
- 2026-12-25 19:35:36.957 UTC [failure] (case dd9610f5785b) Tirion did not produce a fix (timeout)

## Crash and resume

No crashes, no resumes.

## Numbers

- Shift length: 10.9 hours
- Cases found: 38
- Confirmed: 30
- Merged: 0
- Need you: 0
- Not reproduced: 8
- Failed: 30
- Cost: n/a
