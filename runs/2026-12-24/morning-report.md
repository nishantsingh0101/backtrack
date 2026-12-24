# Regex Autopsy: 2026-12-24

Night shift stopped: 0 merged with proof before the error, 3 still need you.

Tonight's slowest regex took 2 s to say no.

- Status: ERROR
- Started: 2026-12-23 20:17:38.004 UTC
- Ended: 2026-12-24 14:03:58.261 UTC
- Shift length: 17.8 hours
- Counts: found 60, confirmed 51, merged 0, need you 3, not reproduced 8, failed 48

## Error

- Agent: runner
- Message: git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- Resume: `backtrack run --until 07:00`

## Needs you

### src/rules.ts:176 (5bc9375bc663)

- Repo: nishantsingh0101/marked
- Decision: needs-human
- Why: equivalence verdict is unprovable
- Before: ` {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})`
- After: `fences`
- Equivalence: unprovable (regex uses features not safely modelable for equivalence (lookaround, multiline anchors, or inner anchors))
- PR: https://github.com/nishantsingh0101/marked/pull/1
- Evidence: runs\2026-12-24\cases\5bc9375bc663

### src/rules.ts:179 (bfe7e7e7bd60)

- Repo: nishantsingh0101/marked
- Decision: needs-human
- Why: equivalence verdict is unprovable
- Before: ` {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)`
- After: `hr`
- Equivalence: unprovable (regex uses features not safely modelable for equivalence (lookaround, multiline anchors, or inner anchors))
- PR: https://github.com/nishantsingh0101/marked/pull/2
- Evidence: runs\2026-12-24\cases\bfe7e7e7bd60

### src/rules.ts:376 (14dc16a6a44d)

- Repo: nishantsingh0101/marked
- Decision: needs-human
- Why: equivalence verdict is unprovable; SonarQube quality gate missing
- Before: `(?<b>`+)[^`]+\k<b>(?!`)`
- After: `(?<b>`+)[^`]*?\k<b>(?!`)`
- Equivalence: unprovable (backreferences are not supported for equivalence (refa can mis-model them))
- Evidence: runs\2026-12-24\cases\14dc16a6a44d


## Failed

### src/util/strings.test.ts:7 (db6cc2bb92bc)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (s, 7 failed, 3 files, cheaperinference/glyph-cluster, 505,840 input and 15,981 output tokens, $0.00, session sess_701f64fbf6058a6f warning: stopped early because the model did not produce a usable res)
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-24\cases\db6cc2bb92bc

### src/util/strings.test.ts:11 (0145db6ea576)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (on: incomplete after 13m 37s, 16 tool calls, 4 failed, 2 files, cheaperinference/glyph-cluster, 288,187 input and 26,583 output tokens, $0.00, session sess_14b6e244113739da warning: stopped early beca)
- Before: `\/+$`
- After: `\/+$`
- Evidence: runs\2026-12-24\cases\0145db6ea576

### src/util/strings.test.ts:20 (46243f1c2753)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-24\cases\46243f1c2753

### src/util/strings.ts:3 (1db259f734c6)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (Tirion did not change the flagged regex)
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-24\cases\1db259f734c6

### src/agents/index.ts:124 (74d2e4ad12fc)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\/((?:\\.|[^\/\n])+)\/([dgimsuvy]*)`
- After: `\/((?:\\.|[^\/\n])+)\/([dgimsuvy]*)`
- Evidence: runs\2026-12-24\cases\74d2e4ad12fc

### src/agents/index.ts:404 (caffcc513f7e)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `(^|[=(:\s,])\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)`
- After: `(^|[=(:\s,])\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)`
- Evidence: runs\2026-12-24\cases\caffcc513f7e

### src/agents/index.ts:427 (897d6e68817e)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\bnew\s+RegExp\(\s*(['"`])((?:\\.|(?!\1).)*)\1\s*(?:,\s*(['"`])([dgimsuvy]*)\3\s*)?\)`
- After: `\bnew\s+RegExp\(\s*(['"`])((?:\\.|(?!\1).)*)\1\s*(?:,\s*(['"`])([dgimsuvy]*)\3\s*)?\)`
- Evidence: runs\2026-12-24\cases\897d6e68817e

### src/agents/index.ts:497 (fe58c26a2008)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)`
- After: `\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)`
- Evidence: runs\2026-12-24\cases\fe58c26a2008

### src/rules.ts:599 (0cfc552c7826)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (c99ad8b error: provider request failed: Google rejected request (INVALID_ARGUMENT): Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly, an)
- Before: `[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])`
- After: `[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])`
- Evidence: runs\2026-12-24\cases\0cfc552c7826

### src/rules.ts:600 (b5f0d61fdc79)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (Tirion made no detectable file changes)
- Before: `[A-Za-z0-9._+-]+@domain`
- After: `[A-Za-z0-9._+-]+@domain`
- Evidence: runs\2026-12-24\cases\b5f0d61fdc79

### src/rules.ts:259 (a0183234e8ae)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: attack not fixed; equivalence verdict is unprovable; SonarQube quality gate missing
- Before: `[ \t]*(?:\n|$)| {4}`
- After: `[ \t]+(?:\n|$)| {4}|^$`
- Evidence: runs\2026-12-24\cases\a0183234e8ae

### src/rules.ts:260 (d6d97c36d33d)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (See https://aistudio.google.com/docs/rate-limits. Please retry in 59.550895342s.; the exhausted quota counts input tokens, with a stated limit of 250000. Every request carries tool schemas, instructio)
- Before: `[ \t]*(?:\n|$)`
- After: `[ \t]*(?:\n|$)`
- Evidence: runs\2026-12-24\cases\d6d97c36d33d

### src/rules.ts:222 (15f3a005cdde)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: attack not fixed; SonarQube quality gate missing
- Before: `[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?`
- After: `[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*(?:"[^"\n]*"|'[^'\n]*'|[^\s"'=<>`]+))?`
- Evidence: runs\2026-12-24\cases\15f3a005cdde

### src/rules.ts:195 (ef7076a8d806)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (4d8f837 error: provider request failed: Google rejected request (INVALID_ARGUMENT): Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly, an)
- Before: `(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`
- After: `(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`
- Evidence: runs\2026-12-24\cases\ef7076a8d806

### src/rules.ts:509 (25520299be86)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (308bbbe error: provider request failed: Google rejected request (INVALID_ARGUMENT): Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly, an)
- Before: `[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])`
- After: `[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])`
- Evidence: runs\2026-12-24\cases\25520299be86

### src/rules.ts:521 (1f5b89f9369f)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (: shell, npm run test:specs tirion: incomplete after 9m 10s, 58 tool calls, 7 failed, 3 files, gemini-2.5-flash, 1,521,976 input and 13,620 output tokens, $0.13, session sess_d374a6d5901eb62a warning:)
- Before: `\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?`
- After: `\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?`
- Evidence: runs\2026-12-24\cases\1f5b89f9369f

### test/rules.js:74 (161ce95e78d4)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h33m10.876610866s. · wait for Google's daily reset or ask Goog)
- Before: `^(\s*)"(.*)": "(.*)",?$`
- After: `^(\s*)"(.*)": "(.*)",?$`
- Evidence: runs\2026-12-24\cases\161ce95e78d4

### test/rules.js:72 (7c4d445ff396)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h32m37.324572822s. · wait for Google's daily reset or ask Goog)
- Before: `^(\s*)"(.*)": null,?$`
- After: `^(\s*)"(.*)": null,?$`
- Evidence: runs\2026-12-24\cases\7c4d445ff396

### test/rules.js:73 (c98fbfb85002)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h32m17.158550882s. · wait for Google's daily reset or ask Goog)
- Before: `^(\s*)"(.*)": {$`
- After: `^(\s*)"(.*)": {$`
- Evidence: runs\2026-12-24\cases\c98fbfb85002

### test/update-specs.js:44 (66d78d2d6acc)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (iption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h32m2.160547137s. · wait for Google's daily reset or ask Goog)
- Before: `\d+\.\d+`
- After: `\d+\.\d+`
- Evidence: runs\2026-12-24\cases\66d78d2d6acc

### test/update-specs.js:50 (e1dedc6ce2a1)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h31m51.065701353s. · wait for Google's daily reset or ask Goog)
- Before: `^\d+\.\d+(.*?) \(extension\)[\s\S]*$`
- After: `^\d+\.\d+(.*?) \(extension\)[\s\S]*$`
- Evidence: runs\2026-12-24\cases\e1dedc6ce2a1

### src/rules.ts:201 (6f925db88722)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h31m35.679962351s. · wait for Google's daily reset or ask Goog)
- Before: `(?:"(?:\\[^\n]|\\(?=\n)|[^"\\\n]|\n(?![ \t]*\n))*"|'(?:\\[^\n]|\\(?=\n)|[^'\\\n]|\n(?![ \t]*\n))*'|\((?:\\[^\n]|\\(?=\n)|[^()\\\n]|\n(?![ \t]*\n))*\))`
- After: `(?:"(?:\\[^\n]|\\(?=\n)|[^"\\\n]|\n(?![ \t]*\n))*"|'(?:\\[^\n]|\\(?=\n)|[^'\\\n]|\n(?![ \t]*\n))*'|\((?:\\[^\n]|\\(?=\n)|[^()\\\n]|\n(?![ \t]*\n))*\))`
- Evidence: runs\2026-12-24\cases\6f925db88722

### src/rules.ts:525 (4a0ea2201dff)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h31m23.273172922s. · wait for Google's daily reset or ask Goog)
- Before: `\[(?:\\[\s\S]|[^\[\]\\])*\]`
- After: `\[(?:\\[\s\S]|[^\[\]\\])*\]`
- Evidence: runs\2026-12-24\cases\4a0ea2201dff

### src/rules.ts:556 (0d5852a7cd11)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h31m10.185379752s. · wait for Google's daily reset or ask Goog)
- Before: `<(?:\\.|[^\n<>\\])*>|bareHref|(?=\))`
- After: `<(?:\\.|[^\n<>\\])*>|bareHref|(?=\))`
- Evidence: runs\2026-12-24\cases\0d5852a7cd11

### src/rules.ts:558 (50bf3831ba5e)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h30m57.798612729s. · wait for Google's daily reset or ask Goog)
- Before: `"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)`
- After: `"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)`
- Evidence: runs\2026-12-24\cases\50bf3831ba5e

### lib/marked.esm.js:13 (e5c6316fff52)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- Before: ` {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})`
- After: ` {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})`
- Evidence: runs\2026-12-24\cases\e5c6316fff52

### lib/marked.esm.js:13 (0d220772b4f7)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- Before: ` {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)`
- After: ` {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)`
- Evidence: runs\2026-12-24\cases\0d220772b4f7

### lib/marked.esm.js:13 (d6c50dff2330)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- Before: `(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`
- After: `(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`
- Evidence: runs\2026-12-24\cases\d6c50dff2330

### lib/marked.esm.js:13 (aeb55df8e9eb)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- Before: `(?:"(?:\\[^\n]|\\(?=\n)|[^"\\\n]|\n(?![ \t]*\n))*"|'(?:\\[^\n]|\\(?=\n)|[^'\\\n]|\n(?![ \t]*\n))*'|\((?:\\[^\n]|\\(?=\n)|[^()\\\n]|\n(?![ \t]*\n))*\))`
- After: `(?:"(?:\\[^\n]|\\(?=\n)|[^"\\\n]|\n(?![ \t]*\n))*"|'(?:\\[^\n]|\\(?=\n)|[^'\\\n]|\n(?![ \t]*\n))*'|\((?:\\[^\n]|\\(?=\n)|[^()\\\n]|\n(?![ \t]*\n))*\))`
- Evidence: runs\2026-12-24\cases\aeb55df8e9eb

### lib/marked.esm.js:13 (a3efa96764a4)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- Before: `[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?`
- After: `[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?`
- Evidence: runs\2026-12-24\cases\a3efa96764a4

### lib/marked.esm.js:13 (d66a2a617eea)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `[ \t]*(?:\n|$)| {4}`
- After: `[ \t]*(?:\n|$)| {4}`
- Evidence: runs\2026-12-24\cases\d66a2a617eea

### lib/marked.esm.js:13 (72b67d2aabf3)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- Before: `[ \t]*(?:\n|$)`
- After: `[ \t]*(?:\n|$)`
- Evidence: runs\2026-12-24\cases\72b67d2aabf3

### lib/marked.esm.js:14 (a48c29c6b793)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `(?<b>`+)[^`]+\k<b>(?!`)`
- After: `(?<b>`+)[^`]+\k<b>(?!`)`
- Evidence: runs\2026-12-24\cases\a48c29c6b793

### lib/marked.esm.js:14 (0197b9a653b9)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?`
- After: `\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?`
- Evidence: runs\2026-12-24\cases\0197b9a653b9

### lib/marked.esm.js:14 (d8ce58ec12a5)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\[(?:\\[\s\S]|[^\[\]\\])*\]`
- After: `\[(?:\\[\s\S]|[^\[\]\\])*\]`
- Evidence: runs\2026-12-24\cases\d8ce58ec12a5

### lib/marked.esm.js:14 (c3aa1ca2af22)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `<(?:\\.|[^\n<>\\])*>|bareHref|(?=\))`
- After: `<(?:\\.|[^\n<>\\])*>|bareHref|(?=\))`
- Evidence: runs\2026-12-24\cases\c3aa1ca2af22

### lib/marked.esm.js:14 (5de28d45ef8e)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)`
- After: `"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)`
- Evidence: runs\2026-12-24\cases\5de28d45ef8e

### lib/marked.esm.js:14 (2733e1e0a9a7)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- Before: `[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])`
- After: `[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])`
- Evidence: runs\2026-12-24\cases\2733e1e0a9a7

### lib/marked.esm.js:14 (8ae7fdf3609c)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- Before: `[A-Za-z0-9._+-]+@domain`
- After: `[A-Za-z0-9._+-]+@domain`
- Evidence: runs\2026-12-24\cases\8ae7fdf3609c

### lib/marked.umd.js:13 (24aada9b9a89)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- Before: ` {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})`
- After: ` {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})`
- Evidence: runs\2026-12-24\cases\24aada9b9a89

### lib/marked.umd.js:13 (bf07b25c7de5)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: ` {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)`
- After: ` {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)`
- Evidence: runs\2026-12-24\cases\bf07b25c7de5

### lib/marked.umd.js:13 (aae201280c1b)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- Before: `(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`
- After: `(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+`
- Evidence: runs\2026-12-24\cases\aae201280c1b

### lib/marked.umd.js:13 (fc3e003e0b33)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- Before: `(?:"(?:\\[^\n]|\\(?=\n)|[^"\\\n]|\n(?![ \t]*\n))*"|'(?:\\[^\n]|\\(?=\n)|[^'\\\n]|\n(?![ \t]*\n))*'|\((?:\\[^\n]|\\(?=\n)|[^()\\\n]|\n(?![ \t]*\n))*\))`
- After: `(?:"(?:\\[^\n]|\\(?=\n)|[^"\\\n]|\n(?![ \t]*\n))*"|'(?:\\[^\n]|\\(?=\n)|[^'\\\n]|\n(?![ \t]*\n))*'|\((?:\\[^\n]|\\(?=\n)|[^()\\\n]|\n(?![ \t]*\n))*\))`
- Evidence: runs\2026-12-24\cases\fc3e003e0b33

### lib/marked.umd.js:13 (db02676d307d)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?`
- After: `[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?`
- Evidence: runs\2026-12-24\cases\db02676d307d

### lib/marked.umd.js:13 (2652462dcbee)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- Before: `[ \t]*(?:\n|$)| {4}`
- After: `[ \t]*(?:\n|$)| {4}`
- Evidence: runs\2026-12-24\cases\2652462dcbee

### lib/marked.umd.js:13 (5aa11d8b857d)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- Before: `[ \t]*(?:\n|$)`
- After: `[ \t]*(?:\n|$)`
- Evidence: runs\2026-12-24\cases\5aa11d8b857d

### lib/marked.umd.js:14 (a90f12989651)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (Tirion touched disallowed file: src/rules.ts (expected lib/marked.umd.js))
- Before: `(?<b>`+)[^`]+\k<b>(?!`)`
- After: `(?<b>`+)[^`]+\k<b>(?!`)`
- Evidence: runs\2026-12-24\cases\a90f12989651

### lib/marked.umd.js:14 (dea0363c3c27)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?`
- After: `\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?`
- Evidence: runs\2026-12-24\cases\dea0363c3c27


## Merged with proof

No merges this night.

## The night's worst regex

A 50000-character input froze case db6cc2bb92bc for > 2 s, not fixed yet.

## What went wrong

- 2026-12-23 20:45:59.263 UTC [failure] (case db6cc2bb92bc) Tirion did not produce a fix (s, 7 failed, 3 files, cheaperinference/glyph-cluster, 505,840 input and 15,981 output tokens, $0.00, session sess_701f64fbf6058a6f warning: stopped early because the model did not produce a usable res)
- 2026-12-23 21:13:52.272 UTC [failure] (case 0145db6ea576) Tirion did not produce a fix (on: incomplete after 13m 37s, 16 tool calls, 4 failed, 2 files, cheaperinference/glyph-cluster, 288,187 input and 26,583 output tokens, $0.00, session sess_14b6e244113739da warning: stopped early beca)
- 2026-12-23 21:40:57.976 UTC [failure] (case 46243f1c2753) Tirion did not produce a fix (timeout)
- 2026-12-23 22:07:29.427 UTC [failure] (case 1db259f734c6) Tirion did not produce a fix (Tirion did not change the flagged regex)
- 2026-12-23 23:00:06.757 UTC [failure] (case 74d2e4ad12fc) Tirion did not produce a fix (timeout)
- 2026-12-23 23:15:41.724 UTC [failure] (case caffcc513f7e) Tirion did not produce a fix (timeout)
- 2026-12-23 23:31:17.434 UTC [failure] (case 897d6e68817e) Tirion did not produce a fix (timeout)
- 2026-12-24 00:02:00.279 UTC [failure] (case fe58c26a2008) Tirion did not produce a fix (timeout)
- 2026-12-24 08:22:33.756 UTC [failure] (case 0cfc552c7826) Tirion did not produce a fix (c99ad8b error: provider request failed: Google rejected request (INVALID_ARGUMENT): Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly, an)
- 2026-12-24 08:46:04.135 UTC [failure] (case b5f0d61fdc79) Tirion did not produce a fix (Tirion made no detectable file changes)
- 2026-12-24 09:01:05.096 UTC [failure] (case d6d97c36d33d) Tirion did not produce a fix (See https://aistudio.google.com/docs/rate-limits. Please retry in 59.550895342s.; the exhausted quota counts input tokens, with a stated limit of 250000. Every request carries tool schemas, instructio)
- 2026-12-24 09:11:06.791 UTC [failure] (case ef7076a8d806) Tirion did not produce a fix (4d8f837 error: provider request failed: Google rejected request (INVALID_ARGUMENT): Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly, an)
- 2026-12-24 09:17:02.133 UTC [failure] (case 25520299be86) Tirion did not produce a fix (308bbbe error: provider request failed: Google rejected request (INVALID_ARGUMENT): Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly, an)
- 2026-12-24 09:26:22.347 UTC [failure] (case 1f5b89f9369f) Tirion did not produce a fix (: shell, npm run test:specs tirion: incomplete after 9m 10s, 58 tool calls, 7 failed, 3 files, gemini-2.5-flash, 1,521,976 input and 13,620 output tokens, $0.13, session sess_d374a6d5901eb62a warning:)
- 2026-12-24 09:26:51.424 UTC [failure] (case 161ce95e78d4) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h33m10.876610866s. · wait for Google's daily reset or ask Goog)
- 2026-12-24 09:27:24.427 UTC [failure] (case 7c4d445ff396) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h32m37.324572822s. · wait for Google's daily reset or ask Goog)
- 2026-12-24 09:27:45.794 UTC [failure] (case c98fbfb85002) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h32m17.158550882s. · wait for Google's daily reset or ask Goog)
- 2026-12-24 09:27:59.656 UTC [failure] (case 66d78d2d6acc) Tirion did not produce a fix (iption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h32m2.160547137s. · wait for Google's daily reset or ask Goog)
- 2026-12-24 09:28:10.678 UTC [failure] (case e1dedc6ce2a1) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h31m51.065701353s. · wait for Google's daily reset or ask Goog)
- 2026-12-24 09:28:26.455 UTC [failure] (case 6f925db88722) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h31m35.679962351s. · wait for Google's daily reset or ask Goog)
- 2026-12-24 09:28:38.607 UTC [failure] (case 4a0ea2201dff) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h31m23.273172922s. · wait for Google's daily reset or ask Goog)
- 2026-12-24 09:28:51.476 UTC [failure] (case 0d5852a7cd11) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h31m10.185379752s. · wait for Google's daily reset or ask Goog)
- 2026-12-24 09:29:05.459 UTC [failure] (case 50bf3831ba5e) Tirion did not produce a fix (ption: Generate content requests per day limit exceeded on Free Tier. See https://aistudio.google.com/docs/rate-limits. Please retry in 22h30m57.798612729s. · wait for Google's daily reset or ask Goog)
- 2026-12-24 09:29:51.407 UTC [failure] (case e5c6316fff52) git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- 2026-12-24 09:30:08.645 UTC [failure] (case 0d220772b4f7) git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- 2026-12-24 09:30:24.907 UTC [failure] (case d6c50dff2330) git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- 2026-12-24 09:30:36.211 UTC [failure] (case aeb55df8e9eb) git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- 2026-12-24 09:30:48.318 UTC [failure] (case a3efa96764a4) git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- 2026-12-24 09:46:00.303 UTC [failure] (case d66a2a617eea) Tirion did not produce a fix (timeout)
- 2026-12-24 10:01:11.205 UTC [failure] (case 72b67d2aabf3) git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- 2026-12-24 10:16:20.657 UTC [failure] (case a48c29c6b793) Tirion did not produce a fix (timeout)
- 2026-12-24 10:31:33.204 UTC [failure] (case 0197b9a653b9) Tirion did not produce a fix (timeout)
- 2026-12-24 10:46:42.675 UTC [failure] (case d8ce58ec12a5) Tirion did not produce a fix (timeout)
- 2026-12-24 11:01:51.576 UTC [failure] (case c3aa1ca2af22) Tirion did not produce a fix (timeout)
- 2026-12-24 11:17:00.878 UTC [failure] (case 5de28d45ef8e) Tirion did not produce a fix (timeout)
- 2026-12-24 11:32:22.069 UTC [failure] (case 2733e1e0a9a7) git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- 2026-12-24 11:47:32.195 UTC [failure] (case 8ae7fdf3609c) git checkout -- lib/marked.esm.js failed: error: pathspec 'lib/marked.esm.js' did not match any file(s) known to git
- 2026-12-24 12:02:49.460 UTC [failure] (case 24aada9b9a89) git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- 2026-12-24 12:18:05.965 UTC [failure] (case bf07b25c7de5) Tirion did not produce a fix (timeout)
- 2026-12-24 12:33:25.570 UTC [failure] (case aae201280c1b) git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- 2026-12-24 12:48:47.666 UTC [failure] (case fc3e003e0b33) git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- 2026-12-24 13:04:09.672 UTC [failure] (case db02676d307d) Tirion did not produce a fix (timeout)
- 2026-12-24 13:19:30.077 UTC [failure] (case 2652462dcbee) git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- 2026-12-24 13:34:41.248 UTC [failure] (case 5aa11d8b857d) git checkout -- lib/marked.umd.js failed: error: pathspec 'lib/marked.umd.js' did not match any file(s) known to git
- 2026-12-24 13:48:46.494 UTC [failure] (case a90f12989651) Tirion did not produce a fix (Tirion touched disallowed file: src/rules.ts (expected lib/marked.umd.js))
- 2026-12-24 14:03:58.047 UTC [failure] (case dea0363c3c27) Tirion did not produce a fix (timeout)

## Crash and resume

No crashes, no resumes.

## Numbers

- Shift length: 17.8 hours
- Cases found: 60
- Confirmed: 51
- Merged: 0
- Need you: 3
- Not reproduced: 8
- Failed: 48
- Cost: n/a
